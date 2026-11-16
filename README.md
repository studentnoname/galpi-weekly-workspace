# 갈피 — 주간 계획과 일일 작업

주간 할 일과 해결 방법을 정리하고, 최근 기록을 참고해 오늘 작업을 작성하는 개인용 웹서비스입니다. React + TypeScript, Firebase Authentication, Cloud Firestore를 사용합니다.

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

- 오늘 비보관 작업 유무에 따른 첫 화면과 이메일·비밀번호 로그인.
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

이미 에뮬레이터를 켰다면 `npm run test:rules:running`, `npm run seed`, `npm run test:e2e`를 **차례로** 실행하세요. Rules 테스트가 개발용 테스트 데이터를 초기화합니다. 테스트 결과·시연 화면은 `output/`, 상세 브라우저 보고서는 `playwright-report/`에 생성합니다.

GitHub Actions는 Node 24·Java 21로 빌드·단위·Rules·E2E를 수행하고 결과를 Artifact로 남깁니다. Firebase 관리자 키 없이 로컬 에뮬레이터에서 실행합니다.

## 구조와 제출 자료

- [준비 문서](PREPARATION.md): 기능명세 요약과 원래 진행 계획.
- [구조와 패턴 8종](docs/ARCHITECTURE.md): 실제 파일·협력 구조·대안·검증·한계.
- [개발·AI 사용 기록](docs/DEVELOPMENT_LOG.md): 실제 수행·수정·미완료 단계.
- [수용 검증표](docs/ACCEPTANCE.md), [배포 안내](docs/DEPLOYMENT.md), [제출 입력안](docs/SUBMISSION.md).
- `docs/reviews/`: 지정 Claude 기능별 검토 자료. 미수행 검토를 완료로 표기하지 않습니다.
- `npm run report`: PDF 보고서 생성. Python 3와 `pip install reportlab pillow`가 필요합니다.
- `npm run demo`: 에뮬레이터 앱의 1~3분 시연 영상 생성.
- `npm run package:submission`: 소스·문서·증거·빌드 결과를 제출용 ZIP으로 구성.

## 실제 리소스와 완료 범위

GitHub: https://github.com/studentnoname/galpi-weekly-workspace

Firebase: `galpi-weekly-20261116`, 웹 앱과 서울 Firestore 생성. 실서비스 진행 상태는 [배포 안내](docs/DEPLOYMENT.md)에 기록합니다.

로컬 구현과 자동화 검증을 수행했습니다. 지정 Claude 검토, JCloud 외부 배포·실제 장치 검증, 교수 열람 권한·LMS 정보는 별도 확인 전까지 최종 완료가 아닙니다. 본 소스와 문서는 Codex의 지원으로 제작했으며 본인의 실제 검토·기여를 제출 보고서에 추가해야 합니다.
