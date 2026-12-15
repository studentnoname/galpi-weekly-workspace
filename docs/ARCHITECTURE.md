# 구조·데이터·패턴 설계

## 실제 호출 경로

```mermaid
flowchart TD
  UI[React 화면 / App.tsx] --> Commands[CommandExecutor + 기능별 Command]
  Commands --> State[TaskState: 미완료 / 완료 / 보관]
  Commands --> Port[WorkspaceRepository 인터페이스]
  Port --> Log[LoggingRepository Decorator]
  Log --> FS[FirestoreWorkspaceRepository]
  FS --> Transaction[Firestore 트랜잭션 + Security Rules]
  Transaction --> Store[(UID별 주간 항목 / 작업 / 이력 / 색상 슬롯)]
  Store --> Snapshot[onSnapshot Observer]
  Snapshot --> Facade[DailyWorkspaceFacade]
  Facade --> Weekly[WeeklyRange Strategy]
  Facade --> Past[PastWorkRange Strategy]
  Facade --> UI
  Login[로그인 화면] --> AuthPort[AuthPort]
  AuthPort --> Adapter[FirebaseAuthAdapter]
  Adapter --> Auth[Firebase Authentication]
  Memory[MemoryRepository: 단위 테스트] -. 대체 구현 .-> Port
```

## 계층과 책임

| 계층 | 파일 | 책임 |
| --- | --- | --- |
| Domain | `src/domain/model.ts`, `dates.ts`, `task-state.ts` | 모델, 입력, 한국 날짜, 90자 기준, 상태별 허용 조작 |
| Application | `src/application/ports.ts`, `commands.ts`, `workspace-facade.ts` | 인증·저장 포트, 기능 명령, 화면 데이터 구성 |
| Infrastructure | `src/infrastructure/` | Firebase 인증 변환, Firestore 트랜잭션·구독, 진단 래퍼, 테스트 저장소 |
| Presentation | `src/ui/App.tsx`, `components.tsx`, `styles.css` | 입력·표시·충돌 안내, 반응형·아이콘·접근성 |

Facade는 저장소 구독으로 받은 한 사용자 스냅샷을 오늘·주간·최근 기록·보관함 모델로 구성한다. 기능마다 독립 쿼리를 다시 보내는 대신 개인용 초기 규모에서 전체 주간 항목·작업을 구독한다. 이력 본문은 작업 팝업을 열 때만 조회한다. 데이터가 커지면 날짜 범위 구독·보관함 페이지 처리가 필요하다.

## 데이터 구조와 버전

```text
users/{uid}
  weeklyItems/{itemId}
    weekStart, title, solution, colorKey, revision,
    archivedAt, createdAt, updatedAt
  weeks/{weekStart}/colors/{colorKey}
    itemId
  tasks/{taskId}
    date, weeklyItemId, weeklyTitleSnapshot, text, status,
    revision, historyCount, completedAt, archivedAt, createdAt, updatedAt
    revisions/{previousRevision}
      text, previousRevision, replacedAt
```

- 날짜 키는 한국 시간 `YYYY-MM-DD`, 한 주는 월~일이다. 시각은 Firestore 서버 Timestamp로 저장하고 표시할 때 한국 시간으로 변환한다.
- `revision`은 본문·체크·보관 등 동시 편집에 영향을 주는 변경마다 증가한다. 화면에서 편집을 시작할 때의 값을 트랜잭션에서 비교한다.
- `historyCount`는 본문 변경 횟수만 센다. 완료 체크나 보관은 이력 횟수를 늘리지 않는다.
- 본문 수정은 이전 revision 번호를 문서 ID로 쓰는 이력 추가와 현재 작업 갱신을 한 트랜잭션에서 처리한다.
- 이력은 변경 전 본문을 보존한다. 시간순으로 다음 이력의 이전 본문 또는 현재 작업 본문을 이용해 변경 후 본문을 복원한다. 완료 체크로 revision 번호가 건너뛰어도 본문 연결은 유지된다.
- 주간 계획의 revision은 충돌 방지용 추가 필드다. 주간 변경 이력을 생성하는 것은 아니다.
- 색상 슬롯은 같은 주·같은 색마다 하나의 문서만 허용한다. 계획 생성·색 변경·보관 시 계획과 슬롯을 함께 바꿔 기기 간 동시 추가에서도 고유성을 유지한다.
- 작업은 변경 이력과 주간 연결의 추적 가능성을 보존하기 위해 물리 삭제 대신 보관한다. 보관한 항목은 읽기 전용이며 이력도 계속 조회할 수 있다.
- 계획은 물리 삭제하지 않으므로 보관 후에도 기존 작업의 연결 ID와 색을 조회할 수 있다. 제목 스냅샷은 생성 당시 제목을 보존한다.

## 권한·무결성

| 요청 | 비로그인 | 소유자 | 다른 계정 |
| --- | --- | --- | --- |
| 주간·작업·이력 읽기 | 거절 | 허용 | 거절 |
| 유효한 주간·작업 생성 | 거절 | 허용 | 거절 |
| 작업 본문만 수정 | 거절 | 짝 이력이 있어야 허용 | 거절 |
| 보관 항목 수정 | 거절 | 거절 | 거절 |
| 기존 이력 변경·삭제 | 거절 | 거절 | 거절 |
| 작업·주간 물리 삭제 | 거절 | 거절 | 거절 |

`firestore.rules`는 필드 집합·형식·허용 상태·서버 시각·revision 증가·이력 짝·색상 슬롯을 검증한다. 화면에서 버튼을 숨기는 것과 별도로 Rules 테스트에서 직접 요청을 보내 거절 결과를 확인한다.

## 디자인 패턴 8종

새 프로젝트이므로 아래 ‘적용 전후’는 패턴을 사용하지 않는 대안 구조와 현재 구현의 비교다. 기존 앱을 리팩터링한 개발 이력을 뜻하지 않는다.

### DP-01 Repository

- 위치: `application/ports.ts::WorkspaceRepository`, `infrastructure/firestore-repository.ts::FirestoreWorkspaceRepository`, `memory-repository.ts::MemoryRepository`.
- 문제: 화면이 Firebase 쿼리를 직접 호출하면 저장 방식 교체와 기능 테스트가 어렵다.
- 협력: `Command → WorkspaceRepository ← FirestoreWorkspaceRepository / MemoryRepository`.
- 선택·대안: 유틸 함수 직접 호출보다 명시적 계약으로 모든 CRUD·구독·이력을 교체한다. 단순 앱에서는 파일 수가 늘어나는 비용이 있다.
- 적용 전후: 화면의 Firebase 의존을 저장 포트 의존으로 변경했다.
- 핵심 코드: `constructor(private repo: WorkspaceRepository, ...)`, `return this.repo.editTask(...)`.
- 검증: 같은 명령을 메모리 구현으로 단위 테스트하고 Firestore 구현을 Rules 테스트로 실제 호출한다.
- 실제 검사명: `tests/unit/domain.test.ts`의 `executes create, toggle and edit through Command with Repository and State`.
- 한계: 메모리 구현은 보안 규칙 대체물이 아니다. 서버 시각과 동시 요청의 보안 검증은 별도로 확인한다.

### DP-02 Adapter

- 위치: `application/ports.ts::AuthPort`, `infrastructure/firebase.ts::FirebaseAuthAdapter`.
- 문제: Firebase User·오류 코드가 로그인 UI로 퍼진다.
- 협력: `Login → AuthPort ← FirebaseAuthAdapter → Firebase Authentication`.
- 선택·대안: UI에서 SDK를 직접 호출하는 대안과 달리 UID·이메일과 앱 오류만 노출한다.
- 적용 전후: 화면은 SDK 인증 객체 대신 Account와 일관된 오류 문구를 사용한다.
- 핵심 코드: `onAuthStateChanged(..., user => next(user ? { uid, email } : null))`.
- 검증: 브라우저에서 인증 실패, 로그인, 로그아웃, 새로고침 후 보호 화면 차단 확인.
- 실제 검사명: `tests/e2e/workspace.spec.ts`의 `FR-01/02: login errors, empty first page, weekly plan and calendar`.
- 장점·한계: 인증 경계가 명확해진다. 가입·비밀번호 재설정은 초기 명세 범위 밖이다.

### DP-03 Observer

- 위치: `FirestoreWorkspaceRepository.watch`, `WorkspaceApp`의 구독 effect, `FirebaseAuthAdapter.subscribe`.
- 문제: 다른 기기의 저장 내용을 열린 화면에 반영해야 한다.
- 협력: `Firestore onSnapshot → Repository 콜백 → React state → Facade → UI`.
- 선택·대안: 주기적 새로고침 대신 서버 변경을 구독하고 unsubscribe를 effect 정리에 연결한다.
- 적용 전후: 수동 재조회에서 열린 두 세션 자동 갱신으로 바뀐다.
- 핵심 코드: `return () => { stopPlans(); stopTasks(); }`.
- 검증: E2E의 두 독립 브라우저 컨텍스트에서 저장·충돌·재편집 후 상대 화면 갱신, 단위 테스트의 구독 해제 후 콜백 중단.
- 실제 검사명: `tests/unit/domain.test.ts`의 `unsubscribes observers and stops receiving updates`.
- 한계: 현재 개인 사용자 전체 목록 구독으로 대규모 기록의 읽기 비용·메모리가 증가한다.

### DP-04 Command

- 위치: `application/commands.ts::CommandExecutor`, `AddTaskCommand`, `EditTaskCommand`, `ToggleTaskCommand`, `ArchiveTaskCommand`, 계획 명령.
- 문제: 화면마다 등록·수정·완료 규칙이 중복된다.
- 협력: `Form / Button → Executor.run(Command) → validation / State → Repository`.
- 선택·대안: 버튼 이벤트 안의 익명 업무 로직 대신 실행 객체를 둔다. 일반 함수보다 객체 수가 늘어난다.
- 적용 전후: 이벤트 핸들러가 입력 상태와 결과 표시를 담당하고 업무 요청은 명령으로 실행한다.
- 핵심 코드: `executor.run(new EditTaskCommand(repository, editing, text))`.
- 검증: 실제 명령 실행으로 작업 생성·완료·본문 수정·보관 거절을 테스트한다.
- 실제 검사명: `tests/unit/domain.test.ts`의 `executes create, toggle and edit through Command with Repository and State`.
- 한계: 실행 취소·재실행 큐는 구현하지 않았으며 패턴 적용으로 그런 기능이 생겼다고 주장하지 않는다.

### DP-05 Decorator

- 위치: `infrastructure/logging-repository.ts::LoggingRepository`.
- 문제: 저장 성공·실패 진단을 기능 코드와 실제 저장소에서 분리해야 한다.
- 협력: `Command → LoggingRepository(WorkspaceRepository) → 실제 Repository`.
- 선택·대안: 각 메서드에 흩어진 로그 대신 동일 인터페이스를 구현하는 래퍼를 사용한다.
- 적용 전후: 저장소 구현을 바꾸지 않고 작업명·결과·시간 진단을 추가한다.
- 핵심 코드: `this.run('task.edit', () => this.inner.editTask(task, text))`.
- 검증: 단위 테스트에서 반환 결과·충돌 오류가 유지되고 로그에 작업 본문·기밀 텍스트가 없음을 확인한다.
- 실제 검사명: `tests/unit/domain.test.ts`의 `Decorator forwards success and errors without logging private content`.
- 한계: 현재 진단은 개발 콘솔에만 기록한다. 원격 관측 시스템을 구성한 것은 아니다.

### DP-06 State

- 위치: `domain/task-state.ts::PendingState`, `CompletedState`, `ArchivedState`, `stateOf`.
- 문제: 미완료·완료·보관 상태마다 편집·체크 허용 여부가 다르다.
- 협력: `Command / Repository → stateOf(Task) → 상태 객체.assertEditable / toggle`.
- 선택·대안: 여러 이벤트마다 조건문을 복제하는 대신 상태 객체에 허용 조작을 위임한다.
- 적용 전후: 완료 상태는 반대 상태를 반환하고 보관 상태는 동일한 오류로 모든 변경을 거절한다.
- 핵심 코드: `stateOf(latest).assertEditable(); const status = stateOf(current).toggle()`.
- 검증: 완료된 본문 수정 시 완료 시각 보존, 직접 해제, 보관 상태 수정·체크 거절.
- 실제 검사명: `tests/unit/domain.test.ts`의 `rejects all changes to archived tasks and preserves history`.
- 한계: UI 상태(팝업·로딩) 전체를 State 패턴으로 모델링하지 않았다. Rules에서도 별도 거절이 필요하다.

### DP-07 Strategy

- 위치: `domain/dates.ts::DateRangeStrategy`, `WeeklyRange`, `PastWorkRange`, Facade 생성자 주입.
- 문제: 이번 주와 최근 과거 기록은 서로 다른 날짜 범위를 사용한다.
- 협력: `Facade → DateRangeStrategy.range → WeeklyRange / PastWorkRange`.
- 선택·대안: 기능마다 날짜 계산을 넣는 대안과 달리 동일 계약의 정책을 교체·시험한다.
- 적용 전후: 날짜 범위 계산을 화면·데이터 필터에서 분리했다.
- 핵심 코드: `this.weekly.range(today)`, `this.past.range(today)`.
- 검증: 한국 자정·월요일·일요일·연말·윤년·달력 날짜 차이를 단위 테스트한다.
- 실제 검사명: `tests/unit/domain.test.ts`의 `uses replaceable weekly and past range strategies`.
- 한계: 명세가 요구한 한국 시간·월~일에 맞춘 정책이며 사용자별 시간대 선택은 제공하지 않는다.

### DP-08 Facade

- 위치: `application/workspace-facade.ts::DailyWorkspaceFacade.compose`, `WorkspaceApp`.
- 문제: 첫 화면 분기, 이번 주 계획, 오늘 작업, 최근 과거 기록, 보관 목록 계산이 화면에 섞인다.
- 협력: `Repository 구독 데이터 → Facade → Weekly / Past 정책 + 필터 → 화면 모델`.
- 선택·대안: 화면에서 각각 필터하는 방식 대신 하나의 조합 경계를 둔다.
- 적용 전후: 화면은 currentPlans·todayTasks·previous·archives·initialPage를 사용한다.
- 핵심 코드: `initialPage: todayTasks.length ? 'today' : 'weekly'`.
- 검증: 오늘 완료 작업 한 건도 오늘 화면으로 진입, 보관 기록 제외, 주 경계를 넘는 최근 기록 조회, 자동 복사 없음.
- 실제 검사명: `tests/unit/domain.test.ts`의 `finds most recent nonarchived past work across weeks without copying`.
- 한계: Facade는 React 상태를 직접 관리하거나 원격 요청을 재실행하지 않는다. 개인용 구독 스냅샷을 조합하는 책임만 갖는다.

참고: [Firebase 트랜잭션·원자적 쓰기](https://firebase.google.com/docs/firestore/manage-data/transactions), [Firebase Rules](https://firebase.google.com/docs/rules/manage-deploy), [Vite](https://vite.dev/guide/).
