# 수용 기준과 실행 근거

로컬 자동화 결과는 `output/test-results/{unit,rules,e2e}.json`, 화면은 `output/screenshots/`, 실패 시 브라우저 trace·영상·추가 화면은 `test-results/`에 생성된다. GitHub Actions가 같은 흐름을 재현하고 증거를 Artifact로 보존한다.

2026.12.15 실제 Firebase 검증은 별도 `output/test-results/cloud.json`에 기록했다(22단계 통과, 임시 계정 정리 포함). [실제 연결 검증 범위](FIREBASE_VERIFICATION.md)를 참고한다. 2026.12.15 필수 범위 정리 후 빌드·단위 23개·Rules 25개·전체 E2E 8개와 최종 복사 선별 1개를 재검증했다. 실제 Claude 검토는 `reviews/CLAUDE_REVIEW.md`에 기록했다. 파일 정리 후 최신 전체 결과는 `e2e.json`, 종합 결과는 `verification.json`에 유지한다.

| 기준 | 사전 조건·동작 | 기대 결과 | 로컬 결과·근거 | 남은 확인 |
| --- | --- | --- | --- | --- |
| AT-01 | 계획 수정, 미연결 생성, 계획 보관 | 주간 이력 없음·작업 유지 | unit/rules/e2e의 계획·보관 시나리오 통과 | 실제 장치 |
| AT-02 | 최근 기록 패널, 본문 2회 수정, 긴 이력 열기 | 날짜·일수·이력 2건·90자 경계 | unit의 90/91자·E2E 팝업·펼치기 통과 | 실제 장치 |
| AT-03 | 새로고침·두 세션 로그인·기기 크기 변경 | 저장 유지·열린 화면 반영 | E2E 2컨텍스트·390/820px 검사 통과. 실제 Firebase 새로고침·새 세션 읽기도 통과. JCloud 외부 이메일 로그인·저장·권한·재접속 22단계 및 최종 1280/390/820px 화면 검사 통과 | 실제 휴대폰·태블릿 |
| AT-04 | 본인·비로그인·다른 계정 직접 요청 | 본인 허용·나머지 거절·원본 유지 | Rules 및 실제 Firebase 직접 요청 통과. 계획·작업·이력·색상 읽기, 목록 조회, 유효한 작업 갱신 거절. 같은 갱신은 본인에게 허용 | 실제 장치 |
| AT-05 | 입력 공백·오프라인·동시 편집·보관 후 수정 | 입력 보존·재시도·충돌·보관 쓰기 거절 | unit/rules/e2e 통과 | 실제 장치 |
| AT-06 | 오늘 기록 유무·달력·6색 소진·재사용 | 첫 화면 분기·빈 상태·고유 색 | unit/rules/e2e 통과 | 실제 장치 |
| AT-07 | 키보드·이름·툴팁·화면 크기 | 접근성·44px·가로 넘침 없음 | axe·요소 크기·aria-label/title 검사 통과 | 보조기기 수동 검증 |

## 실행 명령

```text
npm run build
npm test
npm run test:rules
npm run test:integration
npm audit --omit=dev
```

실제 프로젝트 검증은 기존 Firebase CLI 로그인·`.env.production.local` 준비 후 `npm run test:cloud`로 별도 실행한다. 실제 임시 사용자 2개를 만들고 검증 후 해당 사용자와 데이터만 정리한다. 기본 CI에서는 실행하지 않는다.

`test:rules`와 `test:integration`은 에뮬레이터를 직접 시작하므로 이미 켜진 에뮬레이터와 포트가 겹치면 안 된다. 실행 중인 에뮬레이터가 있으면 `npm run test:rules:running`을 사용한다. Rules 테스트는 해당 테스트 프로젝트의 데이터를 초기화하므로 앱 시연과 동시에 실행하지 않는다. Rules → seed → E2E 순서는 `verify-integration.mjs`에서 직렬 실행한다.

검증 실패가 발견되면 로그에 실제 실패를 기록하고 수정 후 관련 테스트를 재실행한다. 자동화 통과만으로 지정 외부 검토와 배포 인수 완료를 대신하지 않는다.
