# 제출물 4종과 채점 기준 확인 경로

제출물은 **GitHub 저장소 · JCloud 배포 정보 · 보고서 PDF · 1~3분 시연 영상** 네 가지다. 별도 ZIP이나 비공개 입력문을 제출하거나 열어야 하는 구조로 안내하지 않는다. 이름·학번·팀 구성은 사용자 요청으로 미표기한다.

## 제출물과 접근 방법

| 제출물 | 주소·내용 | 교수 확인 방법 |
| --- | --- | --- |
| GitHub 저장소 | https://github.com/studentnoname/galpi-weekly-workspace | 공개 main에서 소스·README·테스트·Rules·Claude 검토·아래 근거 확인. 제출 SHA는 main 최신 커밋 및 PDF에 직접 표시 |
| JCloud 배포 정보 | http://s.jedutools.io:21145/ / 이메일·비밀번호 로그인 | 채점용 ID·비밀번호는 이 배포 정보와 함께 LMS에서만 전달. 공개 저장소·영상에는 비밀번호를 기재하지 않음 |
| 보고서 PDF | galpi-report.pdf | 서비스·화면·데이터·권한·패턴 8종·검증·실제 기여·AI 사용·확인 경로 수록 |
| 시연 영상 | [실제 JCloud 영상](demo/galpi-jcloud-demo.mp4) | 1분59.88초, 자동 UI 조작·한국어 자막·무음. [원본 MP4](https://raw.githubusercontent.com/studentnoname/galpi-weekly-workspace/main/docs/demo/galpi-jcloud-demo.mp4)도 비로그인 열람 가능 |

## 채점 기준별 확인 경로

| 기준 | 배점 | 네 가지 제출물 안의 확인 근거 |
| --- | --- | --- |
| 기능 | 30 | 아래 FR-01~09 대조, JCloud 실제 조작, 영상의 대표 흐름, [수용 검증표](ACCEPTANCE.md) |
| 설계 | 30 | [설계와 패턴 8종](ARCHITECTURE.md), src/application·domain·infrastructure, firestore.rules, PDF의 실제 관계도·코드·선택 이유·검사명 |
| 검증 | 15 | tests/unit·rules·e2e와 [공개 실행 결과](evidence/verification.json): 단위23·Rules25·E2E8, 실제 JCloud38단계·외부 화면16개, CI 실행 링크 |
| 과정·배포 | 15 | [개발 과정·실제 기여](DEVELOPMENT_LOG.md), [Claude 원래 검토와 반영](reviews/CLAUDE_REVIEW.md), [PR #3](https://github.com/studentnoname/galpi-weekly-workspace/pull/3), [배포 구성](DEPLOYMENT.md), JCloud URL. 원래 기능별 순차 검토는 미준수로 명시 |
| 문서·시연 | 10 | 설치·실행·설정·빌드·검사 README, 서비스·설계·검증·AI 및 기여를 담은 PDF, 공개 1~3분 실제 배포 영상 |

## 기능별 코드·검증 대조

| 기능 | 확인할 동작 | 저장소 근거 |
| --- | --- | --- |
| FR-01 | 이메일 로그인·첫 화면 분기·로그아웃·인증 실패 | src/infrastructure/firebase.ts, src/ui/App.tsx, E2E FR-01/02, [기능 검토](reviews/FR-01.md) |
| FR-02 | 달력·주간 계획·해결 방법·주간6색·보관·색 재사용 | src/domain/dates.ts, Firestore/Memory Repository, Rules weekly color registry, E2E FR-02/07, [기능 검토](reviews/FR-02.md) |
| FR-03 | 최근 과거 날짜·경과 일수·참고 패널·자동 복사 없음 | DailyWorkspaceFacade, unit의 most recent nonarchived past work, E2E reference panels, [기능 검토](reviews/FR-03.md) |
| FR-04 | 오늘 작업 직접 작성·연결 선택·빈 입력·자정 입력 보존 | AddTaskCommand, TaskComposer, E2E FR-04 및 midnight boundary, [기능 검토](reviews/FR-04.md) |
| FR-05 | 최신 본문·원자적 이력·전후 내용·90자 경계 | EditTaskCommand, Firestore editTask·revisions, Rules atomic immutable history, unit90/91·E2E 이력, [기능 검토](reviews/FR-05.md) |
| FR-06 | 직접 완료·해제·본문 수정 시 완료·시각 유지 | ToggleTaskCommand, TaskState, unit lifecycle·E2E 완료 유지, [기능 검토](reviews/FR-06.md) |
| FR-07 | 주간·일일 보관·연결과 이력 유지·수정 거절 | archivePlan·archiveTask, ArchivedState, Rules 보관 불변성, 실제 JCloud 거절 대조, [기능 검토](reviews/FR-07.md) |
| FR-08 | 새로고침·재로그인·동일 계정 두 세션 갱신 | Repository.watch·onSnapshot, E2E live synchronization, 실제 JCloud 두 context, [기능 검토](reviews/FR-08.md) |
| FR-09 | 빈 입력·저장 실패·초안 보존·재시도·충돌·내 입력 복사 | Failure UI, revision 충돌, E2E offline·retry·stale edit, 실제 JCloud 실패/복구, [기능 검토](reviews/FR-09.md) |

## 공개 근거의 성격과 한계

[verification.json](evidence/verification.json)은 실제 기록에서 공개 가능한 항목만 옮긴 근거다. 원래 실행 시각·검증 대상·각 단계 결과·시연 길이·접근 확인과 원본 기록 해시를 보존한다. 문서를 게시하면서 새 시험을 수행했다고 표시하지 않는다. 최신 문서 커밋의 빌드·핵심 검사는 [Actions](https://github.com/studentnoname/galpi-weekly-workspace/actions)를 따른다.

과제 조건을 전부 준수했다는 뜻은 아니다. 전체 구현 이후 Claude 사후 검토를 수행했으므로 명세의 기능별 순차 개발 조건은 소급 충족할 수 없다. 코드는 Codex 작성과 사용자 실제 수행을 구분하며 본인이 직접 구현한 것으로 주장하지 않는다. 실제 휴대폰·태블릿 수동 검사는 수행하지 않았고 viewport·두 세션 자동 검사와 구분한다. 실제 코드 이해도는 본인의 질의응답으로 확인받아야 한다.

채점 계정 정보 전달과 최종 LMS 제출은 사용자가 직접 진행한다. 계정·서비스·영상 접근은 채점 기간 동안 유지한다.
