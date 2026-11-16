import { chromium } from '@playwright/test';
import { mkdir, copyFile, writeFile } from 'node:fs/promises';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
// Disposable local demonstration. Never writes cloud data.
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
initializeApp({ projectId: 'demo-weekly-workspace' });
const email = `demo-${Date.now()}@example.com`,
  password = 'Study1234!';
const response = await fetch(
  'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key',
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  },
);
const account = await response.json();
if (!account.localId) throw new Error('Start the local Auth emulator first.');
const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date());
const past = new Date(today + 'T00:00:00Z');
past.setUTCDate(past.getUTCDate() - 3);
const stamp = Timestamp.now();
await getFirestore()
  .doc(`users/${account.localId}/tasks/past-demo`)
  .set({
    date: past.toISOString().slice(0, 10),
    weeklyItemId: null,
    weeklyTitleSnapshot: null,
    text: '기능명세서를 읽고 필요한 화면과 데이터 정리하기',
    status: 'completed',
    revision: 0,
    historyCount: 0,
    completedAt: stamp,
    archivedAt: null,
    createdAt: stamp,
    updatedAt: stamp,
  });
await mkdir('output/demo/raw', { recursive: true });
await mkdir('output/screenshots', { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  recordVideo: { dir: 'output/demo/raw', size: { width: 1280, height: 800 } },
  reducedMotion: 'reduce',
});
const page = await context.newPage();
const video = page.video();
const started = Date.now();
const chapters = [];
async function caption(text, seconds = 5) {
  chapters.push({ at: Math.round((Date.now() - started) / 1000), text });
  await page.evaluate((text) => {
    document.getElementById('demo-caption')?.remove();
    const element = document.createElement('div');
    element.id = 'demo-caption';
    element.textContent = text;
    Object.assign(element.style, {
      position: 'fixed',
      bottom: '18px',
      left: '50%',
      transform: 'translateX(-50%)',
      maxWidth: '1000px',
      width: 'max-content',
      padding: '15px 24px',
      background: '#15171cf2',
      color: '#fff',
      fontFamily: 'IBM Plex Sans KR, sans-serif',
      fontSize: '15px',
      lineHeight: '1.6',
      borderLeft: '4px solid #839aff',
      zIndex: '99999',
      pointerEvents: 'none',
      boxSizing: 'border-box',
    });
    (document.querySelector('dialog[open]') ?? document.body).appendChild(element);
  }, text);
  await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
}
await page.goto('http://127.0.0.1:5173');
await page.getByLabel('이메일', { exact: true }).waitFor();
await page.screenshot({ path: 'output/screenshots/login-desktop.png', fullPage: true });
await caption('갈피 — 주간 계획과 일일 작업 관리 · 로컬 Firebase 에뮬레이터 시연', 7);
await page.getByLabel('이메일', { exact: true }).fill(email);
await page.getByLabel('비밀번호', { exact: true }).fill(password);
await page.getByRole('button', { name: '로그인', exact: true }).click();
await page.getByText('아직 계획이 없습니다', { exact: true }).waitFor();
await caption('오늘 작업이 없으면 이번 주 주간 계획으로 시작합니다.', 5);
await page.getByRole('button', { name: '할 일 추가', exact: true }).first().click();
await page.getByLabel('할 일 제목', { exact: true }).fill('초급프로젝트 완성하기');
await page
  .getByLabel('해결 방법', { exact: true })
  .fill('기능을 작게 나누어 구현하고, 화면과 데이터·권한을 함께 검증한다.');
await caption('할 일과 해결 방법을 한 쌍으로 정리합니다.', 5);
await page.getByRole('button', { name: '주간 계획 저장', exact: true }).click();
await page.getByRole('heading', { name: '초급프로젝트 완성하기', exact: true }).waitFor();
await page.getByRole('button', { name: '초급프로젝트 완성하기 색상 선택', exact: true }).click();
await caption('같은 주의 계획은 서로 다른 6색을 사용합니다. 보관한 색은 재사용할 수 있습니다.', 6);
await page.getByRole('button', { name: '색상 선택 닫기', exact: true }).click();
await page.getByRole('button', { name: '오늘 작업', exact: true }).click();
await caption('오늘 작업이 비어 있으면 이번 주 해결 방법을 먼저 보여줍니다.', 5);
await page.getByRole('button', { name: '최근 과거 작업', exact: true }).click();
await caption(
  '최근 과거 기록은 별도 패널에서 읽습니다. 3일 전 기록을 오늘 목록에 자동 복사하지 않습니다.',
  7,
);
await page.getByLabel('연결할 계획').selectOption({ label: '초급프로젝트 완성하기' });
await page.getByLabel('오늘 작업 내용').fill('Firebase 인증과 사용자별 저장 연결하기');
await page.getByRole('button', { name: '오늘 작업 추가', exact: true }).click();
await page
  .getByRole('checkbox', { name: 'Firebase 인증과 사용자별 저장 연결하기 완료', exact: true })
  .waitFor();
await caption('오늘 작업은 직접 작성합니다. 주간 계획과 연결하면 같은 색으로 표시됩니다.', 6);
await page
  .getByRole('checkbox', { name: 'Firebase 인증과 사용자별 저장 연결하기 완료', exact: true })
  .click();
await page.waitForFunction(() => document.querySelector('input[type=checkbox]')?.checked);
await caption('완료는 체크박스로 직접 바꿉니다. 본문을 수정해도 완료 상태는 유지됩니다.', 6);
await page
  .getByRole('button', { name: 'Firebase 인증과 사용자별 저장 연결하기 수정', exact: true })
  .click();
const long =
  '이메일과 비밀번호로 로그인하고 사용자 UID별로 작업을 저장한다. 본인 계정에서는 읽기와 쓰기가 가능하고, 다른 계정이나 로그아웃 상태에서는 접근이 거절되는지 직접 요청해 확인한다. 저장 실패와 두 기기의 동시 수정도 검증한다.';
await page.getByLabel('작업 수정 내용').fill(long);
await page.getByRole('button', { name: '작업 수정 저장', exact: true }).click();
await page.locator('.task-text').filter({ hasText: '이메일과 비밀번호로' }).waitFor();
await caption('본문과 이전 버전은 하나의 트랜잭션으로 저장합니다.', 5);
await page.getByRole('button', { name: `${long} 수정`, exact: true }).click();
await page.getByLabel('작업 수정 내용').fill('인증·사용자별 저장·접근 권한 검증 완료');
await page.getByRole('button', { name: '작업 수정 저장', exact: true }).click();
await page.locator('.task-text').filter({ hasText: '인증·사용자별 저장' }).waitFor();
await page.locator('.task-text').filter({ hasText: '인증·사용자별 저장' }).click();
await page.locator('.history-list>li').first().waitFor();
await caption('목록에는 최신 내용 한 건, 이력에는 두 번의 변경 전·후 내용과 시각을 표시합니다.', 7);
await page.getByRole('button', { name: '자세히 보기', exact: true }).first().click();
await caption('공백 포함 90자를 넘는 본문만 3줄로 접습니다. 자세히 보기로 전문을 확인합니다.', 6);
await page.getByRole('button', { name: '닫기', exact: true }).click();
await page.reload();
await page
  .getByRole('checkbox', { name: '인증·사용자별 저장·접근 권한 검증 완료 완료', exact: true })
  .waitFor();
await caption('새로고침 후에도 최신 내용·완료 상태·변경 이력이 유지됩니다.', 5);
await page.getByLabel('연결할 계획').selectOption('');
await page.getByRole('button', { name: '오늘 작업 추가', exact: true }).click();
await page.getByRole('alert').waitFor();
await caption('빈 입력은 안내합니다. 저장 실패에는 입력 보존과 다시 시도를 제공합니다.', 6);
await page.getByLabel('오늘 작업 내용').fill('저녁에 가볍게 산책하기');
await page.getByRole('button', { name: '오늘 작업 추가', exact: true }).click();
await page.getByRole('button', { name: '저녁에 가볍게 산책하기 보관', exact: true }).waitFor();
await caption('주간 계획을 연결하지 않은 작업은 마지막 미연결 그룹에 표시합니다.', 5);
await page.getByRole('button', { name: '저녁에 가볍게 산책하기 보관', exact: true }).click();
await page.getByRole('button', { name: '보관함', exact: true }).click();
await page.getByRole('tab', { name: /일일/ }).click();
await page.locator('.task-text').filter({ hasText: '저녁에' }).waitFor();
await caption('보관함은 읽기 전용입니다. 작업과 이력은 보존하며 수정·완료 조작은 숨깁니다.', 6);
await page.getByRole('button', { name: '오늘 작업', exact: true }).click();
await caption(
  'Repository · Adapter · Observer · Command · Decorator · State · Strategy · Facade',
  7,
);
await caption(
  '단위·Firebase Rules·브라우저 테스트로 검증 · JCloud 외부 배포와 지정 모델 검토는 별도 확인',
  7,
);
await page.evaluate(() => document.getElementById('demo-caption')?.remove());
await context.close();
await copyFile(await video.path(), 'output/demo/galpi-demo.webm');
await browser.close();
const duration = Math.round((Date.now() - started) / 1000);
await writeFile(
  'output/demo/chapters.json',
  JSON.stringify(
    { environment: 'local Firebase emulators', durationSeconds: duration, chapters },
    null,
    2,
  ),
);
console.log(`Recorded local demo: ${duration}s -> output/demo/galpi-demo.webm`);
