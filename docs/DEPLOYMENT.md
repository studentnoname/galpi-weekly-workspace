# 실제 서비스 연결과 JCloud 배포

## 새로 만든 리소스

- GitHub: https://github.com/studentnoname/galpi-weekly-workspace (비공개).
- Firebase 프로젝트: `galpi-weekly-20261116`, 표시 이름 `Galpi Weekly Workspace`.
- 웹 앱: `1:569345078210:web:c09a81b4df39e3d5df1c5b`.
- Firestore: `(default)`, 서울 `asia-northeast3`, Standard 무료 할당 데이터베이스.
- 실제 Firestore Security Rules와 인덱스 배포 완료. Rules 릴리스: `3822e18d-6173-4abb-9046-eab020dbe7fd`.
- Firebase 콘솔: https://console.firebase.google.com/project/galpi-weekly-20261116/overview
- 기존 Firebase 프로젝트와 GitHub 저장소는 변경하지 않았다.

## 현재 남은 외부 설정

1. Firebase Authentication의 초기 시작 설정. 초기 API 응답 `404 CONFIGURATION_NOT_FOUND`를 확인했다. 콘솔의 Authentication에서 시작하기를 누른 다음 이메일·비밀번호 인증을 활성화한다. 유료 Identity Platform 전환은 이 프로젝트의 요구사항이 아니다.
2. 제출용 테스트 사용자는 콘솔에서 만든다. 비밀번호를 GitHub·보고서·영상에 공개하지 않고 LMS로 제공한다.
3. JCloud의 정확한 주소·배포 방식·접속 정보는 사용자 확인이 필요하다. 서버 생성·외부 포트·도메인·HTTPS 설정이 완료되면 아래 파일로 배포한다.
4. 교수 GitHub 열람 권한, LMS 학번·팀원, 영상 업로드 주소, 과제 지정 Claude 검토는 별도로 확인한다.

## 로컬과 실제 Firebase 환경 분리

설정 파일이 없으면 앱은 로컬 에뮬레이터에만 연결한다. `.env.example`을 `.env.local`로 복사해 같은 동작을 명시할 수 있다.

실제 배포 설정은 `.env.production.local`에 넣는다. 이 파일은 Git에서 제외한다.

```dotenv
VITE_USE_EMULATORS=false
VITE_FIREBASE_API_KEY=Firebase_웹_앱_설정에서_확인
VITE_FIREBASE_AUTH_DOMAIN=galpi-weekly-20261116.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=galpi-weekly-20261116
VITE_FIREBASE_APP_ID=1:569345078210:web:c09a81b4df39e3d5df1c5b
```

웹 앱 설정은 브라우저에 포함되는 설정이며 서버 관리자 권한을 주지 않는다. 데이터 접근은 배포된 Security Rules로 제한한다. 서비스 계정 키나 관리자 OAuth 토큰을 VITE 환경 변수에 넣지 않는다.

```powershell
npx firebase login
npx firebase deploy --only firestore:rules,firestore:indexes --project galpi-weekly-20261116
npm run build
```

JCloud 외부 주소에서 새 테스트 계정으로 로그인·쓰기·재접속·다른 계정 거절을 다시 확인해야 배포 검증 완료로 기록한다.

## JCloud 정적 배포

1. `npm ci`, `npm run build`로 생성한 `dist/`만 서버의 웹 루트에 업로드한다.
2. `deployment/nginx.conf`를 서비스 설정에 맞춰 적용한다. index.html은 재검증, 해시 파일은 장기 캐시한다.
3. 실제 도메인 또는 IP에 연결한 뒤 HTTPS와 방화벽을 JCloud 환경에 맞춰 설정한다.
4. Firebase Authentication에서 필요 시 실제 앱 도메인을 허용 도메인에 등록한다.
5. 이 앱은 상태 기반 화면 전환을 쓰므로 기본 경로 `/`에서 실행한다.

## JCloud Docker 배포

프로젝트 루트에서 `deployment/Dockerfile`을 사용한다. Firebase 웹 앱 설정은 빌드 인자로 전달한다. Dockerfile은 Node 빌드 후 Nginx 정적 서버만 남긴다.

```text
docker build -f deployment/Dockerfile -t galpi . \
  --build-arg VITE_FIREBASE_API_KEY=<web-api-key> \
  --build-arg VITE_FIREBASE_AUTH_DOMAIN=galpi-weekly-20261116.firebaseapp.com \
  --build-arg VITE_FIREBASE_PROJECT_ID=galpi-weekly-20261116 \
  --build-arg VITE_FIREBASE_APP_ID=1:569345078210:web:c09a81b4df39e3d5df1c5b
docker run -d --name galpi -p 8088:80 galpi
```

위 명령의 줄 연결은 POSIX 셸 표기다. PowerShell에서는 한 줄로 실행하거나 PowerShell 줄 연결 문법을 사용한다. 포트 번호는 학교 JCloud 안내에 맞춘다. Docker 명령은 아직 JCloud에서 실행하지 않았다.

## 배포 완료 확인표

- [ ] HTTPS 외부 URL에서 앱 표시.
- [ ] 이메일·비밀번호 로그인, 로그아웃, 새로고침, 재로그인.
- [ ] 주간 계획·오늘 작업·이력·완료 상태 저장.
- [ ] PC·실제 휴대폰·실제 태블릿에서 같은 계정 데이터 확인.
- [ ] 계정 B·비로그인으로 A 데이터 직접 요청 시 거절.
- [ ] 네트워크 실패·동시 수정·색 중복 처리.
- [ ] 테스트 계정과 서비스 접속을 채점 기간 동안 유지.

참고: [Firebase 트랜잭션](https://firebase.google.com/docs/firestore/manage-data/transactions), [Rules 배포](https://firebase.google.com/docs/rules/manage-deploy), [인증 설정 API](https://docs.cloud.google.com/identity-platform/docs/reference/rest/v2/projects/updateConfig).
