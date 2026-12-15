# 실제 Firebase 인증·저장 검증

2026.12.15 한국 시간 기준. 대상은 기존 프로젝트 `galpi-weekly-20261116`이다.

Authentication 초기화가 완료된 것을 확인하고 이메일·비밀번호 공급자를 활성화했다. 상태 조회에서 `enabled: true`, `passwordRequired: true`를 확인했다. 로컬 production 빌드를 별도 Chromium으로 열어 실제 Firebase Authentication과 Firestore에 연결했다.

## 실행 결과

| 검사 | 결과 |
| --- | --- |
| 잘못된 비밀번호 로그인 | 오류 표시, 보호 화면 접근 불가 |
| 실제 임시 계정 로그인 | 성공 |
| 주간 계획·연결된 일일 작업 저장 | 성공, 독립 REST 요청으로 서버 데이터 확인 |
| 작업 완료·본문 수정·수정 전 이력 | 저장 성공, 본문 수정 후 완료 상태 유지 |
| 새로고침·로그아웃·보호 화면 | 저장 유지, 로그아웃 후 재접속 시 로그인 필요 |
| 새 브라우저 세션 재로그인 | 기존 기록 및 완료 상태 유지 |
| 두 번째 계정 UI | 첫 계정 계획·작업 표시되지 않음 |
| 타인·비로그인의 직접 문서 읽기 | 계획·작업·이력·색상 슬롯 모두 HTTP 403 |
| 타인·비로그인의 목록 조회 | 계획·작업·이력 모두 HTTP 403 |
| 타인·비로그인의 유효한 작업 상태 갱신 | HTTP 403, 원본 필드 유지 |
| 동일 상태 갱신의 본인 요청 | 성공. 잘못된 요청 형식으로 거절된 것이 아님을 확인 |
| 테스트 정리 | 임시 계정 2개 삭제 성공, 생성 문서 삭제 후 404 확인 |

최종 실행은 종료 코드 0, 준비·검증·정리를 합쳐 22단계 모두 통과했다. 기계 판독 결과는 `output/test-results/cloud.json`에 저장했다. `npm test`는 단위 22개 통과, `npm run test:cloud`의 TypeScript·production 빌드도 통과했다. 에뮬레이터 Rules·E2E 전체 검사는 이번에 다시 실행하지 않았다.

초기 검증 스크립트 실행 2회는 실패했다. 첫 실행은 아이콘의 접근 가능한 이름을 본문 텍스트로 찾았고, 두 번째는 서버 응답 후 바뀌는 체크박스에 즉시 상태를 요구했다. 선택자와 비동기 대기를 수정한 뒤 전체 검증이 통과했다. 각 실패 실행에서도 임시 계정·데이터 정리는 성공했다. 앱 소스와 Security Rules는 변경하지 않았다.

## 재실행

기존 Firebase CLI 로그인, 해당 프로젝트의 관리자 권한, `.env.production.local`, Playwright Chromium이 필요하다.

```powershell
npm run test:cloud
```

이 명령은 실제 프로젝트에 폐기용 계정 2개와 예시 데이터를 만들고 검증 후 해당 데이터만 정리한다. 관리자 OAuth 토큰과 임시 비밀번호는 메모리에서만 사용한다. trace·영상·스크린샷·브라우저 저장 상태·원본 오류를 저장하지 않고 검사 이름과 판정만 기록한다. 검증 대상 프로젝트는 스크립트에서 제한한다. 기본 CI·에뮬레이터 테스트에는 포함하지 않는다.

## 추가 기능 정리 (2026.12.15)

사용자 요청으로 Google 로그인과 관련 테스트·설정 도구를 제거하고 Firebase Google 공급자를 비활성화했다. 기존 Google 사용자와 저장 데이터는 삭제하지 않았다. 이전 Google 로그인 검증은 과거 작업 기록이며 현재 제공 기능이 아니다. 현재 인증은 명세 FR-01의 이메일·비밀번호 방식이다.

## 남은 범위

필수 범위 정리 후 실제 JCloud 외부 URL에서도 같은 22단계 검증이 통과했다. 최종 릴리스는 `20261215T102341Z`, 결과는 `output/test-results/cloud-jcloud.json`이다. 로컬 검증과 별개로 저장했고 폐기용 계정·데이터 정리도 통과했다. 실제 휴대폰·태블릿 검증은 별도다. 제출 기간 동안 유지할 이메일 테스트 계정은 아직 만들지 않았다. 사용자가 [Firebase Authentication 사용자 화면](https://console.firebase.google.com/project/galpi-weekly-20261116/authentication/users)에서 계정을 만들고 로그인 정보는 LMS로만 제공한다. 이메일 회원가입 화면은 명세에 없으므로 제공하지 않는다.

기존 PDF·영상·제출 ZIP은 이번 결과를 포함하도록 다시 생성하지 않았다.

참고: [Google 인증](https://firebase.google.com/docs/auth/web/google-signin), [이메일·비밀번호 인증](https://firebase.google.com/docs/auth/web/password-auth), [인증 설정 API](https://docs.cloud.google.com/identity-platform/docs/reference/rest/v2/projects/updateConfig), [Firestore REST commit](https://firebase.google.com/docs/firestore/reference/rest/v1/projects.databases.documents/commit).

## 후속 JCloud 실패·충돌·보관 인수

릴리스20261215T131404Z에서 확장38단계가 연속2회 통과했다. 실제 두 세션의 충돌·입력 보존·최신 기록 재편집, 오프라인 저장 실패와 복구 후 재시도, 계획 보관 후 연결 작업 유지, 작업 보관 후 이력4건·읽기 전용, 유효한 소유자 갱신의 보관 후 거절, 320/390/820/1280px 달력·axe를 확인했다. 검사용 두 계정과 관련 문서를 정리하고 부모 문서·남은 컬렉션도 확인했다. 결과는 output/test-results/cloud-jcloud.json이다.

채점용 이메일 계정은 폐기용 검증 계정과 별도로 유지한다. 정보는 output/private/grading-login.json에서 확인해 LMS에만 전달하고 공개 저장소·ZIP에는 포함하지 않는다. 실제 장치 확인은 이 브라우저 검사와 구분한다.
