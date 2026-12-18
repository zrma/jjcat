mod commands;
mod discovery;
pub mod domain;
pub mod driver;
mod handoff;
pub mod mutation;
mod process;
mod registry;
mod remote_script;
#[cfg(any(target_os = "macos", all(unix, test)))]
mod restart;
#[cfg(target_os = "macos")]
mod single_instance;
mod ssh_config;

use tauri::Manager;
#[cfg(target_os = "macos")]
use tauri::menu::{MenuItem, MenuItemKind, PredefinedMenuItem};
use tauri::{Emitter, menu::Menu};
use tauri_plugin_window_state::StateFlags;

const CHECK_FOR_UPDATES_MENU_ID: &str = "check-for-updates";
const CHECK_FOR_UPDATES_EVENT: &str = "jjcat://check-for-updates";

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder.plugin(single_instance::init());
    #[cfg(not(target_os = "macos"))]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
    }));
    let app = builder
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .build(),
        )
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .menu(app_menu)
        .on_menu_event(|app, event| {
            if event.id() == CHECK_FOR_UPDATES_MENU_ID {
                let _ = app.emit(CHECK_FOR_UPDATES_EVENT, ());
            }
        })
        .setup(|app| {
            let app_data_dir = app.path().app_data_dir()?;
            let mut state = commands::AppState::new(app_data_dir.join("registry.json"));
            // singleton 알림이 실패해도 경쟁 process가 registry를 열지 못하게 한다.
            state.acquire_registry()?;
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::load_registry,
            commands::list_ssh_hosts,
            commands::list_remote_directories,
            commands::load_change_details,
            commands::load_file_diff,
            commands::load_revision_tree,
            commands::load_revision_file,
            commands::load_file_timeline,
            commands::load_operation_log,
            commands::preview_mutation,
            commands::execute_mutation,
            commands::register_repository,
            commands::register_repository_source,
            commands::scan_repository_source,
            commands::open_discovered_repository,
            commands::initialize_repository,
            commands::initialize_discovered_repository,
            commands::remove_repository_source,
            commands::select_repository,
            commands::update_open_repositories,
            commands::set_repository_pinned,
            commands::remove_repository,
            commands::preview_repository_handoff,
            commands::launch_repository_handoff,
            commands::launch_file_handoff,
            commands::refresh_repository,
            commands::cancel_refresh,
        ])
        .build(tauri::generate_context!())
        .expect("failed to build jjcat");

    #[cfg(target_os = "macos")]
    let mut restarting = false;
    #[cfg(target_os = "macos")]
    app.run(move |app_handle, event| match event {
        tauri::RunEvent::Ready => {
            if let Some(main_window) = app_handle.get_webview_window("main") {
                let _ = main_window.show();
                let _ = main_window.set_focus();
                restart::activate_if_backgrounded();
            }
        }
        tauri::RunEvent::ExitRequested { code, .. } => {
            restarting = code == Some(tauri::RESTART_EXIT_CODE);
        }
        tauri::RunEvent::Exit if restarting => restart::open_in_foreground(app_handle),
        _ => {}
    });
    #[cfg(not(target_os = "macos"))]
    app.run(|_, _| {});
}

fn app_menu(app: &tauri::AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let menu = Menu::default(app)?;
    #[cfg(target_os = "macos")]
    if let Some(MenuItemKind::Submenu(app_submenu)) = menu.items()?.first() {
        let check_for_updates = MenuItem::with_id(
            app,
            CHECK_FOR_UPDATES_MENU_ID,
            "Check for Updates…",
            true,
            None::<&str>,
        )?;
        let separator = PredefinedMenuItem::separator(app)?;
        app_submenu.insert_items(&[&check_for_updates, &separator], 1)?;
    }
    Ok(menu)
}
