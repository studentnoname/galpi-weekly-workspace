import { mkdir, readFile, writeFile } from 'node:fs/promises';
const requirements = [
  [
    'FR-01',
    '로그인·로그아웃·첫 화면',
    ['src/infrastructure/firebase.ts', 'src/ui/App.tsx', 'src/application/workspace-facade.ts'],
  ],
  [
    'FR-02',
    '주간 계획·달력·6색',
    ['src/infrastructure/firestore-repository.ts', 'src/domain/dates.ts', 'src/ui/App.tsx'],
  ],
  [
    'FR-03',
    '최근 과거 작업',
    ['src/application/workspace-facade.ts', 'src/domain/dates.ts', 'src/ui/App.tsx'],
  ],
  [
    'FR-04',
    '선택 연결과 오늘 작업 추가',
    ['src/application/commands.ts', 'src/infrastructure/firestore-repository.ts', 'src/ui/App.tsx'],
  ],
  [
    'FR-05',
    '본문 수정·이력·90자·충돌',
    [
      'src/infrastructure/firestore-repository.ts',
      'src/domain/model.ts',
      'src/ui/components.tsx',
      'src/ui/App.tsx',
    ],
  ],
  [
    'FR-06',
    '완료 체크와 완료 상태 보존',
    ['src/domain/task-state.ts', 'src/infrastructure/firestore-repository.ts', 'src/ui/App.tsx'],
  ],
  [
    'FR-07',
    '보관·읽기 전용·연결 유지',
    ['src/infrastructure/firestore-repository.ts', 'src/ui/App.tsx', 'src/domain/task-state.ts'],
  ],
  [
    'FR-08',
    '구독·실시간 연동',
    [
      'src/infrastructure/firestore-repository.ts',
      'src/infrastructure/firebase.ts',
      'src/ui/App.tsx',
    ],
  ],
  [
    'FR-09',
    '입력·실패·충돌·재시도',
    [
      'src/domain/model.ts',
      'src/ui/components.tsx',
      'src/ui/App.tsx',
      'src/infrastructure/firestore-repository.ts',
    ],
  ],
];
await mkdir('docs/reviews', { recursive: true });
for (const [id, title, files] of requirements) {
  let content = `# ${id}: ${title}\n\n검토 상태: 미수행. 명세 지정 모델은 Claude Opus 5.5이며 실제 모델 제공 여부·검토 결과를 확인한 뒤 기록한다.\n\n`;
  content += `## 검토 요청\n\n첨부된 기능명세 v1.4의 ${id}, 관련 BR/AT와 아래 실제 코드·테스트를 대조해 주세요. 의도한 동작, 누락된 예외, 권한 우회, 원자성, 경쟁 상태, 접근성과 테스트 공백을 찾고 파일·함수·재현 순서·심각도를 제시해 주세요. 실행하지 않은 검증을 통과했다고 작성하지 마세요.\n\n`;
  content +=
    '## 실행 근거와 요구사항\n\n- 원문: `weekly_task_requirements_v1.4.pdf` (별도 첨부).\n- 요구 요약: `PREPARATION.md`.\n- 실제 검증표: `docs/ACCEPTANCE.md`, `output/test-results/`.\n- 테스트: `tests/unit/domain.test.ts`, `tests/rules/firestore.test.ts`, `tests/e2e/workspace.spec.ts`.\n- 보안: `firestore.rules`와 함께 검토.\n- 패킷에 비밀번호·관리자 토큰·실사용자 데이터는 포함하지 않음.\n\n';
  for (const file of [...files, 'firestore.rules'])
    content += `## ${file}\n\n\`\`\`${file.endsWith('.tsx') ? 'tsx' : file.endsWith('.rules') ? 'text' : 'typescript'}\n${await readFile(file, 'utf8')}\n\`\`\`\n\n`;
  content +=
    '## 실제 검토 후 작성\n\n| 항목 | 결과 |\n| --- | --- |\n| 모델·검토일 | 미수행 |\n| 지적·파일·재현 | 미기록 |\n| 반영 여부·이유 | 미기록 |\n| 실행 환경·기대·실제 | 미기록 |\n| 본인·비로그인·다른 계정 | 미기록 |\n| 수정 후 재검증 | 미기록 |\n| 커밋·PR | 미기록 |\n| 최종 완료 | 보류 |\n';
  await writeFile(`docs/reviews/${id}.md`, content);
}
console.log('Created 9 review packets; all explicitly marked not yet reviewed.');
