# 갈피 — 주간 계획과 일일 작업

주간 할 일과 해결 방법을 정리하고, 최근 기록을 참고해 오늘 작업을 작성하는 개인용 웹서비스입니다. React + TypeScript, Firebase Authentication, Cloud Firestore를 사용합니다.

배포된 웹: http://s.jedutools.io:21145/ (이메일·비밀번호 로그인).

## 빠른 로컬 실행

필요 환경: Node.js 24, npm, Java 21 이상. Windows에서 이번 작업에 설치한 Java는 `%LOCALAPPDATA%/CodexTools/jdk21`이며 실행 래퍼가 자동으로 찾습니다. 다른 환경에서는 Java를 설치하고 JAVA_HOME 또는 PATH를 설정하세요.

```powershell
npm ci
npm run emulators
```

다른 터미널에서 테스트 데이터를 만든 뒤 앱을 실행합니다.

```powershell
npm run seed
npm run dev
```

앱: http://127.0.0.1:5173 / 에뮬레이터: http://127.0.0.1:4000

에뮬레이터 전용 로그인: `student@example.com` / `Study1234!`. 빈 두 번째 계정은 `other@example.com` / 같은 비밀번호입니다. 실제 Firebase에는 이 계정을 만들지 않습니다. seed는 기존 샘플을 덮어쓰지 않습니다.

로컬에서는 기본적으로 에뮬레이터를 사용합니다. `.env.example`과 [배포 안내](docs/DEPLOYMENT.md)를 참고해 실제 Firebase 설정을 `.env.production.local`에 넣으세요. 비밀번호·서버 관리자 키를 Git에 넣지 마세요.

## 제공 기능

- 오늘 비보관 작업 유무에 따른 첫 화면, 이메일·비밀번호 로그인.
- 월~일 주 선택, 주간 제목·해결 방법, 중복 없는 6색과 보관.
- 미연결/계획 연결 오늘 작업, 직접 완료 체크, 완료 상태를 유지하는 본문 수정.
- 수정 전·후 이력, 공백 포함 90자 초과 본문 접기, 최근 과거 기록 읽기.
- 열린 기기 간 Firestore 구독, revision 충돌 안내와 내 입력 보존.
- 보관함 읽기 전용, 오류·재시도, PC·휴대폰·태블릿 반응형, 접근 가능한 아이콘 조작.

## 검증

```powershell
npm run build
npm test
npm run test:rules
npx playwright install chromium
npm run test:integration
```

이미 에뮬레이터를 켰다면 `npm run test:rules:running`, `npm run seed`, `npm run test:e2e`를 **차례로** 실행하세요. Rules 테스트가 개발용 테스트 데이터를 초기화합니다. 현재 테스트 결과·검증 화면은 `output/`에 생성합니다. 동영상·trace·추가 스크린샷은 실패할 때만 `test-results/`에 남깁니다.

GitHub Actions는 Node 24·Java 21로 빌드·단위·Rules·E2E를 수행하고 결과를 Artifact로 남깁니다. Firebase 관리자 키 없이 로컬 에뮬레이터에서 실행합니다.

실제 Firebase 검증은 `npm run test:cloud`로 별도 실행합니다. 기존 Firebase CLI 로그인과 production 설정이 필요하며, 실제 임시 계정 2개를 만든 뒤 해당 계정·데이터를 삭제합니다. [검증 결과와 범위](docs/FIREBASE_VERIFICATION.md)를 참고하세요.

## 구조와 제출 자료

- [구조와 패턴 8종](docs/ARCHITECTURE.md): 실제 파일·협력 구조·대안·검증·한계.
- [개발·AI 사용 기록](docs/DEVELOPMENT_LOG.md): 실제 수행·수정·미완료 단계.
- [수용 검증표](docs/ACCEPTANCE.md), [배포 안내](docs/DEPLOYMENT.md), [제출 입력안](docs/SUBMISSION.md).
- [Claude 검토 결과](docs/reviews/CLAUDE_REVIEW.md): Opus 5.5 실제 검토·지적 반영·재검증. 원래 기능별 순차 검토와 이번 사후 검토를 구분합니다.
- `npm run report`: PDF 보고서 생성. Python 3와 `pip install reportlab pillow`가 필요합니다.
- 제출용 1~3분 영상은 JCloud 실제 앱을 녹화하고 열람 가능한 링크로 제공합니다.
- `npm run package:submission`: 소스·문서·증거·빌드 결과를 제출용 ZIP으로 구성.

## 실제 리소스와 완료 범위

GitHub: https://github.com/studentnoname/galpi-weekly-workspace

공개 저장소이며 최신 구현은 `feature/complete-workspace` 브랜치와 PR #3에 있습니다. 기본 `main`은 초기 기반이므로 제출·재현 시 구현 브랜치와 커밋 SHA를 지정하세요.

Firebase: `galpi-weekly-20261116`, 웹 앱과 서울 Firestore 생성. 실서비스 진행 상태는 [배포 안내](docs/DEPLOYMENT.md)에 기록합니다.

과제 필수 기능과 이메일·비밀번호 로그인만 제공합니다. Google 로그인, HTTP 로그인 차단, 로그인 홍보 문구, 사용하지 않는 Docker 배포 파일은 제거했습니다. 실제 Claude Opus 5.5 검토·수정과 JCloud 외부 로그인·저장·권한·충돌·오프라인 재시도·보관·달력 38단계 검증을 수행했습니다. 320px 달력은 스크롤바가 있는 짧은 화면에서도 44px 누름 영역을 확보합니다. 채점용 계정은 준비했으며 로그인 정보는 비공개 로컬 파일에서 LMS로만 전달합니다. 실제 장치 검사·시연 영상·제출자 정보·최종 LMS 제출은 남아 있습니다. HTTPS는 명세에 필수로 지정돼 있지 않으며, 현재 HTTP 주소는 페이지 전송이 암호화되지 않는 한계가 있습니다. 본 소스와 문서는 Codex의 지원으로 제작했으며 본인의 실제 검토·기여를 제출 보고서에 추가해야 합니다.
