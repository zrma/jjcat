# Security Policy

## Supported Versions

`jjcat`은 아직 실행 가능한 release가 없는 pre-alpha foundation이다. 현재 지원되는 release
line이나 security update SLA는 없다.

## Reporting A Vulnerability

credential, private host/repository identity, command injection, unsafe remote execution 또는
민감정보 노출 가능성은 public issue에 게시하지 않는다.

GitHub private vulnerability reporting이 활성화되어 있다. 민감한 상세정보는 public
issue 대신 [Report a vulnerability](https://github.com/zrma/jjcat/security/advisories/new)를
통해 제출한다. 해당 기능을 사용할 수 없다면 세부정보를 공개하지 않은 채 private contact
channel을 요청한다.

보고에는 synthetic reproduction, 영향 범위와 안전한 최소 설명만 포함한다. 실제 secret,
private key, 내부 address, 전체 SSH config나 raw diagnostic bundle은 보내지 않는다.

## Linux와 BSD의 GTK 의존성

[`RUSTSEC-2024-0429`](https://rustsec.org/advisories/RUSTSEC-2024-0429.html)는
`glib`의 `VariantStrIter`에 영향을 준다. Tauri 2.13과 GTK 0.19로 갱신하면서
Linux와 BSD 의존성 트리에서 취약 버전을 제거하고 기존 예외를 해제했다.

의존성을 갱신하거나 Linux 패키지를 만들기 전에는 `src-tauri/Cargo.lock`에 있는
모든 `glib` 버전을 확인한다. 저장소 계약 검사는 수정 버전인 0.20.0 이상을 요구한다.
macOS 빌드에서 사용하지 않는 패키지도 검사 대상이다.
