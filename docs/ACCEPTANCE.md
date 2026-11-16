# 수용 기준과 실행 근거

로컬 자동화 결과는 `output/test-results/{unit,rules,e2e}.json`, 화면은 `output/screenshots/`, 브라우저 상세 보고서는 `playwright-report/`에 생성된다. GitHub Actions가 같은 흐름을 재현하고 증거를 Artifact로 보존한다.

| 기준 | 사전 조건·동작 | 기대 결과 | 로컬 결과·근거 | 남은 확인 |
| --- | --- | --- | --- | --- |
| AT-01 | 계획 수정, 미연결 생성, 계획 보관 | 주간 이력 없음·작업 유지 | unit/rules/e2e의 계획·보관 시나리오 통과 | 실제 Firebase 반복 |
| AT-02 | 최근 기록 패널, 본문 2회 수정, 긴 이력 열기 | 날짜·일수·이력 2건·90자 경계 | unit의 90/91자·E2E 팝업·펼치기 통과 | 외부 검토 |
| AT-03 | 새로고침·두 세션 로그인·기기 크기 변경 | 저장 유지·열린 화면 반영 | E2E 2컨텍스트·390/820px 검사 통과 | JCloud·실제 장치 |
| AT-04 | 본인·비로그인·다른 계정 직접 요청 | 본인 허용·나머지 거절·원본 유지 | Rules의 owner boundary 통과 | 실서비스 직접 요청 |
| AT-05 | 입력 공백·오프라인·동시 편집·보관 후 수정 | 입력 보존·재시도·충돌·보관 쓰기 거절 | unit/rules/e2e 통과 | 지정 모델 검토 |
| AT-06 | 오늘 기록 유무·달력·6색 소진·재사용 | 첫 화면 분기·빈 상태·고유 색 | unit/rules/e2e 통과 | 실서비스 |
| AT-07 | 키보드·이름·툴팁·화면 크기 | 접근성·44px·가로 넘침 없음 | axe·요소 크기·aria-label/title 검사 통과 | 보조기기 수동 검증 |

## 실행 명령

```text
npm run build
npm test
npm run test:rules
npm run test:integration
npm audit --omit=dev
```

`test:rules`와 `test:integration`은 에뮬레이터를 직접 시작하므로 이미 켜진 에뮬레이터와 포트가 겹치면 안 된다. 실행 중인 에뮬레이터가 있으면 `npm run test:rules:running`을 사용한다. Rules 테스트는 해당 테스트 프로젝트의 데이터를 초기화하므로 앱 시연과 동시에 실행하지 않는다. Rules → seed → E2E 순서는 `verify-integration.mjs`에서 직렬 실행한다.

검증 실패가 발견되면 로그에 실제 실패를 기록하고 수정 후 관련 테스트를 재실행한다. 자동화 통과만으로 지정 외부 검토와 배포 인수 완료를 대신하지 않는다.
