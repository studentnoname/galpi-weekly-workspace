# JCloud 배포와 Firebase 연결

## 과제 기준과 현재 구성

명세 v1.4의 필수 조건은 JCloud에 프런트엔드를 배포하고 외부 주소에서 로그인·로그아웃·저장·재접속·기기 연동을 확인하는 것이다. 특정 웹서버, Docker, 개인 도메인, HTTPS, Cloudflare는 명세에 필수로 지정돼 있지 않다.

- 프런트엔드: React + TypeScript의 Vite 정적 빌드.
- 인증: Firebase Authentication 이메일·비밀번호. Google 로그인은 필수 기능만 유지하라는 사용자 요청으로 제거하고 공급자도 비활성화했다. 기존 사용자·데이터는 삭제하지 않았다.
- 저장: Cloud Firestore, 사용자 UID별 Security Rules.
- JCloud: 기존 Ubuntu 인스턴스의 Nginx가 빌드 파일을 제공한다. Nginx는 이 배포의 구현 수단이며 과제 지정 기술은 아니다.
- 외부 주소: http://s.jedutools.io:21145/ . 서버 내부 80에 연결된다.
- HTTPS 포트: 외부 31145 → 내부 443. 현재 활성 Nginx에는 TLS가 적용되지 않았다. 이 표는 포트 연결 규칙이며 인증서 적용 여부를 뜻하지 않는다.

HTTP에서는 페이지 전송이 암호화되지 않는다. 앱의 임의 HTTP 로그인 차단은 제거했지만, 이 사실을 HTTPS 설정 완료로 기록하지 않는다. 개인 도메인 구매나 임시 터널 설치는 하지 않았다.

## 실제 Firebase

프로젝트 `galpi-weekly-20261116`, 서울 `asia-northeast3` Firestore를 사용한다. 이메일·비밀번호 인증과 Security Rules는 배포돼 있다. 관리 콘솔: https://console.firebase.google.com/project/galpi-weekly-20261116/overview

실제 웹 앱 설정은 Git에서 제외된 `.env.production.local`에 보관한다. `.env.example`의 VITE 설정을 사용하며, 서비스 계정 키·OAuth 토큰·비밀번호는 빌드에 넣지 않는다. 설정이 없는 development 실행은 에뮬레이터에 연결한다.

```powershell
npm run build
```

실제 연결 검증: `npm run test:cloud`. 기존 Firebase CLI 인증을 사용하며 폐기용 계정 두 개와 해당 데이터만 만들고 정리한다. 검증 결과와 제한은 [실제 Firebase 검증](FIREBASE_VERIFICATION.md)에 기록한다.

## JCloud에 반영하는 파일

- `dist/`의 정적 빌드 파일만 묶어 전송한다.
- `deployment/nginx-jcloud.conf`: 현재 사용하는 정적 서버 설정.
- `deployment/install-jcloud.sh`: 릴리스 설치, Nginx 설정 검사와 전환.
- `/var/www/galpi/current`가 현재 릴리스를 가리킨다.
- 개인키·환경 파일·관리자 토큰·저장소 전체는 서버에 업로드하지 않는다.

SSH는 로컬 키를 사용한다. 키 내용은 로그·보고서·Git에 넣지 않으며, 현재 키와 서버 호스트키 검증을 유지한다. Docker 배포 대안 파일과 임시 터널 안내는 제거했다.

## 공식 학교 자료

- [현행 포트 안내](https://github.com/JBNU-JEduTools/JHelper/blob/main/content/JCloud/JCloudPortGuide.mdx)
- [인스턴스 생성 안내](https://github.com/JBNU-JEduTools/JHelper/blob/main/content/JCloud/JCloudUserGuide.mdx)
- [SSH 안내](https://github.com/JBNU-JEduTools/JHelper/blob/main/content/JCloud/JCloudSSHGuide.mdx)

## 실제 반영·검증

현재 릴리스는 `20261215T131404Z`다. 달력 접근성 수정 빌드만 새 릴리스로 반영했고 기존 Nginx 설정은 변경하지 않았다. 직전 릴리스는 롤백용으로 유지한다. 외부 index SHA-256 일치, 실제 이메일 로그인·저장·재접속·권한·충돌·오프라인 재시도·보관·달력 38단계가 연속 두 번 통과했고 별도 로그인 화면 검사 16개도 통과했다. 실제 장치 검증은 별도다.

## 과제 배포 확인표

- [x] JCloud 외부 주소에서 이메일·비밀번호 로그인·로그아웃.
- [x] 주간 계획·오늘 작업·이력·완료 상태 저장과 재로그인 후 유지.
- [ ] PC·실제 휴대폰·실제 태블릿에서 같은 계정 연동.
- [x] 다른 계정·비로그인의 데이터 접근 거절.
- [x] JCloud의 빈 입력·오프라인 실패·입력 보존·재시도·동시 수정 충돌 확인.
- [x] 채점용 이메일 계정 별도 생성·Firebase 인증 확인. 로그인 정보는 `output/private/grading-login.json`에만 보관하며 Git·ZIP에서 제외한다.
- [ ] 채점 계정을 LMS에서 제공하고 서비스와 계정을 채점 기간 동안 유지.

교수 확인 경로: [제출물 4종·채점 기준 대조](SUBMISSION.md), [공개 실행 근거](evidence/verification.json), [실제 시연 영상](demo/galpi-jcloud-demo.mp4). 현재 확인된 실행 결과는 `WORK_STATUS.md`와 `ACCEPTANCE.md`를 따른다. 화면 표시만으로 인수 완료라고 기록하지 않는다.
