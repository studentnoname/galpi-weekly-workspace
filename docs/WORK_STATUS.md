# 인계·재개 상태

## 제작한 결과물

- 앱: `src/`의 React·TypeScript 구현. 주간 계획·오늘 작업·이력·보관함·충돌·재시도·반응형 화면.
- 보안: `firestore.rules`, 색상 슬롯과 원자적 이력, UID 소유권. 실제 Firebase 배포 완료.
- 검증: 단위 22개·Rules 25개·브라우저 6개, GitHub Actions 성공 기록. 상세 결과는 `output/test-results/`와 Actions.
- 제출 자료: `output/pdf/galpi-report.pdf`, `output/demo/galpi-demo.webm`, `output/submission/galpi-submission.zip`.
- 문서: README, 구조·8종 패턴, 개발·AI 기록, 검증표, 배포·LMS 안내.
- 외부 코드 검토: `docs/reviews/FR-01.md`~`FR-09.md` 준비. 실제 지정 Claude 검토는 미수행.

## 원격 위치

- 전체 구현 브랜치: https://github.com/studentnoname/galpi-weekly-workspace/tree/feature/complete-workspace
- 검토용 초안 PR: https://github.com/studentnoname/galpi-weekly-workspace/pull/3
- 지정 모델 검토 Issue: https://github.com/studentnoname/galpi-weekly-workspace/issues/1
- 배포·실제 장치 검증 Issue: https://github.com/studentnoname/galpi-weekly-workspace/issues/2
- Firebase: https://console.firebase.google.com/project/galpi-weekly-20261116/overview

`main`은 초기 기반 커밋이며 전체 앱은 구현 브랜치·초안 PR에 있다. 지정 외부 검토와 개발자 확인 전까지 병합·최종 완료 처리하지 않았다.

## 다음에 이어서 할 일

1. 사용자가 Firebase Authentication에서 시작하기를 눌렀는지 확인한다. 마지막 API 상태는 `404 CONFIGURATION_NOT_FOUND`였다.
2. 초기화가 끝나면 `node scripts/cloud-setup.mjs auth`로 이메일·비밀번호 공급자를 설정하고 실제 테스트 계정으로 로그인·읽기·쓰기·타인 거절을 검증한다. 비밀번호나 관리자 토큰을 Git·보고서에 기록하지 않는다.
3. `.env.production.local`에는 새 프로젝트의 웹 앱 설정을 이미 저장했다. Git에서 제외되어 있다. `npm run build`는 이 설정으로 실제 Firebase 대상 정적 파일을 생성한다. 로컬 `npm run dev`는 설정이 없는 development 모드에서 에뮬레이터에 연결한다.
4. 사용자에게 요청한 JCloud 로그인 주소·배포 방식을 확인하고 새 서비스에 `dist/`를 배포한다. JCloud 접속이나 VM 생성은 아직 수행하지 않았다.
5. 실제 장치와 외부 URL 검증을 마친 뒤 Issue #2와 문서를 갱신한다.
6. 지정 Claude 검토와 실제 개발자 재검증을 수행해 Issue #1 및 기능별 기록을 갱신한다.
7. 학번·팀 구성·교수 열람 권한·영상 업로드 주소를 확인하고 보고서·ZIP·제출 SHA를 다시 확정한다. LMS에는 아직 제출하지 않았다.

Firefox의 UI 자동화는 현재 Windows 브라우저 URL 정책 미지원으로 도구가 차단했다. 사용자 인증·보안 경고를 자동으로 우회하지 않았다. GitHub·Firebase 설정은 기존 로컬 로그인과 공식 API/CLI로 진행했다.

## 로컬 재시작

```text
npm run emulators
```

다른 터미널에서:

```text
npm run seed
npm run dev
```

에뮬레이터 전용: `student@example.com` / `Study1234!`. 실제 서비스 계정과 다르다. 에뮬레이터 테스트를 다시 실행하면 테스트 프로젝트의 기존 데이터가 초기화되므로 시연과 동시에 실행하지 않는다.
