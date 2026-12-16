//! macOS 업데이트 재시작과 이전 버전의 백그라운드 실행을 처리한다.

use std::ffi::OsString;
use std::path::Path;
use std::process::Command;

#[cfg(target_os = "macos")]
use tauri::Manager;

#[cfg(target_os = "macos")]
pub fn activate_if_backgrounded() {
    use objc2_app_kit::{NSRunningApplication, NSWorkspace, NSWorkspaceOpenConfiguration};

    // 이전 버전이 open -g로 시작한 경우 창 포커스만으로는 앱이 활성화되지 않는다.
    // Ready에서 한 번만 요청하며 다른 사본이 실행 중이면 대상이 모호하므로 건너뛴다.
    let current = NSRunningApplication::currentApplication();
    if current.isActive() || current.isHidden() {
        return;
    }
    let (Some(id), Some(bundle)) = (current.bundleIdentifier(), current.bundleURL()) else {
        return;
    };
    if NSRunningApplication::runningApplicationsWithBundleIdentifier(&id).len() != 1 {
        return;
    }
    let config = NSWorkspaceOpenConfiguration::configuration();
    config.setActivates(true);
    config.setCreatesNewApplicationInstance(false);
    config.setAddsToRecentItems(false);
    config.setPromptsUserIfNeeded(false);
    NSWorkspace::sharedWorkspace()
        .openApplicationAtURL_configuration_completionHandler(&bundle, &config, None);
}

fn foreground_command(binary: &Path, args: &[OsString]) -> Option<Command> {
    let bundle = binary.ancestors().nth(3)?;
    if !binary.is_absolute()
        || bundle.extension()? != "app"
        || binary.parent()? != bundle.join("Contents/MacOS")
    {
        return None;
    }

    // Tauri 2.12의 open -n -g는 새 앱을 백그라운드로 보낸다.
    let mut command = Command::new("/usr/bin/open");
    command
        .arg("-n")
        .arg(bundle)
        .arg("--args")
        .args(args.iter().skip(1));
    Some(command)
}

#[cfg(target_os = "macos")]
pub fn open_in_foreground(app: &tauri::AppHandle) {
    // Exit 시점에는 단일 인스턴스 소켓이 닫혔다. 새 앱은 기존 프로세스의 잠금 해제를 기다린다.
    let env = app.env();
    let Ok(binary) = tauri::process::current_binary(&env) else {
        return;
    };
    let Some(mut command) = foreground_command(&binary, &env.args_os) else {
        return;
    };
    if command.output().is_ok_and(|output| output.status.success()) {
        // 성공 시 Tauri의 기본 재실행을 중복 호출하지 않는다. 실패하면 기본 경로에 맡긴다.
        app.cleanup_before_exit();
        std::process::exit(0);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn restart_opens_the_replaced_bundle_in_front_and_preserves_arguments() {
        let command = foreground_command(
            Path::new("/Test App.app/Contents/MacOS/jjcat"),
            &["jjcat".into(), "--flag".into(), "two words".into()],
        )
        .unwrap();
        assert_eq!(command.get_program(), "/usr/bin/open");
        assert_eq!(
            command.get_args().collect::<Vec<_>>(),
            ["-n", "/Test App.app", "--args", "--flag", "two words"]
        );
    }

    #[test]
    fn unbundled_binaries_keep_the_default_restart_path() {
        for binary in [
            "/target/debug/jjcat",
            "/Example/Contents/MacOS/jjcat",
            "/Test.app/Contents/Helpers/jjcat",
            "Test.app/Contents/MacOS/jjcat",
        ] {
            assert!(foreground_command(Path::new(binary), &[]).is_none());
        }
    }
}
