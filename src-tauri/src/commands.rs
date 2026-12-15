use std::collections::{HashMap, HashSet};
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};
use time::{OffsetDateTime, format_description::well_known::Rfc3339};
use tokio::sync::Mutex;
use tokio_util::sync::CancellationToken;

use crate::discovery::RepositoryDiscovery;
use crate::domain::{
    CachedProjection, ChangeRow, FileDiffProjection, FileTimelineProjection,
    OperationLogProjection, Registry, RemoteDirectoryListing, RepositoryId, RepositoryLocation,
    RepositoryReadiness, RepositoryRecord, RepositorySourceId, RepositorySourceRecord,
    RevisionFileProjection, RevisionTreeProjection, SourceCatalog, WhitespaceMode,
};
use crate::driver::{DriverError, DriverErrorKind, JjDriver};
use crate::handoff::{
    self, FileHandoffError, FileHandoffPreview, FileHandoffTarget, HandoffPreview, HandoffTarget,
};
use crate::mutation::{
    ExecuteMutationRequest, MutationExecution, MutationIntent, MutationPreview,
    MutationValidationError, verify_postcondition,
};
use crate::registry::{RegistryError, RegistryStore};
use crate::ssh_config::explicit_host_aliases;

pub struct AppState {
    store: Mutex<RegistryStore>,
    driver: JjDriver,
    discovery: RepositoryDiscovery,
    active_refreshes: Mutex<ActiveRefreshes>,
    active_mutations: Mutex<ActiveMutations>,
    mutation_previews: Mutex<MutationPreviews>,
}

#[derive(Default)]
struct ActiveRefreshes {
    by_repository: HashMap<RepositoryId, ActiveRefresh>,
}

struct ActiveRefresh {
    request_id: String,
    cancellation: CancellationToken,
}

#[derive(Default)]
struct ActiveMutations {
    repositories: HashSet<RepositoryId>,
}

impl ActiveMutations {
    fn start(&mut self, repository_id: RepositoryId) -> Result<(), ()> {
        if !self.repositories.insert(repository_id) {
            return Err(());
        }
        Ok(())
    }

    fn finish(&mut self, repository_id: &RepositoryId) {
        self.repositories.remove(repository_id);
    }

    fn contains(&self, repository_id: &RepositoryId) -> bool {
        self.repositories.contains(repository_id)
    }
}

#[derive(Clone)]
struct StoredMutationPreview {
    preview: MutationPreview,
    intent: MutationIntent,
}

#[derive(Default)]
struct MutationPreviews {
    by_token: HashMap<String, StoredMutationPreview>,
    by_repository: HashMap<RepositoryId, String>,
}

impl MutationPreviews {
    fn insert(&mut self, stored: StoredMutationPreview) {
        if let Some(previous) = self.by_repository.insert(
            stored.preview.repository_id.clone(),
            stored.preview.token.clone(),
        ) {
            self.by_token.remove(&previous);
        }
        self.by_token.insert(stored.preview.token.clone(), stored);
    }

    fn repository_id(&self, token: &str) -> Option<RepositoryId> {
        self.by_token
            .get(token)
            .map(|stored| stored.preview.repository_id.clone())
    }

    fn take_confirmed(
        &mut self,
        request: &ExecuteMutationRequest,
    ) -> Result<StoredMutationPreview, AppError> {
        self.by_token.get(&request.token).ok_or_else(|| AppError {
            kind: AppErrorKind::Stale,
            message: "mutation preview is missing, expired, or already used".into(),
        })?;
        if !request.confirmed {
            return Err(AppError {
                kind: AppErrorKind::Confirmation,
                message: "mutation execution requires explicit confirmation".into(),
            });
        }
        let stored = self
            .by_token
            .remove(&request.token)
            .expect("preview existence was checked");
        self.by_repository.remove(&stored.preview.repository_id);
        Ok(stored)
    }
}

impl ActiveRefreshes {
    fn start(
        &mut self,
        repository_id: RepositoryId,
        request_id: String,
    ) -> Result<CancellationToken, ()> {
        if self.by_repository.contains_key(&repository_id)
            || self
                .by_repository
                .values()
                .any(|refresh| refresh.request_id == request_id)
        {
            return Err(());
        }
        let cancellation = CancellationToken::new();
        self.by_repository.insert(
            repository_id,
            ActiveRefresh {
                request_id,
                cancellation: cancellation.clone(),
            },
        );
        Ok(cancellation)
    }

    fn finish(&mut self, repository_id: &RepositoryId, request_id: &str) {
        if self
            .by_repository
            .get(repository_id)
            .is_some_and(|refresh| refresh.request_id == request_id)
        {
            self.by_repository.remove(repository_id);
        }
    }

    fn cancel(&self, request_id: &str) -> bool {
        let Some(refresh) = self
            .by_repository
            .values()
            .find(|refresh| refresh.request_id == request_id)
        else {
            return false;
        };
        refresh.cancellation.cancel();
        true
    }
}

impl AppState {
    pub fn acquire_registry(&mut self) -> Result<(), RegistryError> {
        self.store.get_mut().ensure_ownership()
    }

    pub fn new(registry_path: PathBuf) -> Self {
        Self {
            store: Mutex::new(RegistryStore::new(registry_path)),
            driver: JjDriver::default(),
            discovery: RepositoryDiscovery::default(),
            active_refreshes: Mutex::new(ActiveRefreshes::default()),
            active_mutations: Mutex::new(ActiveMutations::default()),
            mutation_previews: Mutex::new(MutationPreviews::default()),
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RegistrySnapshot {
    registry: Registry,
    recovery_notice: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RepositoryDraft {
    display_name: String,
    location: RepositoryLocation,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RepositorySourceDraft {
    display_name: String,
    location: RepositoryLocation,
    scan_depth: u8,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileDiffRequest {
    repository_id: RepositoryId,
    change_id: String,
    commit_id: String,
    path: String,
    #[serde(default)]
    whitespace_mode: WhitespaceMode,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RevisionFileRequest {
    repository_id: RepositoryId,
    change_id: String,
    commit_id: String,
    path: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppError {
    kind: AppErrorKind,
    message: String,
}

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
enum AppErrorKind {
    InvalidInput,
    NotFound,
    Storage,
    Busy,
    Cancelled,
    Stale,
    Confirmation,
    Recovery,
    Driver,
    Launch,
}

#[tauri::command]
pub async fn load_registry(state: State<'_, AppState>) -> Result<RegistrySnapshot, AppError> {
    let store = state.store.lock().await;
    snapshot_from_load(store.load().map_err(storage_error)?)
}

#[tauri::command]
pub async fn list_ssh_hosts(app: AppHandle) -> Result<Vec<String>, AppError> {
    let home_dir = app.path().home_dir().map_err(|_| AppError {
        kind: AppErrorKind::Storage,
        message: "home directory could not be resolved".into(),
    })?;
    explicit_host_aliases(&home_dir.join(".ssh/config"), &home_dir).map_err(|_| AppError {
        kind: AppErrorKind::Storage,
        message: "OpenSSH host aliases could not be read".into(),
    })
}

#[tauri::command]
pub async fn list_remote_directories(
    host: String,
    path: String,
    state: State<'_, AppState>,
) -> Result<RemoteDirectoryListing, AppError> {
    state
        .driver
        .list_remote_directories(host, path, CancellationToken::new())
        .await
        .map_err(driver_error)
}

#[tauri::command]
pub async fn load_change_details(
    repository_id: RepositoryId,
    change_id: String,
    commit_id: String,
    state: State<'_, AppState>,
) -> Result<ChangeRow, AppError> {
    let repository = {
        let store = state.store.lock().await;
        let loaded = store.load().map_err(storage_error)?;
        let repository = loaded
            .registry
            .repositories
            .iter()
            .find(|repository| repository.id == repository_id)
            .cloned()
            .ok_or_else(|| AppError {
                kind: AppErrorKind::NotFound,
                message: "repository is not registered".into(),
            })?;
        let projection = loaded
            .registry
            .cached_projections
            .get(&repository_id)
            .ok_or_else(|| AppError {
                kind: AppErrorKind::InvalidInput,
                message: "refresh the repository before loading change details".into(),
            })?;
        projection
            .projection
            .changes
            .iter()
            .find(|change| change.change_id == change_id && change.commit_id == commit_id)
            .ok_or_else(|| AppError {
                kind: AppErrorKind::InvalidInput,
                message: "the selected revision is no longer in the cached projection".into(),
            })?;
        repository
    };

    state
        .driver
        .change_details(&repository, change_id, commit_id, CancellationToken::new())
        .await
        .map_err(driver_error)
}

#[tauri::command]
pub async fn load_file_diff(
    request: FileDiffRequest,
    state: State<'_, AppState>,
) -> Result<FileDiffProjection, AppError> {
    let repository = {
        let store = state.store.lock().await;
        let loaded = store.load().map_err(storage_error)?;
        let repository = loaded
            .registry
            .repositories
            .iter()
            .find(|repository| repository.id == request.repository_id)
            .cloned()
            .ok_or_else(|| AppError {
                kind: AppErrorKind::NotFound,
                message: "repository is not registered".into(),
            })?;
        let projection = loaded
            .registry
            .cached_projections
            .get(&request.repository_id)
            .ok_or_else(|| AppError {
                kind: AppErrorKind::InvalidInput,
                message: "refresh the repository before loading a diff".into(),
            })?;
        projection
            .projection
            .changes
            .iter()
            .find(|change| {
                change.change_id == request.change_id && change.commit_id == request.commit_id
            })
            .ok_or_else(|| AppError {
                kind: AppErrorKind::InvalidInput,
                message: "the selected revision is no longer in the cached projection".into(),
            })?;
        repository
    };
    let details = state
        .driver
        .change_details(
            &repository,
            request.change_id.clone(),
            request.commit_id.clone(),
            CancellationToken::new(),
        )
        .await
        .map_err(driver_error)?;
    let file = details
        .files
        .iter()
        .find(|file| file.path == request.path)
        .cloned()
        .ok_or_else(|| AppError {
            kind: AppErrorKind::InvalidInput,
            message: "the selected file is not part of this revision".into(),
        })?;

    state
        .driver
        .file_diff(
            &repository,
            request.change_id,
            request.commit_id,
            file,
            request.whitespace_mode,
            CancellationToken::new(),
        )
        .await
        .map_err(driver_error)
}

#[tauri::command]
pub async fn load_revision_tree(
    repository_id: RepositoryId,
    change_id: String,
    commit_id: String,
    state: State<'_, AppState>,
) -> Result<RevisionTreeProjection, AppError> {
    let repository = find_cached_revision(&repository_id, &change_id, &commit_id, &state).await?;
    let details = state
        .driver
        .change_details(
            &repository,
            change_id.clone(),
            commit_id.clone(),
            CancellationToken::new(),
        )
        .await
        .map_err(driver_error)?;
    state
        .driver
        .revision_tree(
            &repository,
            change_id,
            commit_id,
            &details.files,
            CancellationToken::new(),
        )
        .await
        .map_err(driver_error)
}

#[tauri::command]
pub async fn load_revision_file(
    request: RevisionFileRequest,
    state: State<'_, AppState>,
) -> Result<RevisionFileProjection, AppError> {
    let repository = find_repository(&request.repository_id, &state).await?;
    state
        .driver
        .change_details(
            &repository,
            request.change_id.clone(),
            request.commit_id.clone(),
            CancellationToken::new(),
        )
        .await
        .map_err(driver_error)?;
    state
        .driver
        .revision_file(
            &repository,
            request.change_id,
            request.commit_id,
            request.path,
            CancellationToken::new(),
        )
        .await
        .map_err(driver_error)
}

#[tauri::command]
pub async fn load_file_timeline(
    request: RevisionFileRequest,
    state: State<'_, AppState>,
) -> Result<FileTimelineProjection, AppError> {
    let repository = find_repository(&request.repository_id, &state).await?;
    state
        .driver
        .change_details(
            &repository,
            request.change_id.clone(),
            request.commit_id.clone(),
            CancellationToken::new(),
        )
        .await
        .map_err(driver_error)?;
    state
        .driver
        .file_timeline(
            &repository,
            request.change_id,
            request.commit_id,
            request.path,
            CancellationToken::new(),
        )
        .await
        .map_err(driver_error)
}

#[tauri::command]
pub async fn load_operation_log(
    repository_id: RepositoryId,
    state: State<'_, AppState>,
) -> Result<OperationLogProjection, AppError> {
    let repository = find_repository(&repository_id, &state).await?;
    state
        .driver
        .operation_log(&repository, CancellationToken::new())
        .await
        .map_err(driver_error)
}

#[tauri::command]
pub async fn preview_mutation(
    repository_id: RepositoryId,
    intent: MutationIntent,
    state: State<'_, AppState>,
) -> Result<MutationPreview, AppError> {
    intent.validate().map_err(mutation_validation_error)?;
    let repository = find_repository(&repository_id, &state).await?;
    let context = state
        .driver
        .mutation_context(&repository, &intent, CancellationToken::new())
        .await
        .map_err(driver_error)?;
    let preview = MutationPreview::build(
        uuid::Uuid::new_v4().to_string(),
        &repository,
        &intent,
        context.operation_id,
        context.candidates,
        context.workspace_root,
        context.workspace_commit_id,
    )
    .map_err(mutation_validation_error)?;
    state
        .mutation_previews
        .lock()
        .await
        .insert(StoredMutationPreview {
            preview: preview.clone(),
            intent,
        });
    Ok(preview)
}

#[tauri::command]
pub async fn execute_mutation(
    request: ExecuteMutationRequest,
    state: State<'_, AppState>,
) -> Result<MutationExecution, AppError> {
    if request.token.trim() != request.token || request.token.len() > 80 {
        return Err(AppError {
            kind: AppErrorKind::InvalidInput,
            message: "mutation preview token is invalid".into(),
        });
    }
    let repository_id = state
        .mutation_previews
        .lock()
        .await
        .repository_id(&request.token)
        .ok_or_else(|| AppError {
            kind: AppErrorKind::Stale,
            message: "mutation preview is missing, expired, or already used".into(),
        })?;

    {
        let mut mutations = state.active_mutations.lock().await;
        let refreshes = state.active_refreshes.lock().await;
        if refreshes.by_repository.contains_key(&repository_id) {
            return Err(AppError {
                kind: AppErrorKind::Busy,
                message: "wait for the active repository refresh before changing history".into(),
            });
        }
        mutations
            .start(repository_id.clone())
            .map_err(|_| AppError {
                kind: AppErrorKind::Busy,
                message: "another repository mutation is already active".into(),
            })?;
    }

    let result = execute_mutation_inner(request, repository_id.clone(), &state).await;
    state.active_mutations.lock().await.finish(&repository_id);
    result
}

async fn execute_mutation_inner(
    request: ExecuteMutationRequest,
    repository_id: RepositoryId,
    state: &State<'_, AppState>,
) -> Result<MutationExecution, AppError> {
    let stored = state
        .mutation_previews
        .lock()
        .await
        .take_confirmed(&request)?;
    if stored.preview.repository_id != repository_id {
        return Err(AppError {
            kind: AppErrorKind::Stale,
            message: "mutation preview repository identity changed".into(),
        });
    }
    if matches!(stored.intent, MutationIntent::PruneEmpty) && stored.preview.candidates.is_empty() {
        return Err(AppError {
            kind: AppErrorKind::InvalidInput,
            message: "there are no unreferenced empty changes to prune".into(),
        });
    }
    let repository = find_repository(&repository_id, state).await?;
    let current = state
        .driver
        .mutation_context(&repository, &stored.intent, CancellationToken::new())
        .await
        .map_err(driver_error)?;
    if !stored.preview.matches_context(
        &current.operation_id,
        &current.candidates,
        current.workspace_root.as_deref(),
        current.workspace_commit_id.as_deref(),
    ) {
        return Err(AppError {
            kind: AppErrorKind::Stale,
            message: "repository changed after preview; review the mutation again".into(),
        });
    }

    if let Err(error) = state
        .driver
        .execute_mutation(
            &repository,
            &stored.intent,
            &stored.preview.candidates,
            current.workspace_root.as_deref(),
            current.workspace_commit_id.as_deref(),
            CancellationToken::new(),
        )
        .await
    {
        let operation_changed = state
            .driver
            .current_operation_id(&repository, CancellationToken::new())
            .await
            .is_ok_and(|operation_id| operation_id != current.operation_id);
        if operation_changed {
            return Err(AppError {
                kind: AppErrorKind::Recovery,
                message:
                    "the mutation failed after repository state changed; refresh and inspect Operations before continuing"
                        .into(),
            });
        }
        return Err(driver_error(error));
    }

    let operation_id = state
        .driver
        .current_operation_id(&repository, CancellationToken::new())
        .await
        .map_err(driver_error)?;
    let projection = state
        .driver
        .project(&repository, CancellationToken::new())
        .await
        .map_err(driver_error)?;
    let operation_log = state
        .driver
        .operation_log(&repository, CancellationToken::new())
        .await
        .map_err(driver_error)?;
    let cached = CachedProjection {
        cached_at: projection.refreshed_at.clone(),
        projection: projection.clone(),
    };
    {
        let store = state.store.lock().await;
        let loaded = store.load().map_err(storage_error)?;
        let mut registry = loaded.registry;
        if !registry
            .repositories
            .iter()
            .any(|registered| registered.id == repository.id)
        {
            return Err(AppError {
                kind: AppErrorKind::NotFound,
                message: "repository was removed while mutation was running".into(),
            });
        }
        registry
            .cached_projections
            .insert(repository.id.clone(), cached);
        store.save(&registry).map_err(storage_error)?;
    }
    verify_postcondition(
        &stored.intent,
        &stored.preview.candidates,
        current.workspace_commit_id.as_deref(),
        &projection,
    )
    .map_err(|detail| AppError {
        kind: AppErrorKind::Recovery,
        message: format!(
            "the mutation completed but its postcondition was not verified ({detail}); inspect Operations before continuing"
        ),
    })?;

    Ok(MutationExecution {
        preview_token: stored.preview.token,
        repository_id,
        kind: stored.preview.kind,
        previous_operation_id: current.operation_id,
        operation_id: operation_id.clone(),
        message: if operation_id == stored.preview.expected_operation_id {
            format!(
                "{} completed without a repository state change",
                stored.preview.title
            )
        } else {
            format!("{} completed", stored.preview.title)
        },
        recovery_required: false,
        projection,
        operation_log,
    })
}

#[tauri::command]
pub async fn register_repository(
    draft: RepositoryDraft,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<RegistrySnapshot, AppError> {
    let home_dir = app.path().home_dir().map_err(|_| AppError {
        kind: AppErrorKind::Storage,
        message: "home directory could not be resolved".into(),
    })?;
    let mut repository =
        RepositoryRecord::from_user_input(draft.display_name, draft.location, &home_dir).map_err(
            |error| AppError {
                kind: AppErrorKind::InvalidInput,
                message: error.to_string(),
            },
        )?;
    repository.readiness = state
        .discovery
        .readiness(&repository.location, CancellationToken::new())
        .await
        .map_err(driver_error)?
        .ok_or_else(|| AppError {
            kind: AppErrorKind::InvalidInput,
            message: "selected folder is neither a Jujutsu nor Git repository".into(),
        })?;
    let store = state.store.lock().await;
    let loaded = store.load().map_err(storage_error)?;
    let mut registry = loaded.registry;
    let repository_id = repository.id.clone();
    if let Some(existing) = registry
        .repositories
        .iter_mut()
        .find(|existing| existing.id == repository.id)
    {
        existing.display_name = repository.display_name;
        existing.readiness = repository.readiness;
    } else {
        registry.repositories.push(repository);
    }
    if matches!(
        registry_repository(&registry, &repository_id)?.readiness,
        RepositoryReadiness::Ready
    ) {
        registry
            .open_repository(&repository_id, current_timestamp())
            .map_err(domain_error)?;
    }
    store.save(&registry).map_err(storage_error)?;
    Ok(RegistrySnapshot {
        registry,
        recovery_notice: recovery_notice(loaded.recovered_corrupt_state),
    })
}

#[tauri::command]
pub async fn register_repository_source(
    draft: RepositorySourceDraft,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<RegistrySnapshot, AppError> {
    let home_dir = app.path().home_dir().map_err(|_| AppError {
        kind: AppErrorKind::Storage,
        message: "home directory could not be resolved".into(),
    })?;
    let source = RepositorySourceRecord::from_user_input(
        draft.display_name,
        draft.location,
        draft.scan_depth,
        &home_dir,
    )
    .map_err(domain_input_error)?;
    let repositories = state
        .discovery
        .discover(&source, CancellationToken::new())
        .await
        .map_err(driver_error)?;
    let store = state.store.lock().await;
    let loaded = store.load().map_err(storage_error)?;
    let mut registry = loaded.registry;
    let source_id = source.id.clone();
    registry.upsert_repository_source(source);
    registry
        .set_source_catalog(SourceCatalog {
            source_id,
            scanned_at: current_timestamp(),
            repositories,
        })
        .map_err(domain_error)?;
    store.save(&registry).map_err(storage_error)?;
    Ok(RegistrySnapshot {
        registry,
        recovery_notice: recovery_notice(loaded.recovered_corrupt_state),
    })
}

#[tauri::command]
pub async fn scan_repository_source(
    source_id: RepositorySourceId,
    state: State<'_, AppState>,
) -> Result<RegistrySnapshot, AppError> {
    let source = {
        let store = state.store.lock().await;
        let loaded = store.load().map_err(storage_error)?;
        loaded
            .registry
            .repository_sources
            .into_iter()
            .find(|source| source.id == source_id)
            .ok_or_else(|| AppError {
                kind: AppErrorKind::NotFound,
                message: "repository source is not registered".into(),
            })?
    };
    let repositories = state
        .discovery
        .discover(&source, CancellationToken::new())
        .await
        .map_err(driver_error)?;
    let store = state.store.lock().await;
    let loaded = store.load().map_err(storage_error)?;
    let mut registry = loaded.registry;
    if !registry
        .repository_sources
        .iter()
        .any(|candidate| candidate.id == source.id)
    {
        return Err(AppError {
            kind: AppErrorKind::Stale,
            message: "repository source was removed while it was being scanned".into(),
        });
    }
    registry
        .set_source_catalog(SourceCatalog {
            source_id: source.id,
            scanned_at: current_timestamp(),
            repositories,
        })
        .map_err(domain_error)?;
    store.save(&registry).map_err(storage_error)?;
    Ok(RegistrySnapshot {
        registry,
        recovery_notice: recovery_notice(loaded.recovered_corrupt_state),
    })
}

#[tauri::command]
pub async fn open_discovered_repository(
    source_id: RepositorySourceId,
    relative_path: String,
    state: State<'_, AppState>,
) -> Result<RegistrySnapshot, AppError> {
    let store = state.store.lock().await;
    let loaded = store.load().map_err(storage_error)?;
    let mut registry = loaded.registry;
    let discovered = registry
        .source_catalogs
        .get(&source_id)
        .and_then(|catalog| {
            catalog
                .repositories
                .iter()
                .find(|repository| repository.relative_path == relative_path)
        })
        .cloned()
        .ok_or_else(|| AppError {
            kind: AppErrorKind::NotFound,
            message: "discovered repository is not present in the latest source catalog".into(),
        })?;
    if matches!(discovered.readiness, RepositoryReadiness::GitOnly) {
        return Err(git_only_repository_error());
    }
    let repository = RepositoryRecord::new(discovered.display_name, discovered.location)
        .map_err(domain_input_error)?
        .with_readiness(discovered.readiness);
    let repository_id = repository.id.clone();
    if let Some(existing) = registry
        .repositories
        .iter_mut()
        .find(|existing| existing.id == repository.id)
    {
        existing.display_name = repository.display_name;
        existing.readiness = repository.readiness;
    } else {
        registry.repositories.push(repository);
    }
    registry
        .open_repository(&repository_id, current_timestamp())
        .map_err(domain_error)?;
    store.save(&registry).map_err(storage_error)?;
    Ok(RegistrySnapshot {
        registry,
        recovery_notice: recovery_notice(loaded.recovered_corrupt_state),
    })
}

#[tauri::command]
pub async fn remove_repository_source(
    source_id: RepositorySourceId,
    state: State<'_, AppState>,
) -> Result<RegistrySnapshot, AppError> {
    let store = state.store.lock().await;
    let loaded = store.load().map_err(storage_error)?;
    let mut registry = loaded.registry;
    if !registry.remove_repository_source(&source_id) {
        return Err(AppError {
            kind: AppErrorKind::NotFound,
            message: "repository source is not registered".into(),
        });
    }
    store.save(&registry).map_err(storage_error)?;
    Ok(RegistrySnapshot {
        registry,
        recovery_notice: recovery_notice(loaded.recovered_corrupt_state),
    })
}

#[tauri::command]
pub async fn select_repository(
    repository_id: RepositoryId,
    state: State<'_, AppState>,
) -> Result<RegistrySnapshot, AppError> {
    let store = state.store.lock().await;
    let loaded = store.load().map_err(storage_error)?;
    let mut registry = loaded.registry;
    if matches!(
        registry_repository(&registry, &repository_id)?.readiness,
        RepositoryReadiness::GitOnly
    ) {
        return Err(git_only_repository_error());
    }
    registry
        .open_repository(&repository_id, current_timestamp())
        .map_err(domain_error)?;
    store.save(&registry).map_err(storage_error)?;
    Ok(RegistrySnapshot {
        registry,
        recovery_notice: recovery_notice(loaded.recovered_corrupt_state),
    })
}

#[tauri::command]
pub async fn initialize_repository(
    repository_id: RepositoryId,
    state: State<'_, AppState>,
) -> Result<RegistrySnapshot, AppError> {
    let repository = {
        let store = state.store.lock().await;
        let loaded = store.load().map_err(storage_error)?;
        registry_repository(&loaded.registry, &repository_id)?.clone()
    };
    initialize_git_only_repository(&state, &repository).await?;
    let store = state.store.lock().await;
    let loaded = store.load().map_err(storage_error)?;
    let mut registry = loaded.registry;
    let existing = registry
        .repositories
        .iter_mut()
        .find(|candidate| candidate.id == repository_id)
        .ok_or_else(|| AppError {
            kind: AppErrorKind::Stale,
            message: "repository was removed while Jujutsu was being initialized".into(),
        })?;
    if existing.location != repository.location {
        return Err(AppError {
            kind: AppErrorKind::Stale,
            message: "repository location changed while Jujutsu was being initialized".into(),
        });
    }
    existing.readiness = RepositoryReadiness::Ready;
    registry
        .open_repository(&repository_id, current_timestamp())
        .map_err(domain_error)?;
    store.save(&registry).map_err(storage_error)?;
    Ok(RegistrySnapshot {
        registry,
        recovery_notice: recovery_notice(loaded.recovered_corrupt_state),
    })
}

#[tauri::command]
pub async fn initialize_discovered_repository(
    source_id: RepositorySourceId,
    relative_path: String,
    state: State<'_, AppState>,
) -> Result<RegistrySnapshot, AppError> {
    let (source, discovered) = {
        let store = state.store.lock().await;
        let loaded = store.load().map_err(storage_error)?;
        let source = loaded
            .registry
            .repository_sources
            .iter()
            .find(|source| source.id == source_id)
            .cloned()
            .ok_or_else(|| AppError {
                kind: AppErrorKind::NotFound,
                message: "repository source is not registered".into(),
            })?;
        let discovered = loaded
            .registry
            .source_catalogs
            .get(&source_id)
            .and_then(|catalog| {
                catalog
                    .repositories
                    .iter()
                    .find(|repository| repository.relative_path == relative_path)
            })
            .cloned()
            .ok_or_else(|| AppError {
                kind: AppErrorKind::NotFound,
                message: "discovered repository is not present in the latest source catalog".into(),
            })?;
        (source, discovered)
    };
    let repository =
        RepositoryRecord::new(discovered.display_name.clone(), discovered.location.clone())
            .map_err(domain_input_error)?
            .with_readiness(discovered.readiness);
    initialize_git_only_repository(&state, &repository).await?;
    let repositories = state
        .discovery
        .discover(&source, CancellationToken::new())
        .await
        .map_err(driver_error)?;
    let store = state.store.lock().await;
    let loaded = store.load().map_err(storage_error)?;
    let mut registry = loaded.registry;
    if !registry
        .repository_sources
        .iter()
        .any(|candidate| candidate.id == source_id)
    {
        return Err(AppError {
            kind: AppErrorKind::Stale,
            message: "repository source was removed while Jujutsu was being initialized".into(),
        });
    }
    registry
        .set_source_catalog(SourceCatalog {
            source_id: source_id.clone(),
            scanned_at: current_timestamp(),
            repositories,
        })
        .map_err(domain_error)?;
    let repository_id = repository.id.clone();
    if let Some(existing) = registry
        .repositories
        .iter_mut()
        .find(|candidate| candidate.id == repository_id)
    {
        existing.display_name = repository.display_name;
        existing.readiness = RepositoryReadiness::Ready;
    } else {
        registry
            .repositories
            .push(repository.with_readiness(RepositoryReadiness::Ready));
    }
    registry
        .open_repository(&repository_id, current_timestamp())
        .map_err(domain_error)?;
    store.save(&registry).map_err(storage_error)?;
    Ok(RegistrySnapshot {
        registry,
        recovery_notice: recovery_notice(loaded.recovered_corrupt_state),
    })
}

#[tauri::command]
pub async fn update_open_repositories(
    open_repository_ids: Vec<RepositoryId>,
    selected_repository: Option<RepositoryId>,
    state: State<'_, AppState>,
) -> Result<RegistrySnapshot, AppError> {
    let store = state.store.lock().await;
    let loaded = store.load().map_err(storage_error)?;
    let mut registry = loaded.registry;
    for repository_id in &open_repository_ids {
        if matches!(
            registry_repository(&registry, repository_id)?.readiness,
            RepositoryReadiness::GitOnly
        ) {
            return Err(git_only_repository_error());
        }
    }
    registry
        .set_open_repositories(open_repository_ids, selected_repository.clone())
        .map_err(domain_error)?;
    if let Some(repository_id) = selected_repository {
        registry
            .open_repository(&repository_id, current_timestamp())
            .map_err(domain_error)?;
    }
    store.save(&registry).map_err(storage_error)?;
    Ok(RegistrySnapshot {
        registry,
        recovery_notice: recovery_notice(loaded.recovered_corrupt_state),
    })
}

#[tauri::command]
pub async fn set_repository_pinned(
    repository_id: RepositoryId,
    pinned: bool,
    state: State<'_, AppState>,
) -> Result<RegistrySnapshot, AppError> {
    let store = state.store.lock().await;
    let loaded = store.load().map_err(storage_error)?;
    let mut registry = loaded.registry;
    registry
        .set_repository_pinned(&repository_id, pinned)
        .map_err(domain_error)?;
    store.save(&registry).map_err(storage_error)?;
    Ok(RegistrySnapshot {
        registry,
        recovery_notice: recovery_notice(loaded.recovered_corrupt_state),
    })
}

#[tauri::command]
pub async fn remove_repository(
    repository_id: RepositoryId,
    state: State<'_, AppState>,
) -> Result<RegistrySnapshot, AppError> {
    let store = state.store.lock().await;
    let loaded = store.load().map_err(storage_error)?;
    let mut registry = loaded.registry;
    if !registry.remove_repository(&repository_id) {
        return Err(AppError {
            kind: AppErrorKind::NotFound,
            message: "repository is not registered".into(),
        });
    }
    store.save(&registry).map_err(storage_error)?;
    Ok(RegistrySnapshot {
        registry,
        recovery_notice: recovery_notice(loaded.recovered_corrupt_state),
    })
}

#[tauri::command]
pub async fn preview_repository_handoff(
    repository_id: RepositoryId,
    target: HandoffTarget,
    state: State<'_, AppState>,
) -> Result<HandoffPreview, AppError> {
    let repository = find_repository(&repository_id, &state).await?;
    Ok(handoff::preview(&repository, target))
}

#[tauri::command]
pub async fn launch_repository_handoff(
    repository_id: RepositoryId,
    target: HandoffTarget,
    state: State<'_, AppState>,
) -> Result<HandoffPreview, AppError> {
    let repository = find_repository(&repository_id, &state).await?;
    handoff::launch(&repository, target).map_err(|_| AppError {
        kind: AppErrorKind::Launch,
        message: "repository handoff application could not be launched".into(),
    })
}

#[tauri::command]
pub async fn launch_file_handoff(
    repository_id: RepositoryId,
    path: String,
    target: FileHandoffTarget,
    state: State<'_, AppState>,
) -> Result<FileHandoffPreview, AppError> {
    let repository = find_repository(&repository_id, &state).await?;
    handoff::launch_file(&repository, &path, target).map_err(|error| match error {
        FileHandoffError::InvalidPath => AppError {
            kind: AppErrorKind::InvalidInput,
            message: "file path is not a valid repository-relative path".into(),
        },
        FileHandoffError::UnsupportedTransport => AppError {
            kind: AppErrorKind::InvalidInput,
            message: "Show in Finder is available only for local repositories".into(),
        },
        FileHandoffError::Launch(_) => AppError {
            kind: AppErrorKind::Launch,
            message: "file handoff application could not be launched".into(),
        },
    })
}

async fn find_repository(
    repository_id: &RepositoryId,
    state: &State<'_, AppState>,
) -> Result<RepositoryRecord, AppError> {
    let store = state.store.lock().await;
    let loaded = store.load().map_err(storage_error)?;
    loaded
        .registry
        .repositories
        .into_iter()
        .find(|repository| &repository.id == repository_id)
        .ok_or_else(|| AppError {
            kind: AppErrorKind::NotFound,
            message: "repository is not registered".into(),
        })
}

async fn find_cached_revision(
    repository_id: &RepositoryId,
    change_id: &str,
    commit_id: &str,
    state: &State<'_, AppState>,
) -> Result<RepositoryRecord, AppError> {
    let store = state.store.lock().await;
    let loaded = store.load().map_err(storage_error)?;
    let repository = loaded
        .registry
        .repositories
        .iter()
        .find(|repository| &repository.id == repository_id)
        .cloned()
        .ok_or_else(|| AppError {
            kind: AppErrorKind::NotFound,
            message: "repository is not registered".into(),
        })?;
    let projection = loaded
        .registry
        .cached_projections
        .get(repository_id)
        .ok_or_else(|| AppError {
            kind: AppErrorKind::InvalidInput,
            message: "refresh the repository before inspecting its file tree".into(),
        })?;
    projection
        .projection
        .changes
        .iter()
        .find(|change| change.change_id == change_id && change.commit_id == commit_id)
        .ok_or_else(|| AppError {
            kind: AppErrorKind::InvalidInput,
            message: "the selected revision is no longer in the cached projection".into(),
        })?;
    Ok(repository)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryRequest {
    operation_id: String,
    loaded_count: usize,
}

#[tauri::command]
pub async fn refresh_repository(
    repository_id: RepositoryId,
    request_id: String,
    history_request: Option<HistoryRequest>,
    state: State<'_, AppState>,
) -> Result<CachedProjection, AppError> {
    if request_id.trim().is_empty() || request_id.len() > 80 {
        return Err(AppError {
            kind: AppErrorKind::InvalidInput,
            message: "refresh request ID is invalid".into(),
        });
    }
    let repository = {
        let store = state.store.lock().await;
        let loaded = store.load().map_err(storage_error)?;
        loaded
            .registry
            .repositories
            .into_iter()
            .find(|repository| repository.id == repository_id)
            .ok_or_else(|| AppError {
                kind: AppErrorKind::NotFound,
                message: "repository is not registered".into(),
            })?
    };

    let cancellation = {
        let mutations = state.active_mutations.lock().await;
        let mut active = state.active_refreshes.lock().await;
        if mutations.contains(&repository.id) {
            return Err(AppError {
                kind: AppErrorKind::Busy,
                message: "repository mutation is active".into(),
            });
        }
        active
            .start(repository.id.clone(), request_id.clone())
            .map_err(|_| AppError {
                kind: AppErrorKind::Busy,
                message: "repository refresh is already active".into(),
            })?
    };

    // cache 저장까지 같은 repository 작업으로 직렬화한다.
    let result = async {
        let previous = state
            .store
            .lock()
            .await
            .load()
            .map_err(storage_error)?
            .registry
            .cached_projections
            .get(&repository.id)
            .cloned();
        let projection = if let Some(request) = history_request {
            let previous = previous.ok_or_else(stale_history)?;
            if !history_request_matches(&previous, &request) {
                return Err(stale_history());
            }
            state
                .driver
                .load_older_history(&repository, previous.projection, cancellation)
                .await
                .map_err(driver_error)?
        } else {
            let mut projection = state
                .driver
                .refresh(&repository, cancellation)
                .await
                .map_err(driver_error)?;
            if let Some(previous) = previous {
                preserve_loaded_history(&mut projection, &previous.projection);
            }
            projection
        };
        let cached = CachedProjection {
            cached_at: projection.refreshed_at.clone(),
            projection,
        };
        let store = state.store.lock().await;
        let mut registry = store.load().map_err(storage_error)?.registry;
        if !registry
            .repositories
            .iter()
            .any(|registered| registered.id == repository.id)
        {
            return Err(AppError {
                kind: AppErrorKind::NotFound,
                message: "repository was removed while refresh was running".into(),
            });
        }
        registry
            .cached_projections
            .insert(repository.id.clone(), cached.clone());
        store.save(&registry).map_err(storage_error)?;
        Ok(cached)
    }
    .await;
    state
        .active_refreshes
        .lock()
        .await
        .finish(&repository.id, &request_id);
    result
}

fn stale_history() -> AppError {
    AppError {
        kind: AppErrorKind::Stale,
        message: "History changed. Retry using the current history view.".into(),
    }
}

fn history_request_matches(cached: &CachedProjection, request: &HistoryRequest) -> bool {
    cached
        .projection
        .history
        .as_ref()
        .is_some_and(|history| history.operation_id == request.operation_id)
        && cached.projection.changes.len() == request.loaded_count
}

fn preserve_loaded_history(
    projection: &mut crate::domain::RepositoryProjection,
    previous: &crate::domain::RepositoryProjection,
) {
    if projection
        .history
        .as_ref()
        .zip(previous.history.as_ref())
        .is_some_and(|(next, old)| next.operation_id == old.operation_id)
        && previous.changes.len() >= projection.changes.len()
    {
        projection.changes.clone_from(&previous.changes);
        projection.history.clone_from(&previous.history);
        projection.conflicts = previous.conflicts;
    }
}

#[tauri::command]
pub async fn cancel_refresh(
    request_id: String,
    state: State<'_, AppState>,
) -> Result<bool, AppError> {
    Ok(state.active_refreshes.lock().await.cancel(&request_id))
}

fn snapshot_from_load(loaded: crate::registry::RegistryLoad) -> Result<RegistrySnapshot, AppError> {
    Ok(RegistrySnapshot {
        registry: loaded.registry,
        recovery_notice: recovery_notice(loaded.recovered_corrupt_state),
    })
}

fn recovery_notice(recovered: bool) -> Option<String> {
    recovered.then(|| {
        "Invalid registry data was preserved and jjcat started with an empty registry.".into()
    })
}

fn registry_repository<'a>(
    registry: &'a Registry,
    repository_id: &RepositoryId,
) -> Result<&'a RepositoryRecord, AppError> {
    registry
        .repositories
        .iter()
        .find(|repository| repository.id == *repository_id)
        .ok_or_else(|| AppError {
            kind: AppErrorKind::NotFound,
            message: "repository is not registered".into(),
        })
}

fn git_only_repository_error() -> AppError {
    AppError {
        kind: AppErrorKind::InvalidInput,
        message: "repository is Git-only; set up Jujutsu before opening it".into(),
    }
}

async fn initialize_git_only_repository(
    state: &State<'_, AppState>,
    repository: &RepositoryRecord,
) -> Result<(), AppError> {
    let readiness = state
        .discovery
        .readiness(&repository.location, CancellationToken::new())
        .await
        .map_err(driver_error)?;
    match readiness {
        Some(RepositoryReadiness::Ready) => return Ok(()),
        Some(RepositoryReadiness::GitOnly) => {}
        None => {
            return Err(AppError {
                kind: AppErrorKind::Driver,
                message: "repository is no longer a readable Git repository".into(),
            });
        }
    }

    state
        .driver
        .initialize_git_repository(repository, CancellationToken::new())
        .await
        .map_err(driver_error)?;
    match state
        .discovery
        .readiness(&repository.location, CancellationToken::new())
        .await
        .map_err(driver_error)?
    {
        Some(RepositoryReadiness::Ready) => Ok(()),
        _ => Err(AppError {
            kind: AppErrorKind::Driver,
            message: "Jujutsu initialization did not produce a readable repository".into(),
        }),
    }
}

fn storage_error(error: RegistryError) -> AppError {
    let message = match error {
        RegistryError::AlreadyInUse => {
            "Repository settings are in use by another jjcat instance. Close it and retry.".into()
        }
        RegistryError::UnsupportedSchema(version) => {
            format!("registry schema {version} requires a newer jjcat version")
        }
        _ => "repository registry could not be read or saved".into(),
    };
    AppError {
        kind: AppErrorKind::Storage,
        message,
    }
}

fn domain_error(error: crate::domain::DomainError) -> AppError {
    AppError {
        kind: AppErrorKind::InvalidInput,
        message: error.to_string(),
    }
}

fn domain_input_error(error: crate::domain::DomainError) -> AppError {
    AppError {
        kind: AppErrorKind::InvalidInput,
        message: error.to_string(),
    }
}

fn current_timestamp() -> String {
    OffsetDateTime::now_utc()
        .format(&Rfc3339)
        .expect("RFC3339 formatting is infallible for the current timestamp")
}

fn driver_error(error: DriverError) -> AppError {
    AppError {
        kind: match error.kind {
            DriverErrorKind::StaleOperation => AppErrorKind::Stale,
            DriverErrorKind::Cancelled => AppErrorKind::Cancelled,
            _ => AppErrorKind::Driver,
        },
        message: error.message,
    }
}

fn mutation_validation_error(error: MutationValidationError) -> AppError {
    AppError {
        kind: AppErrorKind::InvalidInput,
        message: error.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cancellation_is_distinct_from_driver_failure_on_the_wire() {
        let error = driver_error(DriverError {
            kind: DriverErrorKind::Cancelled,
            message: "cancelled".into(),
        });
        assert_eq!(serde_json::to_value(error).unwrap()["kind"], "cancelled");
    }

    #[test]
    fn history_requests_and_refreshes_respect_snapshot_identity() {
        let fixture: serde_json::Value =
            serde_json::from_str(include_str!("../tests/fixtures/registry-v3.json")).unwrap();
        let mut cached: CachedProjection = serde_json::from_value(
            fixture["cachedProjections"]
                .as_object()
                .unwrap()
                .values()
                .next()
                .unwrap()
                .clone(),
        )
        .unwrap();
        cached.projection.changes.push(
            serde_json::from_value(serde_json::json!({
                "changeId": "testchange", "commitId": "a".repeat(40), "summary": "fixture",
                "author": "Fixture Bot", "updatedAt": "2026-01-01T00:00:00Z", "bookmarks": [],
                "parents": [], "files": [], "conflict": false, "workingCopy": false, "empty": true
            }))
            .unwrap(),
        );
        cached.projection.history = Some(crate::domain::HistoryState {
            operation_id: "a".repeat(128),
            has_more: false,
        });
        let request = HistoryRequest {
            operation_id: "a".repeat(128),
            loaded_count: cached.projection.changes.len(),
        };
        assert!(history_request_matches(&cached, &request));
        assert!(!history_request_matches(
            &cached,
            &HistoryRequest {
                loaded_count: request.loaded_count + 1,
                ..request
            }
        ));
        assert!(!history_request_matches(
            &cached,
            &HistoryRequest {
                operation_id: "b".repeat(128),
                loaded_count: cached.projection.changes.len()
            }
        ));
        let mut refreshed = cached.projection.clone();
        refreshed.changes.clear();
        refreshed.history.as_mut().unwrap().has_more = true;
        preserve_loaded_history(&mut refreshed, &cached.projection);
        assert_eq!(refreshed, cached.projection);
        refreshed.history.as_mut().unwrap().operation_id = "b".repeat(128);
        refreshed.history.as_mut().unwrap().has_more = true;
        preserve_loaded_history(&mut refreshed, &cached.projection);
        assert!(refreshed.history.as_ref().unwrap().has_more);
    }

    #[test]
    fn active_refreshes_deduplicate_by_repository_and_request() {
        let first = RepositoryId("first".into());
        let second = RepositoryId("second".into());
        let mut active = ActiveRefreshes::default();

        let token = active.start(first.clone(), "request-one".into()).unwrap();
        assert!(active.start(first.clone(), "request-two".into()).is_err());
        assert!(active.start(second.clone(), "request-one".into()).is_err());
        assert!(active.start(second, "request-two".into()).is_ok());
        assert!(active.cancel("request-one"));
        assert!(token.is_cancelled());
        active.finish(&first, "stale-request");
        assert!(active.by_repository.contains_key(&first));
        active.finish(&first, "request-one");
        assert!(!active.by_repository.contains_key(&first));
    }

    #[test]
    fn mutation_previews_are_latest_per_repository_and_single_use() {
        let repository = RepositoryRecord::new(
            "fixture",
            RepositoryLocation::Local {
                path: "/fixtures/repository".into(),
            },
        )
        .unwrap();
        let intent = MutationIntent::Edit {
            target_commit_id: "0123456789abcdef0123456789abcdef01234567".into(),
        };
        let first = MutationPreview::build(
            "first-token".into(),
            &repository,
            &intent,
            "abcdef0123456789".into(),
            Vec::new(),
            None,
            None,
        )
        .unwrap();
        let second = MutationPreview::build(
            "second-token".into(),
            &repository,
            &intent,
            "abcdef0123456789".into(),
            Vec::new(),
            None,
            None,
        )
        .unwrap();
        let mut previews = MutationPreviews::default();
        previews.insert(StoredMutationPreview {
            preview: first,
            intent: intent.clone(),
        });
        previews.insert(StoredMutationPreview {
            preview: second,
            intent,
        });

        assert!(previews.repository_id("first-token").is_none());
        let request = ExecuteMutationRequest {
            token: "second-token".into(),
            confirmed: true,
        };
        previews.take_confirmed(&request).unwrap();
        assert!(previews.take_confirmed(&request).is_err());
    }

    #[test]
    fn remote_write_button_confirmation_consumes_preview() {
        let repository = RepositoryRecord::new(
            "fixture",
            RepositoryLocation::Local {
                path: "/fixtures/repository".into(),
            },
        )
        .unwrap();
        let intent = MutationIntent::Push {
            name: "main".into(),
            remote: "origin".into(),
        };
        let preview = MutationPreview::build(
            "push-token".into(),
            &repository,
            &intent,
            "abcdef0123456789".into(),
            Vec::new(),
            None,
            None,
        )
        .unwrap();
        let mut previews = MutationPreviews::default();
        previews.insert(StoredMutationPreview { preview, intent });
        let request = ExecuteMutationRequest {
            token: "push-token".into(),
            confirmed: true,
        };

        assert!(previews.take_confirmed(&request).is_ok());
        assert!(previews.repository_id("push-token").is_none());
    }

    #[test]
    fn active_mutations_are_repository_scoped() {
        let first = RepositoryId("first".into());
        let second = RepositoryId("second".into());
        let mut active = ActiveMutations::default();

        active.start(first.clone()).unwrap();
        assert!(active.start(first.clone()).is_err());
        assert!(active.start(second.clone()).is_ok());
        active.finish(&first);
        assert!(!active.contains(&first));
        assert!(active.contains(&second));
    }
}
