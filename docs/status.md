# Project Status

## VCS Maintenance

개발 `main`의 선형 history를 local canonical gate와 CI의 실제 candidate head에서
검사한다. local finalize는 기본 bookmark를 보존하고 검증된 change 뒤에 empty working
copy를 만든다. 별도 closeout 검사는 보조 workspace·참조 없는 head·Git 등록과 지정한
임시 경로를 검사하며 active/WIP를 자동 삭제하지 않는다. 계약은 `docs/VCS_WORKFLOW.md`다.
원격 서버의 merge 거절 정책은 `.github/main-ruleset.json`이 선언하며 local/CI 검사와
구분해 적용·검증한다.

## Current Milestone

macOS 재시작 회귀 검사는 관련 `main` 변경과 모든 릴리스 태그에서 실행한다.
실패하면 배포를 중단하고 `docs/PUBLICATION.md`의 절차로 재현한다.

`v0.9.31` Apple Silicon macOS beta는 **Restart to update** 후 새 앱이 다른 창 뒤에
남는 문제를 수정한다. 이전 버전에서 시작하는 첫 업데이트의 활성화 처리와 검증 범위는
`docs/ARCHITECTURE.md`, 업데이트 절차는 `docs/releases/v0.9.31.md`를 따른다.

`v0.9.30` Apple Silicon macOS beta는 가상 루트의 상태 배지와 커밋 메시지를 분리한다.
업데이트 절차는 `docs/releases/v0.9.30.md`를 따른다.

`v0.9.29` Apple Silicon macOS beta는 가상 루트 시각이 접힌 이력의 날짜 범위에 포함되던
문제를 수정한다. 업데이트 절차는 `docs/releases/v0.9.29.md`를 따른다.

`v0.9.28` Apple Silicon macOS beta는 히스토리 기본 모드를 Adaptive로 설정한다.
접기 규칙은 `docs/ARCHITECTURE.md`, 업데이트 절차는 `docs/releases/v0.9.28.md`를 따른다.

`v0.9.27` Apple Silicon macOS beta는 Tauri 업데이터 `2.14.1`을 사용한다.
배포와 업데이트 절차는 `docs/releases/v0.9.27.md`를 따른다.

`v0.9.26` Apple Silicon macOS beta는 Rustls `0.23.46`을 반영하는 보안 릴리스다.
다운로드와 signed updater 절차는 `docs/releases/v0.9.26.md`가 소유한다.

`v0.9.25` Apple Silicon macOS beta를 배포하고 native updater 설치까지 검증했다. 현재
active milestone은 없다. 잘못되거나 잘린 UTF-8 등록 파일은 원본 바이트를 손상 backup으로
보존하고 빈 상태로 복구한다. 기존 backup·미래 schema와 실제 I/O 오류 보호를 유지한다.
키보드 Show more/Show all/Collapse는 가상 window 교체와 구간 병합 뒤에도 같은 구간의
다음 control로 포커스를 이어 가며 control이 사라지면 선택 행으로 복귀한다.

frontend 202 tests, Rust 단위 100 tests와 local/simulated SSH 통합 및 canonical gate가
통과했다. browser의 Enter/Space 반복·가상화·merged control·선택 행 fallback·pointer scroll,
격리 native의 합성 UTF-8 손상 복구와 설치 앱의 keyboard control focus를 검증했다.
동일 source/tag의 CI·Release, fresh public asset 6개·rolling manifest·설치 binary/서명과
등록 정보 보존을 확인했다. main은 별도 가이드 변경과 출고 결과를 보존한 통합 revision이며
제품 소스는 release tag와 동일하다. 계약은 `docs/ARCHITECTURE.md`, 배포 경계는
`docs/releases/v0.9.25.md`, 검증 범위는 `docs/completed-milestones.md`가 소유한다.

`v0.9.24` Apple Silicon macOS beta를 배포하고 native updater 설치까지 검증했다. 당시
milestone은 종료했다. `Show all`은 클릭한 fold만 펼치며 반대쪽 접힘을 유지한다.
선택 context anchor를 펼침과 함께 보존해 선택 이동으로 행·개수·control 경계가 바뀌지
않는다. 부분 펼침·구간별 Collapse·page append·filter reset도 유지한다.

frontend 197 tests, Rust 단위 97 tests, local/simulated SSH 통합과 canonical gate를
통과했다. 독립 focused review, browser와 설치 앱에서 위/아래 독립 펼침 및 방향키 왕복을
검증했다. 같은 source/tag SHA의 main/tag CI·Release, fresh public asset 6개·rolling
manifest·설치 binary 일치와 서명을 확인했다. 계약은 `docs/ARCHITECTURE.md`, 배포 경계는
`docs/releases/v0.9.24.md`, 검증 범위는 `docs/completed-milestones.md`가 소유한다.

`v0.9.23` Apple Silicon macOS beta를 배포하고 native updater 설치까지 검증했다. 당시 milestone을 종료했다. macOS 동시 시작은 application data별 process lease와 동기 socket bind로
하나의 owner를 유지하며 후속 실행은 기존 창을 활성화한다. registry는 별도 OS 잠금과
고유 임시 파일의 atomic replace로 보호한다. 이전 버전과의 동시 실행은 지원하지 않는다.

v0.9.23의 `Show all`이 원래 reference 구간까지 확장하던 범위 회귀는 v0.9.24에서
수정했다. v0.9.23의 registry·단일 실행 보호와 native 검증은 유지한다. FD 부족 회귀는
별도 process에서 실제 accept 오류와 자원 복구 후 후속 알림 수신을 검사했다.

source/tag 동일 SHA의 main/tag CI·Release, fresh public asset 6개·rolling manifest,
설치 버전·공개 binary 일치·서명과 설치 앱의 펼침·중복 실행 동작을 검증했다.
`v0.9.22`의 history pagination은 유지한다. 계약과 검증 한계는 `docs/ARCHITECTURE.md`,
`docs/releases/v0.9.23.md`, `docs/completed-milestones.md`가 소유한다.

`v0.9.21` Apple Silicon macOS beta를 배포했다. command timeout 처리는 Unix 호출별
process group과 전체 I/O deadline을 사용한다. timeout·cancel·caller drop에서 소유한
descendant를 종료하고 기존 공유 SSH master는 보존한다. Fetch와 Push timeout을 구분하며
Push는 remote 결과 확인을 안내한다. canonical gate와 same-SHA main/tag CI·Release,
fresh public asset 6개의 checksum·Minisign·ZIP/tar/DMG 내부 app 서명과 rolling manifest를
검증했다. native updater 설치 후 버전·공개 binary 일치·서명, 정상 Fetch와 합성 지연
Fetch의 60초 timeout 뒤 Ready 복귀·descendant 종료·기존 SSH master 보존을 확인했다.
실제 network 전환 재현과 remote host process 종료 보장은 검증 범위 밖이다.
계약은 `docs/ARCHITECTURE.md`의 Process Timeout And SSH Reuse, 배포 경계는
`docs/releases/v0.9.21.md`가 소유한다.

`v0.9.20` Apple Silicon macOS beta는 graph 방향키 selection과 실제 focus를 동기화한다.
클릭→방향키→Enter/Space, 접힘·가상 window 왕복 180회 이동과 search/fold control/file panel
포커스 보존을 browser에서 검증했다. frontend 189 tests와 canonical gate, same-SHA
main/tag CI·Release가 통과했다. 6개 fresh public asset의 checksum·Minisign·ZIP/tar/DMG
내부 app 서명과 rolling manifest를 검증했다. native updater로 설치한 공개 binary에서
위·아래 이동과 Enter/Space의 선택·포커스 일치 및 이전 행의 focus ring 제거를 확인했다.
현재 계약은 `docs/ARCHITECTURE.md`, 배포 경계는 `docs/releases/v0.9.20.md`가 소유한다.

`v0.9.19` Apple Silicon macOS beta는 선택 이동에도 명시적 history 펼침을 보존한다.
경계 이동·복귀, 선택 아래 추가 펼침과 구간별 Collapse를 회귀 테스트와 rendered
keyboard/pointer smoke로 검증했다. same-SHA main/tag CI와 Release, fresh public asset의
checksum·Minisign·ZIP/tar/DMG app 서명과 rolling manifest 일치를 확인했다.
native updater 설치 후 실행 버전·공개 실행 파일 일치 및 graph 렌더링도 확인했다.
세부 동작은 `docs/ARCHITECTURE.md`, 배포 경계는 `docs/releases/v0.9.19.md`가 소유한다.

`P3: Safe Shaping`과 `P4: Distribution`까지 완료됐다. preview-first safe shaping을
포함한 local/SSH cockpit과 Apple Silicon macOS용 `v0.9.0` public beta가 게시됐다.
updater가 없는 `v0.9.0` 이후의 manual bootstrap과 그 다음 버전부터의 signed in-app
update path도 완료됐다. password-protected persistent updater key recovery와 GitHub
Actions secret/variable configuration, signed `v0.9.1` bootstrap, rolling beta
manifest와 `v0.9.2` prerelease를 게시했다. 설치된 `v0.9.1`은 공개 updater를
download/verify/install하고 사용자의 명시적 restart 뒤 `v0.9.2`로 실행됐다. 현재
`v0.9.3`은 restart-persistent window/splitter 배치와 단일-confirm mutation UX를
배포했다. `v0.9.4`는 모든 diff viewer의 layout/whitespace 선택을 앱 재시작과 update
restart 뒤에도 복원하고 메인/별도 창 사이에서 공유한다. `v0.9.5`는 side-by-side
Before/After의 상대 가로 위치를 동기화하고 unified와 side-by-side에서 교체 줄의
단어/문자 단위 변경 구간을 강조한다. `v0.9.6`은 main window focus가 3초간 이어질 때
1시간 cooldown의 background update check를 실행하고 manual check는 즉시 실행한다.
`v0.9.7`은 repository rail의 상단 탐색을 고정하고 source tree만 독립적으로 스크롤하며,
source repository를 연 뒤에도 그 스크롤 위치를 유지한다.
`v0.9.8`은 repository mutation 때문에 대기하는 refresh를 실패 경고가 아닌 activity로
표시하고, 주요 indefinite 작업에 공통 CLI형 spinner를 사용한다.
`v0.9.9`는 사용자가 선택한 update restart에 후속 process용 foreground intent를 기록한다.
다만 marker 기능이 없는 `v0.9.8 → v0.9.9` 첫 restart에는 적용되지 않는다.
`v0.9.10` Apple Silicon macOS beta는 incoming main window가 marker 없이 스스로
show/focus하도록 해 이 bootstrap gap을 제거한다. `v0.9.11` Apple Silicon macOS beta는
Working Copy와 Changes file tree에 compact context action menu, exact single-file split과
transport-aware editor/Finder handoff를 추가한다. `v0.9.12` Apple Silicon macOS beta는
선택 revision의 전체 tracked File Tree와 bounded source, file-level Blame/Timeline을
local/SSH 공통 contract로 배포했다. `v0.9.13` Apple Silicon macOS beta는 실제 timestamp
비례 연·월 ruler, commit marker, responsive cluster와 preview/navigation을 배포했다.
현재 active milestone은 없다. status bar는 현재 repository의 상태, jj version과 cache
age만 표시하고 임의 secondary repository shortcut은 제거했다. repository 전환은 상단
tab, 좌측 navigation과 `Command-K` quick switcher로 일원화했으며 `v0.9.17` Apple Silicon
macOS beta로 배포했다. Graph는 revision
tag를 local/SSH 공통 projection으로 읽어 bookmark와 구분되는 read-only label로 표시하며,
tag 검색과 reference-centered folding anchor를 지원한다. `v0.9.16` Apple Silicon macOS
beta는 이 기능과 기존 signed updater contract를 배포했다. `v0.9.15`의 repository/file
handoff와 path copy의 성공 feedback을 4초 transient notice로 제한한다. 같은 action을
반복하면 마지막 실행부터 만료 시간을 다시 계산하고, 오래된 timer가 최신
notice를 지우지 않게 해 완료된 문구의 영구 잔류를 제거한다.

완료된 기반:

- 제품명 `jjcat`과 tagline
- stable application identifier `com.1day1coding.jjcat`
- local/SSH multi-repository product contract
- driver, registry, cache, operation safety contract와 SSH trust boundary
- pinned core와 repository overlay를 합성하는 canonical `ai-first-harness-v1` 구조
- repository contract와 publication boundary local gate
- `docs/todo-*` 기반 자율 작업 bootstrap
- colocated Jujutsu/Git repository
- Tauri 2 + Rust 2024 + React/TypeScript/Vite desktop runtime
- stable local/SSH repository identity와 schema-versioned JSON registry
- schema v4의 local/SSH repository source, bounded discovery catalog과 v3→v4 migration
- source별 collapsible folder/repository tree, rescan과 double-click/`Enter` tab open
- 고정된 repository navigation과 독립 source tree scroll, repository open 뒤 scroll 위치 보존
- direct single-repository add와 source catalog removal의 filesystem-safe 분리
- `jj` capability, machine-readable status/log/file projection
- bounded timeout/cancellation과 redacted error를 갖춘 OpenSSH stdio driver
- repository rail, tabs, DAG, change inspector와 cached/stale/disconnected UI
- 20px dense graph/history row, readable system typography와 high-contrast visual hierarchy
- flat native-style tabs와 separators, selected-row hierarchy, draggable/resizable desktop shell
- 전체 commit message/trailer, author/committer, full commit/parent identity를 보여주는 overview
- 초기·추가 요청당 200개/1 MiB graph page과 분리된 4 MiB selected-change metadata/file detail 조회
- overview와 file-tree/diff를 위아래로 합친 하단 changes inspector, 별도 operations
  inspector와 change metadata search/filter
- pointer/keyboard로 높이를 조절하고 double-click으로 초기화하는 history/inspector splitter
- 통합 Add dialog의 native local picker, OpenSSH alias/dropdown 및 bounded remote folder browser
- VisualJJ 방식의 local/remote inline bookmark label과 distinct read-only tag label,
  source identity와 overflow
- filesystem을 건드리지 않는 registry/cache/tab 전용 repository remove
- local absolute path 및 `~/...` 입력의 canonical identity normalization
- cat outline과 change DAG를 결합한 header/application identity asset
- local, simulated SSH, local-only actual SSH 2-repository matrix와 native bundle smoke
- v1→v2 persistent tab recovery와 legacy diff cache만 무효화하는 v2→v3 migration
- keyboard/pointer quick switcher search, close/reopen과 persistent tab reorder
- stable pinned/local/SSH repository grouping과 compact freshness/error state
- working copy, workspace, conflict, operation과 last-fetched repository navigation
- working copy, local/remote bookmark, revision tag, conflict와 workspace 기준점을 중심으로 오래된
  선형 구간을 접고 구간별로 10개씩 또는 전체를 펼치는 reference-centered graph
- graph filter와 분리된 working copy file tree/diff 작업면과 실제 changed-file count
- 등록된 모든 current/other workspace의 path, working-copy change와
  changed-file/conflict/empty state를 검토하는 전용 workspace 관리 화면
- workspace path metadata가 유실된 legacy registration도 전체 refresh를 막지 않는
  core inventory와 best-effort path lookup 분리
- current/non-empty workspace와 unsafe path를 보호하고 exact empty working-copy change,
  registered directory와 registration을 함께 정리하는 local/SSH workspace removal
  preview/execute
- repository별 refresh dedup/cancel, active/inactive interval과 bounded failure backoff
- Refresh의 local/SSH working-copy snapshot과 tab 전환·재선택 시 비동기 갱신;
  외부 파일 편집 및 jj 작업 반영은 driver fixture와 browser bridge smoke로 검증
- `busy` refresh의 waiting 상태, 주요 indefinite 작업의 공통 activity spinner와 실제
  driver/recovery warning을 분리하는 semantic progress feedback
- structured argv를 사용하는 local/SSH VS Code 및 platform terminal handoff
- 40개 이상 history의 bounded row virtualization과 representative interaction fixture
- stable multi-lane change topology와 pointer/keyboard revision navigation
- selected revision/file만 읽는 512 KiB bounded local/SSH structured diff
- 선택 revision의 lazy full tracked File Tree, bounded source와 app-owned Blame/Timeline
- 실제 timestamp 비례 연·월 file timeline ruler, commit marker와 responsive cluster picker
- rename display path와 target canonical path를 분리하고 escaped exact fileset을 사용하는
  local/SSH diff selection
- 긴 줄에서도 같은 폭의 overflow pane과 항상 보이는 scrollbar를 유지하고 양쪽의 상대
  가로 위치를 동기화하는 unified/side-by-side renderer
- 인접한 교체 줄을 bounded 단어/문자 단위로 강조하고 유사도가 낮거나 과도하게 긴 줄은
  whole-line styling으로 fallback하는 intraline diff
- cache freshness와 분리된 conflict 및 last-fetched outgoing/behind 상태
- operation identity를 변경하지 않는 recent operation log, 상단의 명확한 Undo/Redo button과
  input-safe platform shortcut
- opaque single-use preview token, repository별 mutation serialization, execute 직전
  operation/candidate stale recheck와 실패 뒤 recovery-required 분류
- local/SSH `new`, `edit`, full-message `describe`와 explicit network `fetch`
- `rebase`, complete `squash`, exact file-level `split`, exact-target `abandon`
- 모든 active workspace working copy, root, immutable change와 local/remote bookmark
  target을 보존하는 enumerated empty-change pruning
- current/other workspace working copy를 구분하는 graph badge와 semantic node color
- exact current operation을 고정하고 별도 confirmation dialog 없이 `jj` operation history를
  여러 step 왕복하는 direct `undo`/`redo`, local bookmark move와 exact-target pointer-only remote push
- `jj undo`로 복원 가능한 local mutation preview의 `Enter`/`Y` 실행과 `Esc`/`N` 취소;
  directory를 삭제하는 workspace removal과 remote push는 typed input이나 실행 shortcut 없이
  명시적 pointer click만 사용
- graph mouse drag/drop과 `R`/방향키/`Enter` keyboard path가 공유하는 rebase preview
- local bookmark label drag/drop이 여는 exact-target bookmark move preview
- pointer drag 중 cycle-safe 예상 DAG와 source/new-parent label, drop 뒤 즉시 여는 단일
  exact rebase preview
- 아래쪽 branch를 위쪽 parent로 옮길 때도 제안 change를 stable topological order로
  재배치하고 source/descendants/new-parent에만 blue comparison을 적용하는 folded preview
- fresh projection/operation log 기반 action postcondition과 cache refresh
- selected change 가까이의 `Change` 메뉴와 graph row context menu로 제공하는
  edit/describe/history shaping/bookmark 작업
- Working Copy와 Changes file tree가 공유하는 pointer/keyboard context menu, exact
  single-file split 및 transport-aware editor/Finder handoff
- repository navigation과 repository row context menu에 노출된 protected empty-change
  pruning, rail이 접히는 narrow window의 compact fallback
- action 선택 단계를 제거하고 선택한 작업의 parameter와 exact-target preview에 집중하는
  mutation dialog
- available 상태에서만 우하단에 나타나는 `jjcat <version>` download action, 메뉴의
  manual check, bounded progress와 explicit restart
- Tauri Minisign archive, 두 macOS platform alias의 `latest-beta.json`, versioned asset 뒤
  rolling beta manifest를 교체하는 release pipeline
- known signature/tamper test와 updater-enabled 두 fixture 사이의
  download/verify/install/relaunch local smoke
- 공개 `v0.9.1` bootstrap에서 `v0.9.2`로 이어지는 available-only
  download/verify/install/explicit-restart live update
- startup check를 유지하면서 main window focus 3초 뒤 1시간 cooldown으로 실행되는
  background update check와 cooldown을 우회하는 manual check
- quit/relaunch와 updater restart 뒤 native window size/position/maximized state 및
  ratio-based history/inspector splitter 배치 복원
- `v0.9.9` outgoing updater restart의 one-shot foreground intent와 bootstrap 적용 경계
- marker 없는 이전 version에서 시작해도 incoming main window가 직접 show/focus하는
  `v0.9.10` activation target
- unified/side-by-side와 whitespace 선택을 메인 창의 모든 diff viewer 및 별도 diff
  창이 양방향 공유하고 quit/relaunch와 updater restart 뒤 복원
- 중간 inline rebase checkpoint와 모든 typed confirmation을 제거하고 recoverable
  `Enter`/`Y` 대 irreversible pointer-only execution으로 정리한 단일 preview 확인 정책

## GTK 의존성

Tauri 2.13과 GTK 0.19로 갱신해 Linux와 BSD의 `glib` 의존성에서
`RUSTSEC-2024-0429`를 해결했다. 파일 선택 플러그인 2.9에 맞춰 최소 Rust 버전을
1.94로 올렸다. 배포 대상은 기존과 같이 Apple Silicon macOS다.

## Linux 단일 인스턴스 의존성

Linux에서 `tauri-plugin-single-instance`가 요구하는 `zbus` 5는 유지보수가 종료된
`zbus_names`, `zvariant`, `zvariant_derive`에 의존한다. macOS는 자체 단일 인스턴스
구현을 사용한다. [플러그인의 zbus 6 전환](https://github.com/tauri-apps/plugins-workspace/pull/3759)이
정식 버전에 반영되면 플러그인을 갱신하고 `cargo audit`과 Linux에서 두 번째 실행 시
기존 창이 활성화되는지 확인한다.

## Publication Boundary

- 현재 content class는 `public`이며 tracked artifact는 remote visibility와 무관하게
  `public-ready` 기준으로 검사한다.
- GitHub remote는 public으로 구성했으며 source code는 Apache License 2.0으로 제공한다.
- 모든 push는 repository gate를 통과해야 하며, public push 전에는 live
  identity/visibility 확인과 권한 있는 machine-local private-inventory gate가 추가로
  필요하다.
- public contribution과 security report의 경계는 `CONTRIBUTING.md`, `SECURITY.md`,
  `docs/PUBLICATION.md`에 고정했다.

## Latest Release

`v0.9.19` Apple Silicon macOS beta를 ad-hoc-signed/not-notarized prerelease와 signed
updater로 게시했다. 명시적 history 펼침을 selection과 분리하고 구간별 collapse와
reference/tag/conflict anchor를 보존한다. frontend 189 tests, Rust unit/integration,
rendered keyboard/pointer smoke와 canonical gate가 통과했다. 같은 source의 main/tag CI와
Release, 6개 fresh public asset 및 updater 설치 검증을 완료했다.
유료 Apple Developer Program을 사용하는 Developer ID signing/notarization은 현재
계획된 작업이 아니며, 배포량 또는 지원 비용이 구독을 정당화할 때만 새 decision으로
재검토한다. Linux package 작업 전에는 accepted GTK advisory의 upstream resolution
또는 검증된 backport를 다시 판단한다.
