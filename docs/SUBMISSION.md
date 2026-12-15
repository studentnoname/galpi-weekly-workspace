# LMS 제출 입력안

LMS에 아래 항목과 PDF를 입력한다. 이름·학번·팀 구성은 사용자 요청으로 미표기한다. 최종 제출 버튼은 사용자가 직접 확인해 실행한다.

| 항목 | 내용 |
| --- | --- |
| 과제 | 초급프로젝트 일반 분반 Term Project |
| 서비스 | 갈피 - 주간 계획과 일일 작업 관리 |
| 이름 | 미표기 (사용자 요청) |
| 학번 | 미표기 (사용자 요청) |
| 팀원 | 미표기 (사용자 요청) |
| GitHub | 공개 저장소: https://github.com/studentnoname/galpi-weekly-workspace . 최신 구현은 main, 구현·검토 이력은 PR #3 |
| 제출 SHA | 최종 main SHA는 `output/submission/manifest.json`의 sourceCommit. 아래 자동 생성 LMS 입력문에도 기록 |
| JCloud URL | http://s.jedutools.io:21145/ . 외부 이메일 로그인·저장·재접속 검증 통과 |
| 로그인 | 채점용 이메일 계정 생성·Firebase 인증 확인. PC의 `output/private/grading-login.json`에서 확인해 LMS에만 제공. 파일은 Git·ZIP 제외 |
| 영상 | 실제 JCloud 자막 시연: https://github.com/studentnoname/galpi-weekly-workspace/blob/main/docs/demo/galpi-jcloud-demo.mp4 . 로그인 없이 열람·다운로드 가능 |
| PDF | 최신 검증·기여·패턴 관계도를 반영한 `output/pdf/galpi-report.pdf`. 이름·학번·팀 구성만 미표기 |
| 제출 ZIP | `output/submission/galpi-submission.zip`. 내부 manifest에 최종 main SHA와 생성 당시 상태 기록 |
| 마감 | 날짜를 임의로 기재하지 않으며 LMS 공지 기준으로 확인 |

## 제출 전 필수 확인

- [x] 지정 Claude 사후 검토·지적 반영·실제 재검증 기록. 원래 기능별 순차 절차 미준수도 표시했다.
- [x] JCloud 외부 URL·Firebase 실제 이메일 로그인과 저장 검증.
- [x] 데스크톱 및 모바일·태블릿 크기의 자동화 화면 검사. 실제 장치 수동 검사는 별도 한계로 기록.
- [x] GitHub 공개 전환 후 비로그인 열람 HTTP 200 확인. 교수 초대 없이 소스 조회 가능.
- [x] main 병합 및 공개 영상 페이지·원본 MP4의 비로그인 HTTP 200·파일 일치 확인.
- [ ] 영상 링크와 PDF·최종 main SHA를 LMS에 입력.
- [ ] 최종 main SHA를 생성 LMS 입력문에서 확인. 이름·학번·팀 구성은 사용자 요청으로 미표기.
- [x] 보고서의 오래된 외부 로그인 문장·반복된 실기기 미완료 열·초안 표현 정리.
- [x] AI 사용·외부 자료·대화로 확인된 실제 본인 기여를 구분해 기록.
- [x] 채점용 이메일 계정과 비공개 로그인 정보 준비.
- [ ] 로그인 정보를 LMS로 전달하고 서비스와 계정을 채점 기간까지 유지.
- [ ] 2인 팀이면 같은 결과물을 각자 제출.

## 시연 구성 (약 2분)

| 시간 | 화면·행동 | 설명 |
| --- | --- | --- |
| 0:00-0:15 | 로그인 | 개인 UID별 데이터와 첫 화면 분기 |
| 0:15-0:35 | 주간 계획·해결 방법·색상 | 중복 없는 주간 6색, 변경 이력 없음 |
| 0:35-0:55 | 오늘 작업·최근 과거 기록 | 직접 작성, 연결 선택, 자동 복사 없음 |
| 0:55-1:25 | 완료·본문 수정·이력 | 체크 유지, 최신 본문과 이전 버전, 90자 펼치기 |
| 1:25-1:45 | 오류·보관함 | 빈 입력·읽기 전용·입력 보존 |
| 1:45-2:00 | 구조와 검증 | Command → Repository → Firestore, State·UID Rules의 역할 한 문장 설명 |

로컬 시연 영상에는 에뮬레이터에서 실행했다는 사실을 표시한다. JCloud 시연으로 오인하게 편집하지 않는다.
