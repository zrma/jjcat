import type {
  AppError,
  HistoryRequest,
  RepositoryDraft,
  RepositorySourceDraft,
  RepositoryRecord,
  HandoffTarget,
  FileHandoffTarget,
  FileDiffRequest,
  FileDiffProjection,
  FileTimelineProjection,
  OperationLogProjection,
  RevisionFileProjection,
  RevisionFileRequest,
  RevisionTreeProjection,
  ExecuteMutationRequest,
  MutationExecution,
  MutationIntent,
  MutationPreview,
  ChangeRow,
} from "../types";
import {
  repositoryLocationKey,
  repositoryReadiness,
} from "../lib/repositorySources";
import { createRegistrySnapshot, fixtureFileContent, fixtureRevisionTree, projection } from "./fixtures";
import { applyMutation, mutationPreviewContent } from "./mutations";

export class InMemoryBridge {
  private readonly snapshot = createRegistrySnapshot();
  private readonly active = new Map<string, AbortController>();
  private readonly historyPhase = new Map<string, "normal" | "undone" | "redone">();
  private readonly mutationPreviews = new Map<
    string,
    { repositoryId: string; intent: MutationIntent; preview: MutationPreview }
  >();

  async loadRegistry() {
    return structuredClone(this.snapshot);
  }

  async loadChangeDetails(
    repositoryId: string,
    changeId: string,
    commitId: string,
  ): Promise<ChangeRow> {
    const selected = this.snapshot.registry.cachedProjections[
      repositoryId
    ]?.projection.changes.find(
      (candidate) =>
        candidate.changeId === changeId && candidate.commitId === commitId,
    );
    if (!selected) {
      throw {
        kind: "notFound",
        message: "The selected revision is not in the current projection.",
      } satisfies AppError;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 40));
    return structuredClone(selected);
  }

  async loadFileDiff(request: FileDiffRequest): Promise<FileDiffProjection> {
    const selected = this.snapshot.registry.cachedProjections[request.repositoryId]?.projection.changes
      .find((candidate) => candidate.changeId === request.changeId && candidate.commitId === request.commitId);
    const file = selected?.files.find((candidate) => candidate.path === request.path);
    if (!file) {
      throw { kind: "notFound", message: "The selected file is not in this change." } satisfies AppError;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 80));
    const fileName = file.path.split("/").pop() ?? file.path;
    const whitespaceLine = request.whitespaceMode === "preserve"
      ? [{ kind: "addition" as const, oldLine: null, newLine: 4, content: "  const spacing = true;" }]
      : [];
    return {
      repositoryId: request.repositoryId,
      changeId: request.changeId,
      commitId: request.commitId,
      file,
      whitespaceMode: request.whitespaceMode,
      binary: false,
      truncated: false,
      additions: 2 + whitespaceLine.length,
      deletions: 1,
      hunks: [
        {
          header: `@@ -1,3 +1,${3 + whitespaceLine.length} @@ ${fileName}`,
          lines: [
            {
              kind: "context",
              oldLine: 1,
              newLine: 1,
              content:
                `// ${fileName}: long context stays clipped while both comparison panes scroll together`,
            },
            { kind: "deletion", oldLine: 2, newLine: null, content: "const mode = \"legacy\";" },
            { kind: "addition", oldLine: null, newLine: 2, content: "const mode = \"jjcat\";" },
            { kind: "addition", oldLine: null, newLine: 3, content: "const remoteReady = true;" },
            ...whitespaceLine,
            { kind: "context", oldLine: 3, newLine: 3 + whitespaceLine.length, content: "export { mode };" },
          ],
        },
      ],
    };
  }

  async loadRevisionTree(
    repositoryId: string,
    changeId: string,
    commitId: string,
  ): Promise<RevisionTreeProjection> {
    const change = this.snapshot.registry.cachedProjections[
      repositoryId
    ]?.projection.changes.find(
      (candidate) =>
        candidate.changeId === changeId && candidate.commitId === commitId,
    );
    if (!change) {
      throw {
        kind: "notFound",
        message: "The selected revision is not in this repository.",
      } satisfies AppError;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 70));
    return {
      repositoryId,
      changeId,
      commitId,
      entries: fixtureRevisionTree(change),
      truncated: false,
    };
  }

  async loadRevisionFile(
    request: RevisionFileRequest,
  ): Promise<RevisionFileProjection> {
    const projection = this.snapshot.registry.cachedProjections[
      request.repositoryId
    ]?.projection;
    const change = projection?.changes.find(
      (candidate) =>
        candidate.changeId === request.changeId &&
        candidate.commitId === request.commitId,
    ) ?? projection?.changes[0];
    const entry = change
      ? fixtureRevisionTree(change).find((candidate) => candidate.path === request.path)
      : undefined;
    if (!entry) {
      throw {
        kind: "notFound",
        message: "The selected file is not present in this revision.",
      } satisfies AppError;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 55));
    return {
      repositoryId: request.repositoryId,
      changeId: request.changeId,
      commitId: request.commitId,
      entry,
      content: fixtureFileContent(request.path),
      binary: false,
      truncated: false,
    };
  }

  async loadFileTimeline(
    request: RevisionFileRequest,
  ): Promise<FileTimelineProjection> {
    const content = fixtureFileContent(request.path).split("\n");
    const now = Date.now();
    const completeHistory = [
      {
        changeId: "7f3a2b1c9d8e",
        commitId: "8b1c2d3e4f5a60718293a4b5c6d7e8f901234567",
        summary: "feat: add revision file inspection",
        author: "Avery Clark",
        timestamp: new Date(now - 20 * 60_000).toISOString(),
      },
      {
        changeId: "6079f94b91cd",
        commitId: "6079f94b91cdf7665c9fd282927f7d2d8f51b01a",
        summary: "feat: add file context actions",
        author: "Jordan Lee",
        timestamp: new Date(now - 4 * 24 * 60 * 60_000).toISOString(),
      },
      {
        changeId: "a1dc4f65930b",
        commitId: "a1dc4f65930b5c1203350b2391e004b512a4e744",
        summary: "feat: improve diff comparison readability",
        author: "Avery Clark",
        timestamp: "2026-02-04T09:30:00.000Z",
      },
      {
        changeId: "d88a6d54e430",
        commitId: "d88a6d54e430b3e68651685b9a9e5d5fe86e9637",
        summary: "feat: implement read-only repository cockpit",
        author: "Jordan Lee",
        timestamp: "2025-04-28T04:20:00.000Z",
      },
      {
        changeId: "0d0709a0e813",
        commitId: "0d0709a0e8134e24c87de7c5fb71c1cdf72a0ea1",
        summary: "feat: separate transcribe request for whisper model",
        author: "Avery Clark",
        timestamp: "2023-11-20T08:00:00.000Z",
      },
      {
        changeId: "9fbe961d35e1",
        commitId: "9fbe961d35e14e9391158c2d644f199aad934a25",
        summary: "feat: apply secure channel to online-onprem",
        author: "Jordan Lee",
        timestamp: "2023-07-31T02:10:00.000Z",
      },
      {
        changeId: "08113e4943f9",
        commitId: "08113e4943f9ecf26f3f29ce3f53242da27f8eed",
        summary: "test: make integration tests executable",
        author: "Avery Clark",
        timestamp: "2022-08-04T06:20:00.000Z",
      },
      {
        changeId: "2912fd10ad2b",
        commitId: "2912fd10ad2b8d32804f02219f2effd4b9a4c68d",
        summary: "fix: correct test fixture permissions",
        author: "Jordan Lee",
        timestamp: "2022-08-04T05:15:00.000Z",
      },
      {
        changeId: "d6fa44b2fa1a",
        commitId: "d6fa44b2fa1a632ee764726d9f0d98c3e12345a6",
        summary: "feat: initialize repository cockpit",
        author: "Avery Clark",
        timestamp: "2022-01-04T01:00:00.000Z",
      },
    ];
    const selectedHistoryIndex = completeHistory.findIndex(
      (entry) => entry.commitId === request.commitId,
    );
    const history = completeHistory.slice(Math.max(0, selectedHistoryIndex));
    await new Promise((resolve) => window.setTimeout(resolve, 90));
    return {
      repositoryId: request.repositoryId,
      changeId: request.changeId,
      commitId: request.commitId,
      path: request.path,
      history,
      lines: content.map((line, index) => {
        const source = index >= Math.max(1, content.length - 4) ? history[0] : history.at(-1)!;
        return {
          lineNumber: index + 1,
          originalLineNumber: index + 1,
          firstLineInHunk:
            index === 0 ||
            (index === Math.max(1, content.length - 4) && source.commitId === history[0].commitId),
          changeId: source.changeId,
          commitId: source.commitId,
          summary: source.summary,
          author: source.author,
          timestamp: source.timestamp,
          content: `${line}${index < content.length - 1 ? "\n" : ""}`,
        };
      }),
      binary: false,
      truncated: false,
    };
  }

  async loadOperationLog(repositoryId: string): Promise<OperationLogProjection> {
    if (!this.snapshot.registry.repositories.some((repository) => repository.id === repositoryId)) {
      throw { kind: "notFound", message: "Repository is not registered." } satisfies AppError;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 80));
    const now = Date.now();
    const phase = this.historyPhase.get(repositoryId) ?? "normal";
    const current =
      phase === "undone"
        ? {
            id: "a1b2c3d4e5f6",
            description: "undo: restore to operation e2d3c4b5a697",
            startedAt: new Date(now - 10_000).toISOString(),
            snapshot: false,
            current: true,
            undoEligible: true,
          }
        : phase === "redone"
          ? {
              id: "b2c3d4e5f6a7",
              description: "redo: restore to operation f1e2d3c4b5a6",
              startedAt: new Date(now - 10_000).toISOString(),
              snapshot: false,
              current: true,
              undoEligible: true,
            }
          : {
              id: "f1e2d3c4b5a6",
              description: "describe commit fixture",
              startedAt: new Date(now - 60_000).toISOString(),
              snapshot: false,
              current: true,
              undoEligible: true,
            };
    return {
      repositoryId,
      undoTarget: current.id,
      redoTarget: phase === "undone" ? current.id : null,
      operations: [
        current,
        ...(phase === "undone" || phase === "redone"
          ? [
              {
                id: "f1e2d3c4b5a6",
                description: "describe commit fixture",
                startedAt: new Date(now - 60_000).toISOString(),
                snapshot: false,
                current: false,
                undoEligible: false,
              },
            ]
          : []),
        {
          id: "e2d3c4b5a697",
          description: "snapshot working copy",
          startedAt: new Date(now - 4 * 60_000).toISOString(),
          snapshot: true,
          current: false,
          undoEligible: false,
        },
        {
          id: "d3c4b5a69788",
          description: "new empty commit",
          startedAt: new Date(now - 12 * 60_000).toISOString(),
          snapshot: false,
          current: false,
          undoEligible: false,
        },
      ],
    };
  }

  async previewMutation(
    repositoryId: string,
    intent: MutationIntent,
  ): Promise<MutationPreview> {
    const projection =
      this.snapshot.registry.cachedProjections[repositoryId]?.projection;
    const repository = this.snapshot.registry.repositories.find(
      (candidate) => candidate.id === repositoryId,
    );
    if (!projection || !repository) {
      throw {
        kind: "notFound",
        message: "Repository is not registered.",
      } satisfies AppError;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 100));
    const candidates =
      intent.kind === "pruneEmpty"
        ? projection.changes
            .filter(
              (change) =>
                change.empty &&
                !change.workingCopy &&
                (change.workspaceCopies?.length ?? 0) === 0 &&
                !/^0+$/.test(change.commitId) &&
                change.bookmarks.length === 0,
            )
            .map((change) => ({
              changeId: change.changeId,
              commitId: change.commitId,
              summary: change.summary,
            }))
        : [];
    if (intent.kind === "removeWorkspace") {
      const workspace = projection.workspaces.find(
        (candidate) => candidate.name === intent.name,
      );
      if (!workspace || workspace.current || !workspace.empty) {
        throw {
          kind: "invalidInput",
          message:
            "Only a registered, non-current workspace with an empty working copy can be removed.",
        } satisfies AppError;
      }
    }
    const content = mutationPreviewContent(intent, projection.workspaces);
    const token = crypto.randomUUID();
    const preview: MutationPreview = {
      token,
      repositoryId,
      repositoryDisplayName: repository.displayName,
      kind: intent.kind,
      expectedOperationId: "f1e2d3c4b5a697887766554433221100",
      candidates,
      ...content,
    };
    this.mutationPreviews.set(token, { repositoryId, intent, preview });
    return structuredClone(preview);
  }

  async executeMutation(
    request: ExecuteMutationRequest,
  ): Promise<MutationExecution> {
    const stored = this.mutationPreviews.get(request.token);
    if (!stored) {
      throw {
        kind: "stale",
        message: "Mutation preview is missing, expired, or already used.",
      } satisfies AppError;
    }
    if (!request.confirmed) {
      throw {
        kind: "confirmation",
        message: "Confirm the exact mutation preview before execution.",
      } satisfies AppError;
    }
    this.mutationPreviews.delete(request.token);
    const cached = this.snapshot.registry.cachedProjections[stored.repositoryId];
    const removedWorkspaceName =
      stored.intent.kind === "removeWorkspace" ? stored.intent.name : null;
    const removedWorkspaceCommitId = removedWorkspaceName
      ? cached.projection.workspaces.find(
          (workspace) => workspace.name === removedWorkspaceName,
        )?.commitId
      : undefined;
    applyMutation(cached.projection.changes, stored.intent, stored.preview.candidates);
    this.historyPhase.set(
      stored.repositoryId,
      stored.intent.kind === "undo"
        ? "undone"
        : stored.intent.kind === "redo"
          ? "redone"
          : "normal",
    );
    if (stored.intent.kind === "removeWorkspace") {
      const workspaceName = stored.intent.name;
      cached.projection.workspaces = cached.projection.workspaces.filter(
        (workspace) => workspace.name !== workspaceName,
      );
      cached.projection.changes.forEach((change) => {
        change.workspaceCopies = (change.workspaceCopies ?? []).filter(
          (name) => name !== workspaceName,
        );
      });
      if (removedWorkspaceCommitId) {
        const changeIndex = cached.projection.changes.findIndex(
          (change) => change.commitId === removedWorkspaceCommitId,
        );
        if (changeIndex >= 0) cached.projection.changes.splice(changeIndex, 1);
      }
    }
    const now = new Date().toISOString();
    cached.cachedAt = now;
    cached.projection.refreshedAt = now;
    const operationLog = await this.loadOperationLog(stored.repositoryId);
    return {
      previewToken: request.token,
      repositoryId: stored.repositoryId,
      kind: stored.intent.kind,
      previousOperationId: stored.preview.expectedOperationId,
      operationId: "a1b2c3d4e5f607182736455463728190",
      message: `${stored.preview.title} completed`,
      recoveryRequired: false,
      projection: structuredClone(cached.projection),
      operationLog,
    };
  }

  async registerRepository(draft: RepositoryDraft) {
    const repository: RepositoryRecord = {
      id: crypto.randomUUID(),
      displayName: draft.displayName,
      location: draft.location,
      pinned: false,
      lastOpenedAt: new Date().toISOString(),
    };
    this.snapshot.registry.repositories.push(repository);
    this.snapshot.registry.selectedRepository = repository.id;
    this.snapshot.registry.openRepositoryIds.push(repository.id);
    return this.loadRegistry();
  }

  async registerRepositorySource(draft: RepositorySourceDraft) {
    const locationKey = repositoryLocationKey(draft.location);
    let source = this.snapshot.registry.repositorySources.find(
      (source) => repositoryLocationKey(source.location) === locationKey,
    );
    if (source) {
      source.displayName = draft.displayName;
      source.scanDepth = draft.scanDepth;
    } else {
      source = {
        id: crypto.randomUUID(),
        displayName: draft.displayName,
        location: draft.location,
        scanDepth: draft.scanDepth,
      };
      this.snapshot.registry.repositorySources.push(source);
    }
    const existingCatalog = this.snapshot.registry.sourceCatalogs[source.id];
    this.snapshot.registry.sourceCatalogs[source.id] = {
      sourceId: source.id,
      scannedAt: new Date().toISOString(),
      repositories: existingCatalog?.repositories ?? [],
    };
    return this.loadRegistry();
  }

  async scanRepositorySource(sourceId: string) {
    const source = this.snapshot.registry.repositorySources.find(
      (candidate) => candidate.id === sourceId,
    );
    if (!source) {
      throw { kind: "notFound", message: "Repository source is not registered." } satisfies AppError;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 220));
    const existing = this.snapshot.registry.sourceCatalogs[sourceId];
    this.snapshot.registry.sourceCatalogs[sourceId] = {
      sourceId,
      scannedAt: new Date().toISOString(),
      repositories: existing?.repositories ?? [],
    };
    return this.loadRegistry();
  }

  async openDiscoveredRepository(sourceId: string, relativePath: string) {
    const discovered = this.snapshot.registry.sourceCatalogs[sourceId]?.repositories.find(
      (candidate) => candidate.relativePath === relativePath,
    );
    if (!discovered) {
      throw { kind: "notFound", message: "Discovered repository is not available." } satisfies AppError;
    }
    if (repositoryReadiness(discovered) === "gitOnly") {
      throw {
        kind: "invalidInput",
        message: "Set up Jujutsu before opening this Git repository.",
      } satisfies AppError;
    }
    let repository = this.snapshot.registry.repositories.find(
      (candidate) =>
        JSON.stringify(candidate.location) === JSON.stringify(discovered.location),
    );
    if (!repository) {
      repository = {
        id: crypto.randomUUID(),
        displayName: discovered.displayName,
        location: discovered.location,
        pinned: false,
        lastOpenedAt: new Date().toISOString(),
        readiness: discovered.readiness,
      };
      this.snapshot.registry.repositories.push(repository);
    }
    return this.selectRepository(repository.id);
  }

  async initializeRepository(repositoryId: string) {
    const repository = this.snapshot.registry.repositories.find(
      (candidate) => candidate.id === repositoryId,
    );
    if (!repository) {
      throw {
        kind: "notFound",
        message: "Repository is not registered.",
      } satisfies AppError;
    }
    repository.readiness = "ready";
    return this.selectRepository(repositoryId);
  }

  async initializeDiscoveredRepository(
    sourceId: string,
    relativePath: string,
  ) {
    const discovered =
      this.snapshot.registry.sourceCatalogs[sourceId]?.repositories.find(
        (candidate) => candidate.relativePath === relativePath,
      );
    if (!discovered) {
      throw {
        kind: "notFound",
        message: "Discovered repository is not available.",
      } satisfies AppError;
    }
    discovered.readiness = "ready";
    let repository = this.snapshot.registry.repositories.find(
      (candidate) =>
        repositoryLocationKey(candidate.location) ===
        repositoryLocationKey(discovered.location),
    );
    if (!repository) {
      repository = {
        id: crypto.randomUUID(),
        displayName: discovered.displayName,
        location: discovered.location,
        pinned: false,
        lastOpenedAt: null,
        readiness: "ready",
      };
      this.snapshot.registry.repositories.push(repository);
    } else {
      repository.readiness = "ready";
    }
    return this.selectRepository(repository.id);
  }

  async removeRepositorySource(sourceId: string) {
    const previousLength = this.snapshot.registry.repositorySources.length;
    this.snapshot.registry.repositorySources =
      this.snapshot.registry.repositorySources.filter((source) => source.id !== sourceId);
    if (this.snapshot.registry.repositorySources.length === previousLength) {
      throw { kind: "notFound", message: "Repository source is not registered." } satisfies AppError;
    }
    delete this.snapshot.registry.sourceCatalogs[sourceId];
    return this.loadRegistry();
  }

  async removeRepository(repositoryId: string) {
    const index = this.snapshot.registry.repositories.findIndex(
      (repository) => repository.id === repositoryId,
    );
    if (index < 0) {
      throw { kind: "notFound", message: "Repository is not registered." } satisfies AppError;
    }
    this.snapshot.registry.repositories.splice(index, 1);
    delete this.snapshot.registry.cachedProjections[repositoryId];
    const openIndex = this.snapshot.registry.openRepositoryIds.indexOf(repositoryId);
    this.snapshot.registry.openRepositoryIds = this.snapshot.registry.openRepositoryIds.filter(
      (candidate) => candidate !== repositoryId,
    );
    if (this.snapshot.registry.selectedRepository === repositoryId) {
      this.snapshot.registry.selectedRepository =
        this.snapshot.registry.openRepositoryIds[openIndex] ??
        this.snapshot.registry.openRepositoryIds[openIndex - 1] ??
        null;
    }
    return this.loadRegistry();
  }

  async listSshHosts() {
    return ["fixture-host", "staging-fixture"];
  }

  async listRemoteDirectories(_host: string, path: string) {
    const normalized = path === "~/" ? "/fixtures/remote" : path.replace(/\/$/, "") || "/";
    const fixtures: Record<string, string[]> = {
      "/fixtures/remote": ["/fixtures/remote/projects", "/fixtures/remote/sandboxes"],
      "/fixtures/remote/projects": [
        "/fixtures/remote/projects/infra-lab",
        "/fixtures/remote/projects/product-app",
      ],
    };
    const parent =
      normalized === "/"
        ? null
        : normalized.slice(0, normalized.lastIndexOf("/")) || "/";
    return {
      path: normalized,
      parent,
      directories: fixtures[normalized] ?? [],
    };
  }

  async selectRepository(repositoryId: string) {
    const repository = this.snapshot.registry.repositories.find(
      (candidate) => candidate.id === repositoryId,
    );
    if (!repository) {
      throw { kind: "notFound", message: "Repository is not registered." } satisfies AppError;
    }
    if (repositoryReadiness(repository) === "gitOnly") {
      throw {
        kind: "invalidInput",
        message: "Set up Jujutsu before opening this Git repository.",
      } satisfies AppError;
    }
    if (!this.snapshot.registry.openRepositoryIds.includes(repositoryId)) {
      this.snapshot.registry.openRepositoryIds.push(repositoryId);
    }
    this.snapshot.registry.selectedRepository = repositoryId;
    repository.lastOpenedAt = new Date().toISOString();
    return this.loadRegistry();
  }

  async updateOpenRepositories(openRepositoryIds: string[], selectedRepository: string | null) {
    const known = new Set(this.snapshot.registry.repositories.map((repository) => repository.id));
    if (
      new Set(openRepositoryIds).size !== openRepositoryIds.length ||
      openRepositoryIds.some((repositoryId) => !known.has(repositoryId)) ||
      (selectedRepository !== null && !openRepositoryIds.includes(selectedRepository))
    ) {
      throw { kind: "invalidInput", message: "Open repository state is invalid." } satisfies AppError;
    }
    if (
      openRepositoryIds.some((repositoryId) => {
        const repository = this.snapshot.registry.repositories.find(
          (candidate) => candidate.id === repositoryId,
        );
        return repository && repositoryReadiness(repository) === "gitOnly";
      })
    ) {
      throw {
        kind: "invalidInput",
        message: "Set up Jujutsu before opening this Git repository.",
      } satisfies AppError;
    }
    this.snapshot.registry.openRepositoryIds = [...openRepositoryIds];
    this.snapshot.registry.selectedRepository = selectedRepository;
    if (selectedRepository) {
      const selected = this.snapshot.registry.repositories.find(
        (repository) => repository.id === selectedRepository,
      );
      if (selected) selected.lastOpenedAt = new Date().toISOString();
    }
    return this.loadRegistry();
  }

  async setRepositoryPinned(repositoryId: string, pinned: boolean) {
    const repository = this.snapshot.registry.repositories.find(
      (candidate) => candidate.id === repositoryId,
    );
    if (!repository) {
      throw { kind: "notFound", message: "Repository is not registered." } satisfies AppError;
    }
    repository.pinned = pinned;
    return this.loadRegistry();
  }

  async refreshRepository(repositoryId: string, requestId: string, historyRequest?: HistoryRequest) {
    const controller = new AbortController();
    this.active.set(requestId, controller);
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(resolve, 650);
      controller.signal.addEventListener("abort", () => {
        window.clearTimeout(timer);
        reject({ kind: "cancelled", message: "Repository refresh was cancelled." } satisfies AppError);
      });
    }).finally(() => this.active.delete(requestId));
    const repository = this.snapshot.registry.repositories.find((item) => item.id === repositoryId);
    if (repository?.location.kind === "ssh") {
      throw { kind: "driver", message: "SSH repository is disconnected; cached data is still available." } satisfies AppError;
    }
    const cached = this.snapshot.registry.cachedProjections[repositoryId];
    if (!cached) {
      throw { kind: "notFound", message: "Repository projection is missing." } satisfies AppError;
    }
    if (historyRequest) {
      if (cached.projection.history?.operationId !== historyRequest.operationId || cached.projection.changes.length !== historyRequest.loadedCount) {
        throw { kind: "stale", message: "History changed. Retry using the current history view." } satisfies AppError;
      }
      const next = projection(repositoryId, cached.cachedAt, historyRequest.loadedCount + 200).projection;
      cached.projection.changes.push(...next.changes.slice(historyRequest.loadedCount));
      cached.projection.history = next.history;
      return structuredClone(cached);
    }
    const refreshedAt = new Date().toISOString();
    cached.cachedAt = refreshedAt;
    cached.projection.refreshedAt = refreshedAt;
    return structuredClone(cached);
  }

  async cancelRefresh(requestId: string) {
    const active = this.active.get(requestId);
    active?.abort();
    return Boolean(active);
  }

  async previewRepositoryHandoff(repositoryId: string, target: HandoffTarget) {
    const repository = this.repository(repositoryId);
    return {
      repositoryDisplayName: repository.displayName,
      target,
      actionLabel: target === "editor" ? "Open in VS Code" : "Open terminal",
    } as const;
  }

  async launchRepositoryHandoff(repositoryId: string, target: HandoffTarget) {
    return this.previewRepositoryHandoff(repositoryId, target);
  }

  async launchFileHandoff(
    repositoryId: string,
    path: string,
    target: FileHandoffTarget,
  ) {
    const repository = this.repository(repositoryId);
    if (target === "reveal" && repository.location.kind !== "local") {
      throw {
        kind: "invalidInput",
        message: "Show in Finder is available only for local repositories",
      } satisfies AppError;
    }
    return {
      repositoryDisplayName: repository.displayName,
      filePath: path,
      target,
      actionLabel: target === "editor" ? "Open in VS Code" : "Show in Finder",
    } as const;
  }

  private repository(repositoryId: string) {
    const repository = this.snapshot.registry.repositories.find(
      (candidate) => candidate.id === repositoryId,
    );
    if (!repository) {
      throw { kind: "notFound", message: "Repository is not registered." } satisfies AppError;
    }
    return repository;
  }
}
