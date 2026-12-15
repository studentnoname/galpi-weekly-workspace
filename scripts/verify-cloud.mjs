/** Opt-in live verification. Creates two disposable users in the named project.
 * Credentials stay in memory; no trace, video, screenshots, or raw errors are saved.
 * Only documents belonging to users created by this process may be cleaned up.
 */
import { randomUUID, randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { loadEnv, preview } from 'vite';
import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { getGlobalDefaultAccount, getAccessToken } from 'firebase-tools/lib/auth.js';

const project = 'galpi-weekly-20261116';
if (process.argv[2] !== '--project' || process.argv[3] !== project)
  throw new Error('Explicit approved project argument required.');
const jcloud = process.argv[4] === '--jcloud';
if (process.argv.length > (jcloud ? 5 : 4)) throw new Error('Unexpected verification argument.');
const frontendUrl = jcloud ? 'http://s.jedutools.io:21145/' : 'http://127.0.0.1:4173/';
const settings = loadEnv('production', process.cwd(), 'VITE_');
if (settings.VITE_FIREBASE_PROJECT_ID !== project || settings.VITE_USE_EMULATORS !== 'false')
  throw new Error('Production settings do not match the approved project.');
const account = getGlobalDefaultAccount();
if (!account) throw new Error('Existing Firebase CLI login required for fixture cleanup.');
const access = await getAccessToken(account.tokens.refresh_token, [
  'https://www.googleapis.com/auth/cloud-platform',
  'https://www.googleapis.com/auth/firebase',
]);
const adminHeaders = { Authorization: `Bearer ${access.access_token}` };
const root = `projects/${project}/databases/(default)/documents`;
const apiRoot = `https://firestore.googleapis.com/v1/${root}`;
const fixtures = [];
const results = [];
let stage = 'setup',
  browser,
  server,
  failed = false;
async function step(name, operation) {
  stage = name;
  await operation();
  results.push({ check: name, status: 'passed' });
  console.log(`PASS ${name}`);
}
function check(condition) {
  if (!condition) throw new Error('Check failed.');
}
async function request(url, { token, headers = {}, ...options } = {}) {
  return fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    signal: AbortSignal.timeout(30000),
  });
}
async function authRequest(action, data) {
  const response = await request(
    `https://identitytoolkit.googleapis.com/v1/accounts:${action}?key=${settings.VITE_FIREBASE_API_KEY}`,
    { method: 'POST', body: JSON.stringify(data) },
  );
  check(response.ok);
  return response.json();
}
async function createFixture() {
  const email = `galpi-check-${randomUUID()}@example.com`;
  const password = `${randomBytes(24).toString('base64url')}aA1!`;
  const user = await authRequest('signUp', { email, password, returnSecureToken: true });
  const fixture = { email, password, uid: user.localId, token: user.idToken };
  fixtures.push(fixture);
  return fixture;
}
async function documents(path, headers) {
  const all = [];
  let pageToken = '';
  do {
    const query = new URLSearchParams({ pageSize: '100', ...(pageToken ? { pageToken } : {}) });
    const response = await request(`${apiRoot}/${path}?${query}`, { headers });
    check(response.ok);
    const data = await response.json();
    all.push(...(data.documents ?? []));
    pageToken = data.nextPageToken;
  } while (pageToken);
  return all;
}
async function login(page, fixture, password = fixture.password) {
  await page.goto(frontendUrl);
  // Never propagate Playwright's fill call log, which may contain credentials.
  try {
    await page.getByRole('textbox', { name: '이메일', exact: true }).fill(fixture.email);
    await page.getByLabel('비밀번호', { exact: true }).fill(password);
  } catch {
    throw new Error('Credential entry failed.');
  }
  await page.getByRole('button', { name: '로그인', exact: true }).click();
}
async function ready(page) {
  await expect(page.getByRole('navigation', { name: '주 메뉴' })).toBeVisible({ timeout: 30000 });
  await expect(page.getByLabel('불러오는 중')).toHaveCount(0, { timeout: 30000 });
  await expect(page.getByRole('alert')).toHaveCount(0);
  // The sync indicator is an icon with an accessible name, only on today's view.
  if (await page.locator('.sync-icon').count())
    await expect(page.locator('.sync-icon')).toHaveAttribute('aria-label', /^모든 기기에 저장됨/, {
      timeout: 30000,
    });
}
async function cleanup(fixture) {
  // This UID must have been returned by signUp in this process, never supplied externally.
  check(fixtures.includes(fixture) && /^[A-Za-z0-9]+$/.test(fixture.uid));
  const prefix = `users/${fixture.uid}`;
  const plans = await documents(`${prefix}/weeklyItems`, adminHeaders);
  const tasks = await documents(`${prefix}/tasks`, adminHeaders);
  const names = new Set([...plans, ...tasks].map((document) => document.name));
  for (const task of tasks) {
    const path = task.name.slice(root.length + 1);
    for (const revision of await documents(`${path}/revisions`, adminHeaders))
      names.add(revision.name);
  }
  for (const plan of plans) {
    const week = plan.fields.weekStart.stringValue;
    check(/^\d{4}-\d{2}-\d{2}$/.test(week));
    for (const slot of await documents(`${prefix}/weeks/${week}/colors`, adminHeaders))
      names.add(slot.name);
  }
  for (const name of names) check(name.startsWith(`${root}/${prefix}/`));
  if (names.size) {
    const response = await request(`${apiRoot}:commit`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ writes: [...names].map((name) => ({ delete: name })) }),
    });
    check(response.ok);
    for (const name of names) {
      const response = await request(`https://firestore.googleapis.com/v1/${name}`, {
        headers: adminHeaders,
      });
      check(response.status === 404);
    }
  }
  const parent = await request(`${apiRoot}/${prefix}`, { headers: adminHeaders });
  check(parent.status === 404);
  const remaining = await request(`${apiRoot}/${prefix}:listCollectionIds`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ pageSize: 100 }),
  });
  check(remaining.ok && !((await remaining.json()).collectionIds ?? []).length);
  const fresh = await authRequest('signInWithPassword', {
    email: fixture.email,
    password: fixture.password,
    returnSecureToken: true,
  });
  check(fresh.localId === fixture.uid);
  await authRequest('delete', { idToken: fresh.idToken });
}

try {
  await step('temporary real accounts', async () => {
    await createFixture();
    await createFixture();
  });
  const [a, b] = fixtures;
  await step(jcloud ? 'JCloud external frontend' : 'production preview', async () => {
    if (!jcloud)
      server = await preview({ preview: { host: '127.0.0.1', port: 4173, strictPort: true } });
    browser = await chromium.launch({ headless: true, ignoreDefaultArgs: ['--hide-scrollbars'] });
  });
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const title = '실제 Firebase 검증 계획';
  const original = '실제 Firebase 검증 작업';
  const edited = '실제 Firebase 검증 작업 수정';
  await step('invalid password rejected', async () => {
    await login(page, a, `${a.password}wrong`);
    await expect(page.getByRole('alert')).toContainText('이메일 또는 비밀번호가 맞지 않아요');
    await expect(page.getByRole('navigation')).toHaveCount(0);
  });
  await step('real account UI login', async () => {
    await login(page, a);
    await ready(page);
  });
  await step('weekly plan cloud save', async () => {
    await page.getByRole('button', { name: '주간 계획', exact: true }).click();
    await page.getByRole('button', { name: '할 일 추가', exact: true }).first().click();
    await page.getByRole('textbox', { name: '할 일 제목', exact: true }).fill(title);
    await page
      .getByRole('textbox', { name: '해결 방법', exact: true })
      .fill('실제 인증과 데이터 분리를 검증한다');
    await page.getByRole('button', { name: '주간 계획 저장', exact: true }).click();
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await ready(page);
  });
  await step('linked daily task cloud save', async () => {
    await page.getByRole('button', { name: '오늘 작업', exact: true }).click();
    await page.getByRole('combobox', { name: '연결할 계획' }).selectOption({ label: title });
    await page.getByRole('textbox', { name: '오늘 작업 내용' }).fill(original);
    await page.getByRole('button', { name: '오늘 작업 추가', exact: true }).click();
    await expect(page.getByRole('button', { name: original, exact: true })).toBeVisible();
    await ready(page);
  });
  await step('completion cloud save', async () => {
    // This controlled input updates after the server transaction, so wait explicitly.
    await page.getByRole('checkbox', { name: `${original} 완료`, exact: true }).click();
    await expect(
      page.getByRole('checkbox', { name: `${original} 완료`, exact: true }),
    ).toBeChecked();
    await ready(page);
  });
  await step('atomic edit history preserves completion', async () => {
    await page.getByRole('button', { name: `${original} 수정`, exact: true }).click();
    await page.getByRole('textbox', { name: '작업 수정 내용' }).fill(edited);
    await page.getByRole('button', { name: '작업 수정 저장', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: `${edited} 완료`, exact: true })).toBeChecked();
    await ready(page);
    await page.locator('.task-text').filter({ hasText: edited }).click();
    await expect(page.locator('.history-list>li')).toHaveCount(1);
    await expect(page.locator('.history-list>li')).toContainText(original);
    await page.getByRole('button', { name: '닫기', exact: true }).click();
  });
  await step('reload persistence', async () => {
    await page.reload();
    await ready(page);
    await page.getByRole('button', { name: '오늘 작업', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: `${edited} 완료`, exact: true })).toBeChecked();
  });
  let plan, task, revision, slot;
  await step('independent authenticated server read', async () => {
    const headers = { Authorization: `Bearer ${a.token}` };
    const plans = await documents(`users/${a.uid}/weeklyItems`, headers);
    const tasks = await documents(`users/${a.uid}/tasks`, headers);
    check(plans.length === 1 && tasks.length === 1);
    [plan] = plans;
    [task] = tasks;
    check(plan.fields.title.stringValue === title);
    check(
      task.fields.text.stringValue === edited && task.fields.status.stringValue === 'completed',
    );
    check(task.fields.weeklyItemId.stringValue === plan.name.split('/').at(-1));
    const history = await documents(`${task.name.slice(root.length + 1)}/revisions`, headers);
    check(history.length === 1 && history[0].fields.text.stringValue === original);
    [revision] = history;
    const slots = await documents(
      `users/${a.uid}/weeks/${plan.fields.weekStart.stringValue}/colors`,
      headers,
    );
    check(slots.length === 1);
    [slot] = slots;
  });
  await step('logout and protected reload', async () => {
    await page.getByRole('button', { name: '로그아웃', exact: true }).click();
    await expect(page.getByRole('button', { name: '로그인', exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: '로그인', exact: true })).toBeVisible();
    await expect(page.getByRole('navigation')).toHaveCount(0);
  });
  await step('second account UI isolation', async () => {
    await login(page, b);
    await ready(page);
    await page.getByRole('button', { name: '주간 계획', exact: true }).click();
    await expect(page.getByRole('heading', { name: title, exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: '오늘 작업', exact: true }).click();
    await expect(page.locator('.task-text')).toHaveCount(0);
  });
  const validUpdate = {
    writes: [
      {
        update: {
          name: task.name,
          fields: {
            status: { stringValue: 'pending' },
            completedAt: { nullValue: null },
            revision: { integerValue: String(Number(task.fields.revision.integerValue) + 1) },
          },
        },
        updateMask: { fieldPaths: ['status', 'completedAt', 'revision'] },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
      },
    ],
  };
  for (const [actor, token] of [
    ['other account', b.token],
    ['unauthenticated', undefined],
  ]) {
    await step(`${actor}: direct document reads denied`, async () => {
      for (const item of [plan, task, revision, slot]) {
        const response = await request(`https://firestore.googleapis.com/v1/${item.name}`, {
          token,
        });
        check(response.status === 403);
      }
    });
    await step(`${actor}: collection queries denied`, async () => {
      for (const path of [
        `users/${a.uid}/weeklyItems`,
        `users/${a.uid}/tasks`,
        `${task.name.slice(root.length + 1)}/revisions`,
      ]) {
        const response = await request(`${apiRoot}/${path}`, { token });
        check(response.status === 403);
      }
    });
    await step(`${actor}: valid task update denied`, async () => {
      const response = await request(`${apiRoot}:commit`, {
        token,
        method: 'POST',
        body: JSON.stringify(validUpdate),
      });
      check(response.status === 403);
    });
  }
  await step('owner data unchanged and fresh session reads persisted data', async () => {
    const fresh = await browser.newContext();
    const second = await fresh.newPage();
    await login(second, a);
    await ready(second);
    await second.getByRole('button', { name: '오늘 작업', exact: true }).click();
    await expect(
      second.getByRole('checkbox', { name: `${edited} 완료`, exact: true }),
    ).toBeChecked();
    const response = await request(`https://firestore.googleapis.com/v1/${task.name}`, {
      token: a.token,
    });
    check(response.ok);
    const current = await response.json();
    check(isDeepStrictEqual(current.fields, task.fields));
    await fresh.close();
  });
  await step('same valid update accepted for owner', async () => {
    const response = await request(`${apiRoot}:commit`, {
      token: a.token,
      method: 'POST',
      body: JSON.stringify(validUpdate),
    });
    check(response.ok);
    const saved = await request(`https://firestore.googleapis.com/v1/${task.name}`, {
      token: a.token,
    });
    check(saved.ok);
    check((await saved.json()).fields.status.stringValue === 'pending');
  });
  let liveContext, peerContext, live, peer;
  await step('concurrent same-account sessions ready', async () => {
    await context.close();
    liveContext = await browser.newContext();
    peerContext = await browser.newContext();
    live = await liveContext.newPage();
    peer = await peerContext.newPage();
    await login(live, a);
    await ready(live);
    await login(peer, a);
    await ready(peer);
    for (const current of [live, peer])
      await current.getByRole('button', { name: '오늘 작업', exact: true }).click();
  });
  await step('empty input validation on deployed UI', async () => {
    await live.getByRole('button', { name: '오늘 작업 추가', exact: true }).click();
    await expect(live.getByRole('alert')).toContainText('내용을 입력해 주세요');
    await expect(live.getByRole('textbox', { name: '오늘 작업 내용' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await expect(live.getByRole('button', { name: '다시 시도', exact: true })).toHaveCount(0);
    await live.getByRole('button', { name: '주간 계획', exact: true }).click();
    await live.getByRole('button', { name: '오늘 작업', exact: true }).click();
  });
  const mine = '충돌해도 보존할 입력';
  const theirs = '다른 세션에서 먼저 저장한 작업';
  const merged = '최신 기록 확인 후 다시 저장한 작업';
  const retried = '오프라인 실패 후 재시도로 저장한 작업';
  await step('first live session keeps a draft while editing', async () => {
    await live.getByRole('button', { name: `${edited} 수정`, exact: true }).click();
    await live.getByRole('textbox', { name: '작업 수정 내용' }).fill(mine);
  });
  await step('peer live session saves a newer cloud value', async () => {
    await peer.getByRole('button', { name: `${edited} 수정`, exact: true }).click();
    await peer.getByRole('textbox', { name: '작업 수정 내용' }).fill(theirs);
    await peer.getByRole('button', { name: '작업 수정 저장', exact: true }).click();
    await expect(peer.locator('.task-text')).toContainText(theirs);
  });
  await step('first live session preserves its draft after the peer save', async () => {
    await expect(live.getByRole('textbox', { name: '작업 수정 내용' })).toHaveValue(mine);
  });
  await step('deployed stale edit preserves draft and shows latest cloud value', async () => {
    await live.getByRole('button', { name: '작업 수정 저장', exact: true }).click();
    await expect(live.getByRole('alert')).toContainText('다른 기기에서 먼저 수정했어요');
    await expect(live.getByRole('alert')).toContainText(theirs);
    await expect(live.getByRole('textbox', { name: '작업 수정 내용' })).toHaveValue(mine);
  });
  await step('deployed conflict rebase saves and synchronizes', async () => {
    await live.getByRole('button', { name: '최신 기록에서 다시 수정', exact: true }).click();
    await expect(live.getByRole('textbox', { name: '작업 수정 내용' })).toHaveValue(theirs);
    await live.getByRole('textbox', { name: '작업 수정 내용' }).fill(merged);
    await live.getByRole('button', { name: '작업 수정 저장', exact: true }).click();
    await expect(peer.locator('.task-text')).toContainText(merged);
    await ready(live);
  });
  await step('deployed offline save failure preserves the draft', async () => {
    await live.getByRole('button', { name: `${merged} 수정`, exact: true }).click();
    await live.getByRole('textbox', { name: '작업 수정 내용' }).fill(retried);
    await liveContext.setOffline(true);
    try {
      await live.getByRole('button', { name: '작업 수정 저장', exact: true }).click();
      await expect(live.getByRole('alert')).toContainText('저장하지 못했어요', {
        timeout: 35000,
      });
      await expect(live.getByRole('textbox', { name: '작업 수정 내용' })).toHaveValue(retried);
    } finally {
      await liveContext.setOffline(false);
    }
  });
  await step('deployed retry after reconnect saves and synchronizes', async () => {
    await live.getByRole('button', { name: '다시 시도', exact: true }).click();
    await expect(live.locator('.task-text')).toContainText(retried);
    await expect(peer.locator('.task-text')).toContainText(retried);
    await expect(
      live.getByRole('checkbox', { name: `${retried} 완료`, exact: true }),
    ).not.toBeChecked();
    await ready(live);
  });
  await step('deployed plan archive preserves linked work and removes its option', async () => {
    await live.getByRole('button', { name: '주간 계획', exact: true }).click();
    await live.getByRole('button', { name: `${title} 보관`, exact: true }).click();
    await expect(live.getByRole('heading', { name: title, exact: true })).toHaveCount(0);
    await live.getByRole('button', { name: '오늘 작업', exact: true }).click();
    await expect(live.locator('.task-text')).toContainText(retried);
    await expect(live.getByRole('combobox', { name: '연결할 계획' }).locator('option')).toHaveCount(
      1,
    );
  });
  await step('deployed task archive is read only and preserves all history', async () => {
    await live.getByRole('checkbox', { name: `${retried} 완료`, exact: true }).click();
    await expect(
      live.getByRole('checkbox', { name: `${retried} 완료`, exact: true }),
    ).toBeChecked();
    await live.getByRole('button', { name: `${retried} 보관`, exact: true }).click();
    await expect(live.locator('.task-text')).toHaveCount(0);
    await live.getByRole('button', { name: '보관함', exact: true }).click();
    await live.getByRole('tab', { name: /일일/ }).click();
    await expect(live.locator('.task-text')).toContainText(retried);
    await expect(live.getByRole('checkbox')).toHaveCount(0);
    await expect(live.getByRole('button', { name: `${retried} 수정`, exact: true })).toHaveCount(0);
    await live.locator('.task-text').click();
    await expect(live.locator('.history-list>li')).toHaveCount(4);
    await live.getByRole('button', { name: '닫기', exact: true }).click();
  });
  await step('real rules reject owner mutation of archived task without changing it', async () => {
    const read = () =>
      request(`https://firestore.googleapis.com/v1/${task.name}`, { token: a.token });
    const before = await read();
    check(before.ok);
    const archived = await before.json();
    check(Boolean(archived.fields.archivedAt.timestampValue));
    check(archived.fields.status.stringValue === 'completed');
    // Reuse the exact pending/null write shape already accepted for this owner's active task.
    const forbidden = structuredClone(validUpdate);
    forbidden.writes[0].update.fields.revision = {
      integerValue: String(Number(archived.fields.revision.integerValue) + 1),
    };
    const response = await request(`${apiRoot}:commit`, {
      token: a.token,
      method: 'POST',
      body: JSON.stringify(forbidden),
    });
    check(response.status === 403);
    const after = await read();
    check(after.ok && isDeepStrictEqual((await after.json()).fields, archived.fields));
  });
  for (const [width, height] of [
    [320, 480],
    [390, 844],
    [820, 1180],
    [1280, 900],
  ]) {
    await step(`deployed calendar ${width}x${height} targets and accessibility`, async () => {
      await live.setViewportSize({ width, height });
      await live.getByRole('button', { name: '주간 계획', exact: true }).click();
      await live.getByRole('button', { name: '주 선택', exact: true }).click();
      const dialog = live.getByRole('dialog', { name: '주 선택' });
      const targets = await dialog.locator('.calendar-grid > button').evaluateAll((buttons) =>
        buttons.map((button) => {
          const bounds = button.getBoundingClientRect();
          return { width: bounds.width, height: bounds.height };
        }),
      );
      check(
        targets.length === 42 && targets.every((item) => item.width >= 44 && item.height >= 44),
      );
      check(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth));
      check(await live.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const bounds = await dialog.boundingBox();
      if (width <= 640)
        check(bounds.width === width && Math.abs(bounds.y + bounds.height - height) <= 1);
      else check(bounds.width <= 680 && Math.abs(bounds.x + bounds.width / 2 - width / 2) <= 1);
      if (height === 480)
        check(await dialog.evaluate((element) => element.scrollHeight > element.clientHeight));
      const axe = await new AxeBuilder({ page: live }).include('.calendar-modal').analyze();
      check(axe.violations.length === 0);
      await live.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
    });
  }
  await liveContext.close();
  await peerContext.close();
} catch (error) {
  failed = true;
  const raw = error instanceof Error ? error.message : 'Unknown verification failure';
  let summary = [raw.split('\n')[0], raw.match(/waiting for ([^\n]+)/)?.[1]].filter(Boolean).join(' · ');
  for (const value of [
    settings.VITE_FIREBASE_API_KEY,
    access.access_token,
    ...fixtures.flatMap((fixture) => [fixture.email, fixture.password, fixture.token, fixture.uid]),
  ]) {
    if (value) summary = summary.split(value).join('[redacted]');
  }
  results.push({ check: stage, status: 'failed', diagnostic: summary.slice(0, 1000) });
  console.error(`FAIL ${stage}; ${summary.slice(0, 1000)}`);
} finally {
  // Close listeners before deleting fixtures so they cannot recreate or retain data.
  if (browser)
    await browser.close().catch(() => {
      failed = true;
    });
  if (server) await new Promise((resolve) => server.httpServer.close(resolve));
  for (let index = 0; index < fixtures.length; index++) {
    try {
      await step(`cleanup temporary account ${index + 1} and documents`, () =>
        cleanup(fixtures[index]),
      );
    } catch {
      failed = true;
      results.push({
        check: `cleanup temporary account ${index + 1} and documents`,
        status: 'failed',
      });
      console.error('FAIL fixture cleanup; inspect the console before rerunning.');
    }
  }
  await mkdir('output/test-results', { recursive: true });
  await writeFile(
    `output/test-results/${jcloud ? 'cloud-jcloud' : 'cloud'}.json`,
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        project,
        frontend: frontendUrl,
        backend: 'real Firebase Authentication and Firestore',
        status: failed ? 'failed' : 'passed',
        results,
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );
}
process.exitCode = failed ? 1 : 0;
