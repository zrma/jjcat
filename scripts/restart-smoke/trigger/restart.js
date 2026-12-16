// 교체 전 앱에서만 업데이터와 같은 Tauri 명령을 한 번 호출한다.
if (!localStorage.getItem("restartRequested")) {
  localStorage.setItem("restartRequested", "1");
  setTimeout(() => window.__TAURI_INTERNALS__.invoke("plugin:process|restart"), 1800);
}
