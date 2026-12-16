# Publication Policy

## Classification

`jjcat`의 tracked repository surface는 `public`이다. 이것은 content classification이며
GitHub 같은 remote의 live visibility 선언이 아니다. remote가 없거나 private여도 문서,
source, fixture, snapshot, change description과 CI 설정을 공개 가능한 `public-ready`
수준으로 유지한다. remote visibility와 license는 서로 독립된 별도 상태다.

## Publishable Content

- product, architecture와 protocol decision
- 합성 repository, host, user, path와 operation identifier를 사용한 fixture
- 재현 가능한 test command와 redacted pass/fail 판정
- source code, public dependency metadata와 user documentation
- 구현 상태와 repository-owned milestone evidence

## Local-only Content

- credential, token, private key, SSH agent/socket 정보
- 실제 host alias, username, home/checkout path, network address와 private repository inventory
- prompt, 대화 transcript, model scratchpad, memory와 raw tool stdout/stderr
- 로컬 draft/bookmark 상태, 외부 저장소 revision과 machine-specific diagnostic bundle
- 비공개 vulnerability detail과 reporter identity

필요한 예시는 `<repo-root>`, `<home>`, `<private-host>`, `<internal-ip>` 같은 placeholder 또는
명시적인 합성 값을 사용한다. private inventory denylist를 이 저장소나 CI에 넣지 않는다.

## AI-assisted Work

- AI가 만든 결과도 동일한 spec, test, review와 user-visible evidence를 통과해야 한다.
- model 응답이나 tool success는 구현 증거가 아니다. repository test와 실제 동작이 기준이다.
- durable decision만 문서화하고 prompt, transcript, memory와 전체 진단 로그는 게시하지 않는다.
- configured change attribution은 유지하되 local environment context를 change description에
  넣지 않는다.

## Gate Matrix

모든 local change와 private/public remote push 전에 다음을 확인한다.

1. `scripts/check.sh`와 `scripts/check-publication-boundary.py`를 실행한다.
2. push될 tree와 change description에 local-only content가 없는지 확인한다.
3. root `LICENSE`, package metadata, README와 manifest의 license 선언이 일치하는지 확인한다.

public remote 생성, private에서 public으로 visibility 전환, public push 직전에는 다음을
추가로 확인한다.

1. remote owner/name과 live visibility를 확인한다.
2. 권한 있는 machine-local private-inventory gate를 실행한다.
3. 현재 tree뿐 아니라 공개될 reachable history와 change description을 검사한다.
4. private vulnerability reporting channel을 준비한다.

push, tag/release, visibility 변경과 history rewrite는 각각 별도의 외부 write다. CI는 공개
후 backstop이며 최초 노출을 막는 local preflight를 대체하지 않는다.

## Public Reports And Releases

- security-sensitive 내용은 public issue에 올리지 않고 `SECURITY.md`의 private 경로를 쓴다.
- issue와 release note에는 재현에 필요한 최소 synthetic evidence만 포함한다.
- release artifact가 생기면 source tree와 별도로 artifact, checksum, install/run smoke를
  검증한다.
- release tag는 `scripts/check-release-version.py`가 검증한 source version과 정확히
  일치해야 한다.
- v0.9.0 macOS public beta는 Apple Silicon용 ad-hoc-signed/not-notarized
  prerelease로 게시한다. ad-hoc 서명은 앱 번들 무결성만 봉인하며 Developer ID
  신원 보증을 제공하지 않는다. artifact checksum, 표준 Gatekeeper 최초 실행 안내,
  clean install, launch/restart와 대표 local/SSH repository smoke가 모두 통과해야
  한다.
- updater-enabled beta는 versioned app archive와 Tauri Minisign signature를 먼저
  게시하고 그 archive를 가리키는 rolling manifest를 마지막에 교체한다. release 전에는
  archive/signature의 cryptographic match, 두 macOS platform alias, packaged app identity와
  no-forced-restart behavior를 확인한다. private key와 password는 tracked artifact나
  workflow log에 포함하지 않는다.
- 사용자가 Gatekeeper를 끄거나 quarantine attribute를 제거하도록 안내하지 않는다.

## macOS 재시작 배포 조건

Release는 같은 커밋의 `macos-restart.yml`이 성공해야 빌드와 게시를 시작한다.
검증 작업에는 읽기 권한만 부여하며 서명 키를 전달하지 않는다. 관련 의존성, 네이티브
코드와 검사 절차가 main에서 바뀔 때도 실행한다.

로그인된 macOS 데스크톱에서 `pnpm install --frozen-lockfile`, `pnpm build`,
`scripts/verify-macos-restart.py` 순으로 재현한다. 검사 중 창을 전환하지 않는다.
임시 앱 ID를 공유하는 두 번들을 같은 소스로 빌드한다. 첫 앱은 테스트 화면에서
업데이터의 Tauri 재시작 명령을 호출하고, 교체된 앱은 제품 화면을 사용한다.

기존 프로세스가 종료된 뒤 원래 경로의 새 프로세스 하나가 전면 앱과 첫 일반 창을
모두 소유해야 한다. 다른 앱으로 전환한 뒤에도 포커스가 유지되어야 한다.
GUI 세션 부재, 시간 초과나 검사 실패를 건너뛰지 않는다. 서명된 파일의 다운로드와
설치, 이전 버전에서의 업그레이드는 별도로 검증한다.

## macOS Developer Identity Decision

Decision status: deferred, not planned work.

- Developer ID signing과 notarization에는
  [유료 Apple Developer Program 연간 membership](https://developer.apple.com/support/compare-memberships/)이
  필요하다. 현재 개인 오픈소스 beta의 배포 규모와 지원 비용은 이 구독을
  정당화하지 않으므로 가입하거나 credential을 구성하지 않는다.
- 현재 ad-hoc-signed/not-notarized 배포는 미완료 상태가 아니라 의도적으로 선택한
  release contract다. 표준 Gatekeeper 최초 실행 안내를 유지하고 보안 제어를 끄거나
  quarantine attribute를 제거하도록 안내하지 않는다.
- Tauri updater의 Minisign signature는 게시된 update를 승인하는 별도 보안 경계이며,
  Apple Developer identity나 notarization을 대신하지 않는다.
- 배포량 또는 Gatekeeper 관련 지원 비용이 연간 membership을 정당화할 때만 새
  distribution decision으로 재검토한다. 그 전에는 roadmap의 active 또는 pending
  implementation으로 취급하지 않는다.
