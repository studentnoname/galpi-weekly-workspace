# 코드 설명을 위한 확인 노트

이 노트는 실제 코드 구조를 설명한다. 본인이 코드를 이해했다는 증거나 직접 작성했다는 기여 기록을 대신하지 않는다.

## Repository: 저장 방식과 기능 명령을 어떻게 분리했나?

`src/application/ports.ts`의 `WorkspaceRepository`가 등록·수정·완료·보관·구독·이력 조회 계약을 정의한다. `FirestoreWorkspaceRepository`는 실제 트랜잭션과 구독을 수행하고 `MemoryRepository`는 단위 테스트에서 같은 계약을 제공한다. Command는 Firebase SDK 대신 이 계약에 의존한다. 메모리 구현으로 보안까지 보장하는 것은 아니다.

## Command: 버튼을 누르면 어떤 흐름으로 저장하나?

UI가 `CommandExecutor.run(new EditTaskCommand(...))`을 호출하면 명령은 입력 검사와 상태 확인을 거쳐 Repository의 `editTask`에 위임한다. Firestore 구현은 최신 revision과 비교하고 변경 전 본문을 revisions에 추가하면서 현재 본문을 같은 트랜잭션으로 바꾼다. Command라는 이름만으로 실행 취소가 제공되지는 않는다.

## State: 완료된 작업을 수정하면 왜 체크가 유지되나?

`src/domain/task-state.ts`의 PendingState·CompletedState는 편집을 허용하고 ArchivedState는 수정·체크를 거절한다. 본문 수정은 text·revision·historyCount·updatedAt만 바꾸므로 기존 status·completedAt을 유지한다. 체크 동작은 별도 ToggleTaskCommand로 처리한다.

## owner 검사: 다른 사용자의 URL을 알면 읽을 수 있나?

`firestore.rules`는 users/{uid} 경계에서 로그인된 request.auth.uid와 경로 uid가 같아야 읽기·쓰기를 허용한다. 화면에서 버튼을 숨기는 것과 별도로 서버가 검사한다. 보관 불변성, 이력의 생성·기존 이력 변경 금지, 필드 형식·revision·서버 시각도 확인한다. 테스트는 비로그인·다른 UID·소유자의 요청을 대조한다.

## 왜 삭제 대신 보관했나?

작업의 변경 이력과 주간 계획 연결을 유지하기 위해 물리 삭제를 제공하지 않는다. 보관한 본문·이력은 계속 조회하지만 수정과 완료 전환은 UI와 Rules에서 모두 막는다.

## 동시 편집 충돌은 어떻게 처리하나?

편집 시작 revision과 트랜잭션으로 읽은 최신 revision을 비교한다. 다르면 ConflictError로 내 입력과 최신 값을 보여주고 최신 기록에서 다시 수정하도록 한다. 마지막 저장이 앞선 내용을 조용히 덮어쓰지 않도록 한 것이다.

## 배포 서버가 Firebase 비밀번호를 보관하나?

JCloud Nginx는 정적 HTML·JS·CSS를 제공한다. 브라우저가 Firebase Authentication과 Firestore HTTPS API에 직접 연결한다. HTTP 페이지 전송 자체는 암호화되지 않는 한계가 있으며, 채점용 계정 비밀번호는 Git·ZIP에 넣지 않고 LMS로만 전달한다.

## AI와 본인 기여는 어떻게 구분했나?

앱·Rules·테스트·보고서 생성 코드 작성과 자동 검증은 Codex가 수행했다. 본인은 명세·요구 제공, JCloud 인스턴스 생성, 설정 화면 확인, 로그인, 검토 요청, 필수 범위·공개 전환·제출 방향 판단을 수행한 것으로 기록했다. 하지 않은 구현이나 소급한 기능별 Issue·PR 과정을 기재하지 않는다.
