import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
import { todayKST, addDays } from '../../src/domain/dates';
const password = 'Study1234!';
async function newAccount(request: APIRequestContext) {
  const email = `test-${crypto.randomUUID()}@example.com`;
  const response = await request.post(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key',
    { data: { email, password, returnSecureToken: true } },
  );
  expect(response.ok()).toBeTruthy();
  return email;
}
async function login(page: Page, email: string) {
  await page.goto('/');
  await page.getByRole('textbox', { name: '이메일', exact: true }).fill(email);
  await page.getByLabel('비밀번호', { exact: true }).fill(password);
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page.getByRole('navigation', { name: '주 메뉴' })).toBeVisible();
  await expect(page.getByLabel('불러오는 중')).toHaveCount(0);
}
async function addPlan(
  page: Page,
  title = '프로젝트 계획',
  solution = '작게 나누고 직접 검증한다',
) {
  await page.getByRole('button', { name: '주간 계획', exact: true }).click();
  await page.getByRole('button', { name: '할 일 추가', exact: true }).first().click();
  await page.getByRole('textbox', { name: '할 일 제목', exact: true }).fill(title);
  await page.getByRole('textbox', { name: '해결 방법', exact: true }).fill(solution);
  await page.getByRole('button', { name: '주간 계획 저장', exact: true }).click();
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
}
async function addTask(page: Page, text: string, plan?: string) {
  await page.getByRole('button', { name: '오늘 작업', exact: true }).click();
  if (plan) await page.getByRole('combobox', { name: '연결할 계획' }).selectOption({ label: plan });
  await page.getByRole('textbox', { name: '오늘 작업 내용' }).fill(text);
  await page.getByRole('button', { name: '오늘 작업 추가', exact: true }).click();
  await expect(page.getByRole('button', { name: text, exact: true })).toBeVisible();
}
async function editTask(page: Page, oldText: string, newText: string) {
  await page.getByRole('button', { name: `${oldText} 수정`, exact: true }).click();
  await page.getByRole('textbox', { name: '작업 수정 내용' }).fill(newText);
  await page.getByRole('button', { name: '작업 수정 저장', exact: true }).click();
  await expect(page.locator('.task-text').filter({ hasText: newText })).toBeVisible();
}
async function capture(page: Page, path: string, fullPage = true) {
  await page.mouse.move(2, 2);
  await page.evaluate(async () => {
    await document.fonts.ready;
    (document.activeElement as HTMLElement)?.blur();
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path, fullPage });
}
test('FR-01/02: login errors, empty first page, weekly plan and calendar', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await page.getByLabel('이메일', { exact: true }).fill('missing@example.com');
  await page.getByLabel('비밀번호', { exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('이메일 또는 비밀번호가 맞지 않아요');
  const email = await newAccount(request);
  await login(page, email);
  await expect(page.getByText('아직 계획이 없습니다', { exact: true })).toBeVisible();
  await addPlan(page);
  await page.getByRole('button', { name: '프로젝트 계획 수정', exact: true }).click();
  await page.getByRole('textbox', { name: '해결 방법 수정' }).fill('수정된 해결 방법');
  await page.getByRole('button', { name: '계획 수정 저장', exact: true }).click();
  await expect(page.getByText('수정된 해결 방법', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '주 선택', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '주 선택' })).toBeVisible();
  await page.getByRole('button', { name: '다음 달', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /주 선택$/ })
    .first()
    .click();
  await expect(page.getByText('아직 계획이 없습니다', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '로그아웃', exact: true }).click();
  await expect(page.getByRole('button', { name: '로그인', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('navigation')).toHaveCount(0);
});
test('FR-04/05/06/07: unlinked task, two edits, completion persistence and archive', async ({
  page,
  request,
}) => {
  await login(page, await newAccount(request));
  await page.getByRole('button', { name: '오늘 작업', exact: true }).click();
  await page.getByRole('button', { name: '오늘 작업 추가', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('내용을 입력해 주세요');
  await expect(page.getByRole('button', { name: '다시 시도', exact: true })).toHaveCount(0);
  await addTask(page, '처음 작업');
  await expect(page.getByRole('heading', { name: '미연결', exact: true })).toBeVisible();
  await page.getByRole('checkbox', { name: '처음 작업 완료', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: '처음 작업 완료', exact: true })).toBeChecked();
  await editTask(page, '처음 작업', '첫 번째 수정');
  await editTask(page, '첫 번째 수정', '최종 작업');
  await expect(page.getByRole('checkbox', { name: '최종 작업 완료', exact: true })).toBeChecked();
  await page.locator('.task-text').filter({ hasText: '최종 작업' }).click();
  await expect(page.locator('.history-list>li')).toHaveCount(2);
  await expect(page.getByRole('button', { name: '자세히 보기', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '닫기', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: '최종 작업 완료', exact: true })).toBeChecked();
  await page.getByRole('checkbox', { name: '최종 작업 완료', exact: true }).click();
  await expect(
    page.getByRole('checkbox', { name: '최종 작업 완료', exact: true }),
  ).not.toBeChecked();
  await page.getByRole('button', { name: '최종 작업 보관', exact: true }).click();
  await expect(page.locator('.task-text')).toHaveCount(0);
  await page.getByRole('button', { name: '보관함', exact: true }).click();
  await page.getByRole('tab', { name: /일일/ }).click();
  await expect(page.locator('.task-text')).toContainText('최종 작업');
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '최종 작업 수정', exact: true })).toHaveCount(0);
  await page.locator('.task-text').click();
  await expect(page.locator('.history-list>li')).toHaveCount(2);
});
test('FR-02/07: six active colors, unavailable swatches, archive and color reuse', async ({
  page,
  request,
}) => {
  await login(page, await newAccount(request));
  for (let i = 1; i <= 6; i++) await addPlan(page, `색상 계획 ${i}`);
  await expect(page.getByRole('button', { name: '할 일 추가', exact: true })).toBeDisabled();
  await expect(page.getByText(/6색을 모두 사용했어요/)).toBeVisible();
  await page.getByRole('button', { name: '색상 계획 1 색상 선택', exact: true }).click();
  await expect(page.locator('.swatch:disabled')).toHaveCount(5);
  await page.getByRole('button', { name: '색상 선택 닫기', exact: true }).click();
  await page.getByRole('button', { name: '색상 계획 1 보관', exact: true }).click();
  await expect(page.getByRole('button', { name: '할 일 추가', exact: true })).toBeEnabled();
  await addPlan(page, '재사용한 색상');
  await page.getByRole('button', { name: '보관함', exact: true }).click();
  await expect(page.getByRole('heading', { name: '색상 계획 1', exact: true })).toBeVisible();
});
test('FR-03/05 and AT-07: reference panels, 90-character folding and accessible layouts', async ({
  page,
}) => {
  test.setTimeout(90000);
  await login(page, 'student@example.com');
  await expect(page.locator('.task-text')).toHaveCount(4);
  await page.getByRole('button', { name: '최근 과거 작업', exact: true }).click();
  await expect(page.getByText(`${addDays(todayKST(), -3)}`, { exact: false })).toBeVisible();
  await expect(page.getByText('(3일 전)', { exact: true })).toBeVisible();
  await expect(page.locator('.task-text')).toHaveCount(4);
  await page.locator('.task-text').filter({ hasText: 'Firebase 인증' }).click();
  await expect(page.locator('.history-list>li')).toHaveCount(2);
  await expect(page.getByRole('button', { name: '자세히 보기', exact: true })).toHaveCount(2);
  await page.getByRole('button', { name: '자세히 보기', exact: true }).first().click();
  await expect(page.getByRole('button', { name: '접기', exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: '접기', exact: true }).click();
  await mkdir('output/screenshots', { recursive: true });
  await capture(page, 'output/screenshots/history-desktop.png');
  await page.getByRole('button', { name: '닫기', exact: true }).click();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  await capture(page, 'output/screenshots/today-desktop.png');
  await page.getByRole('button', { name: '주간 계획', exact: true }).click();
  await capture(page, 'output/screenshots/weekly-desktop.png');
  for (const [width, height, name] of [
    [320, 480, 'mobile-short'],
    [320, 844, 'mobile-320'],
    [351, 844, 'mobile-351'],
    [390, 844, 'mobile'],
    [640, 844, 'mobile-640'],
    [820, 1180, 'tablet'],
    [1280, 900, 'desktop'],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.getByRole('button', { name: '오늘 작업', exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      .toBe(true);
    const buttons = page.locator('.icon-button:visible');
    for (let i = 0; i < (await buttons.count()); i++) {
      const box = await buttons.nth(i).boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(await buttons.nth(i).getAttribute('aria-label')).toBeTruthy();
      expect(await buttons.nth(i).getAttribute('title')).toBeTruthy();
    }
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    if (['mobile-320', 'mobile', 'tablet'].includes(name))
      await capture(page, `output/screenshots/today-${name}.png`, false);
    await page.getByRole('button', { name: '주간 계획', exact: true }).click();
    await page.getByRole('button', { name: '주 선택', exact: true }).click();
    const calendar = page.getByRole('dialog', { name: '주 선택' });
    await expect(calendar).toBeVisible();
    const targets = await calendar.locator('.calendar-grid > button').evaluateAll((buttons) =>
      buttons.map((button) => {
        const { width, height } = button.getBoundingClientRect();
        return { width, height };
      }),
    );
    expect(targets).toHaveLength(42);
    for (const target of targets) {
      expect(target.width).toBeGreaterThanOrEqual(44);
      expect(target.height).toBeGreaterThanOrEqual(44);
    }
    expect(await calendar.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const bounds = await calendar.boundingBox();
    if (width <= 640) {
      expect(Math.abs(bounds!.y + bounds!.height - height)).toBeLessThanOrEqual(1);
      expect(bounds!.width).toBe(width);
    } else {
      expect(Math.abs(bounds!.x + bounds!.width / 2 - width / 2)).toBeLessThanOrEqual(1);
      expect(bounds!.width).toBeLessThanOrEqual(680);
    }
    if (height === 480)
      expect(
        await calendar.evaluate((element) => element.scrollHeight > element.clientHeight),
      ).toBe(true);
    expect(
      (await new AxeBuilder({ page }).include('.calendar-modal').analyze()).violations,
    ).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(calendar).toHaveCount(0);
    if (width === 320) {
      await page.getByRole('button', { name: '오늘 작업', exact: true }).click();
      await page.locator('.task-text').filter({ hasText: 'Firebase 인증' }).click();
      const history = page.getByRole('dialog', { name: '작업 이력' });
      expect(
        await history.evaluate((element) => {
          const style = getComputedStyle(element);
          return [style.paddingLeft, style.paddingRight];
        }),
      ).toEqual(['22px', '22px']);
      expect(await history.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
        true,
      );
      const historyBounds = await history.boundingBox();
      expect(Math.abs(historyBounds!.y + historyBounds!.height - height)).toBeLessThanOrEqual(1);
      await page.keyboard.press('Escape');
      await expect(history).toHaveCount(0);
    }
  }
  await page.getByRole('button', { name: '주간 계획', exact: true }).click();
  await page.getByRole('button', { name: '주 선택', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: '주 선택' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '주 선택', exact: true })).toBeFocused();
});
test('FR-08/09: live synchronization and stale edit conflict preserve both inputs', async ({
  page,
  browser,
  request,
}) => {
  const email = await newAccount(request);
  await login(page, email);
  await addTask(page, '공유된 작업');
  const context2 = await browser.newContext();
  const second = await context2.newPage();
  await login(second, email);
  await expect(second.locator('.task-text')).toContainText('공유된 작업');
  await page.getByRole('button', { name: '공유된 작업 수정', exact: true }).click();
  await page.getByRole('textbox', { name: '작업 수정 내용' }).fill('보존할 내 입력');
  await editTask(second, '공유된 작업', '다른 기기의 최신 작업');
  await page.getByRole('button', { name: '작업 수정 저장', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('다른 기기에서 먼저 수정했어요');
  await expect(page.getByRole('textbox', { name: '작업 수정 내용' })).toHaveValue('보존할 내 입력');
  await expect(page.getByRole('alert')).toContainText('다른 기기의 최신 작업');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    document.addEventListener('copy', (event) => {
      // Verify the browser copy event without touching the user's system clipboard.
      event.preventDefault();
      const field = document.activeElement;
      document.documentElement.dataset.copiedDraft =
        field instanceof HTMLTextAreaElement ? field.value : '';
    });
  });
  await page.getByRole('button', { name: '내 입력 복사', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('복사했어요');
  await expect(page.locator('html')).toHaveAttribute('data-copied-draft', '보존할 내 입력');
  await page.getByRole('textbox', { name: '작업 수정 내용' }).fill('복사 후 바뀐 입력');
  await expect(page.getByText('복사했어요', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '최신 기록에서 다시 수정', exact: true }).click();
  await expect(page.getByRole('textbox', { name: '작업 수정 내용' })).toHaveValue(
    '다른 기기의 최신 작업',
  );
  await page.getByRole('textbox', { name: '작업 수정 내용' }).fill('확인 후 합친 작업');
  await page.getByRole('button', { name: '작업 수정 저장', exact: true }).click();
  await expect(second.locator('.task-text')).toContainText('확인 후 합친 작업');
  await context2.close();
});
test('FR-09: network failure keeps draft and retry saves after reconnect', async ({
  page,
  context,
  request,
}) => {
  test.setTimeout(60000);
  await login(page, await newAccount(request));
  await addTask(page, '네트워크 테스트');
  await page.getByRole('button', { name: '네트워크 테스트 수정', exact: true }).click();
  await page.getByRole('textbox', { name: '작업 수정 내용' }).fill('실패해도 남는 내용');
  await context.setOffline(true);
  await page.getByRole('button', { name: '작업 수정 저장', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('저장하지 못했어요', { timeout: 35000 });
  await expect(page.getByRole('textbox', { name: '작업 수정 내용' })).toHaveValue(
    '실패해도 남는 내용',
  );
  await context.setOffline(false);
  await page.getByRole('button', { name: '다시 시도', exact: true }).click();
  await expect(page.locator('.task-text')).toContainText('실패해도 남는 내용');
  await page.route('http://127.0.0.1:8080/**', (route) => route.abort());
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('기록을 불러오지 못했어요', {
    timeout: 20000,
  });
  await page.unroute('http://127.0.0.1:8080/**');
  await page.getByRole('button', { name: '다시 시도', exact: true }).click();
  await expect(page.locator('.task-text')).toContainText('실패해도 남는 내용', {
    timeout: 20000,
  });
});

test('Claude F-01/F-06: plan retry saves the latest draft after a failed write', async ({
  page,
  request,
}) => {
  test.setTimeout(90000);
  await login(page, await newAccount(request));
  await addPlan(page, '재시도 계획', '처음 해결 방법');
  await page.getByRole('button', { name: '재시도 계획 수정', exact: true }).click();
  await page.getByRole('textbox', { name: '할 일 제목 수정', exact: true }).fill('');
  await page.getByRole('button', { name: '계획 수정 저장', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('내용을 입력해 주세요');
  await expect(page.getByRole('textbox', { name: '할 일 제목 수정', exact: true })).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await expect(page.getByRole('button', { name: '다시 시도', exact: true })).toHaveCount(0);
  await page.getByRole('textbox', { name: '할 일 제목 수정', exact: true }).fill('재시도 계획');
  await page.getByRole('textbox', { name: '해결 방법 수정', exact: true }).fill('실패 당시 입력');
  await page.context().setOffline(true);
  await page.getByRole('button', { name: '계획 수정 저장', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('저장하지 못했어요', { timeout: 45000 });
  await page
    .getByRole('textbox', { name: '해결 방법 수정', exact: true })
    .fill('다시 시도할 최신 입력');
  await page.context().setOffline(false);
  await page.getByRole('button', { name: '다시 시도', exact: true }).click();
  const savedSolution = page.locator('.plan-content > p');
  await expect(savedSolution).toHaveText('다시 시도할 최신 입력');
  await expect(page.getByRole('textbox', { name: '해결 방법 수정', exact: true })).toHaveCount(0);
  await page.reload();
  await expect(savedSolution).toHaveText('다시 시도할 최신 입력');
});

test('Claude F-02: an unsaved task draft survives the Korean midnight boundary', async ({
  page,
  request,
}) => {
  await page.clock.install();
  await login(page, await newAccount(request));
  await page.getByRole('button', { name: '오늘 작업', exact: true }).click();
  const input = page.getByRole('textbox', { name: '오늘 작업 내용', exact: true });
  await input.fill('자정을 넘겨도 보존할 입력');
  await page.clock.setSystemTime(new Date(`${todayKST()}T14:59:50Z`));
  await page.clock.runFor(16000);
  await expect(input).toHaveValue('자정을 넘겨도 보존할 입력');
  const date = addDays(todayKST(), 1).split('-');
  await expect(page.locator('.date-heading h1')).toHaveText(`${Number(date[1])}.${date[2]}`);
});
