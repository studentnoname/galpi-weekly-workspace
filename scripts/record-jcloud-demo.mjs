/** Record only the approved JCloud app using a disposable fixture; never records grading credentials. */
import {randomUUID,randomBytes} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {mkdir,writeFile} from 'node:fs/promises';
import {loadEnv} from 'vite';
import {chromium,expect} from '@playwright/test';
import {getGlobalDefaultAccount,getAccessToken} from 'firebase-tools/lib/auth.js';
const project='galpi-weekly-20261116';
if(process.argv[2]!=='--project'||process.argv[3]!==project)throw new Error('Explicit approved project required');
const frontendUrl='http://s.jedutools.io:21145/';
const settings=loadEnv('production',process.cwd(),'VITE_');
if(settings.VITE_FIREBASE_PROJECT_ID!==project||settings.VITE_USE_EMULATORS!=='false')throw new Error('Wrong production project');
const account=getGlobalDefaultAccount();if(!account)throw new Error('Existing Firebase login required');
const access=await getAccessToken(account.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform','https://www.googleapis.com/auth/firebase']);
const adminHeaders={Authorization:`Bearer ${access.access_token}`};
const root=`projects/${project}/databases/(default)/documents`,apiRoot=`https://firestore.googleapis.com/v1/${root}`;
const fixtures=[],results=[];let browser,context,page,rawVideo,failed=false,stage='setup';
function check(value){if(!value)throw new Error('Check failed');}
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

async function caption(title, detail) {
  await page.evaluate(({title,detail,url}) => {
    let panel=document.getElementById('submission-demo-caption');
    if(!panel){
      panel=document.createElement('aside');panel.id='submission-demo-caption';
      panel.style.cssText='position:fixed;bottom:16px;left:120px;right:32px;z-index:2147483647;background:#101b35f5;color:white;border-left:5px solid #7ea2ff;padding:15px 22px;font-family:"IBM Plex Sans KR",sans-serif;box-shadow:0 8px 30px #0003;pointer-events:none;border-radius:8px';
      document.body.append(panel);
    }
    panel.replaceChildren();
    for(const [text,size,color] of [[`실제 JCloud · ${url} · 자동 조작 녹화`,12,'#bccceb'],[title,22,'white'],[detail,16,'#e2e9fa']]){
      const line=document.createElement('div');line.textContent=text;line.style.cssText=`font-size:${size}px;color:${color};line-height:1.7`;panel.append(line);
    }
  },{title,detail,url:frontendUrl});
}
const hold=(seconds)=>page.waitForTimeout(seconds*1000);
async function scene(name,operation){stage=name;await operation();results.push({check:name,status:'passed'});console.log(`PASS ${name}`);}
try {
  await mkdir('output/video/raw',{recursive:true});
  const fixture=await createFixture();
  browser=await chromium.launch({headless:true,ignoreDefaultArgs:['--hide-scrollbars']});
  context=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:'output/video/raw',size:{width:1280,height:800}}});
  page=await context.newPage();page.setDefaultTimeout(30000);rawVideo=page.video();
  const title='초급프로젝트 제출 준비',original='주간 계획에 연결한 오늘 작업',edited='검증 결과를 확인하고 오늘 작업 수정';
  await scene('JCloud connection and email login',async()=>{
    const response=await page.goto(frontendUrl);check(response.status()===200);
    await caption('갈피 | 주간 계획과 일일 작업 관리','실제 배포 앱에서 로그인부터 저장·이력·예외 처리까지 시연합니다.');await hold(7);
    try {await page.getByRole('textbox',{name:'이메일',exact:true}).fill(fixture.email);await page.getByLabel('비밀번호',{exact:true}).fill(fixture.password);}catch{throw new Error('Credential entry failed');}
    await caption('01  이메일·비밀번호 로그인','시연 전용 임시 계정입니다. 녹화 후 계정과 예시 데이터를 정리합니다.');await hold(4);
    await page.getByRole('button',{name:'로그인',exact:true}).click();await ready(page);await hold(5);
  });
  await scene('weekly plan creation',async()=>{
    await caption('02  주간 계획 등록','이번 주의 제목과 해결 방법을 작성하면 중복 없는 6색 중 하나를 배정합니다.');
    await page.getByRole('button',{name:'할 일 추가',exact:true}).first().click();
    await page.getByRole('textbox',{name:'할 일 제목',exact:true}).fill(title);
    await page.getByRole('textbox',{name:'해결 방법',exact:true}).fill('요구사항을 확인하고 기능·예외·저장 결과를 검증한다');await hold(6);
    await page.getByRole('button',{name:'주간 계획 저장',exact:true}).click();await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible();await hold(5);
  });
  await scene('daily task creation and completion',async()=>{
    await page.getByRole('button',{name:'오늘 작업',exact:true}).click();
    await caption('03  오늘 작업 작성과 완료','주간 계획 연결은 선택 사항입니다. 직접 작성한 작업을 체크해 완료합니다.');
    await page.getByRole('combobox',{name:'연결할 계획'}).selectOption({label:title});
    await page.getByRole('textbox',{name:'오늘 작업 내용'}).fill(original);await hold(4);
    await page.getByRole('button',{name:'오늘 작업 추가',exact:true}).click();
    await expect(page.getByRole('checkbox',{name:`${original} 완료`,exact:true})).toBeVisible();await hold(4);
    await page.getByRole('checkbox',{name:`${original} 완료`,exact:true}).click();await expect(page.getByRole('checkbox',{name:`${original} 완료`,exact:true})).toBeChecked();await ready(page);await hold(5);
  });
  await scene('edit preserves completion and history',async()=>{
    await caption('04  완료 상태를 유지하는 본문 수정','본문을 바꿔도 완료 체크는 유지됩니다. 이전 본문은 변경 이력으로 보존합니다.');
    await page.getByRole('button',{name:`${original} 수정`,exact:true}).click();await page.getByRole('textbox',{name:'작업 수정 내용'}).fill(edited);await hold(5);
    await page.getByRole('button',{name:'작업 수정 저장',exact:true}).click();await expect(page.getByRole('checkbox',{name:`${edited} 완료`,exact:true})).toBeChecked();await ready(page);await hold(5);
    await page.locator('.task-text').filter({hasText:edited}).click();await expect(page.locator('.history-list>li')).toHaveCount(1);await expect(page.locator('.history-list')).toContainText(original);
    await caption('05  변경 이력 확인','수정 시각과 변경 전·후 본문을 확인합니다. 현재 본문과 이력을 한 트랜잭션으로 저장합니다.');await hold(10);
    await page.getByRole('button',{name:'닫기',exact:true}).click();
    await page.reload();await ready(page);await expect(page.getByRole('checkbox',{name:`${edited} 완료`,exact:true})).toBeChecked();
    await caption('06  새로고침 후 저장 유지','실제 Firebase에 저장한 본문과 완료 상태가 새로고침 후에도 유지됩니다.');await hold(7);
  });
  await scene('empty input validation',async()=>{
    await page.getByRole('textbox',{name:'오늘 작업 내용'}).fill('');await page.getByRole('button',{name:'오늘 작업 추가',exact:true}).click();await expect(page.getByRole('alert')).toContainText('내용을 입력해 주세요');
    await caption('07  예외 상황 | 빈 입력 거절','공백뿐인 작업은 저장하지 않고 입력 오류를 안내합니다.');await hold(9);
  });
  let task,acceptedShape;
  await scene('positive control for archive write rejection',async()=>{
    [task]=await documents(`users/${fixture.uid}/tasks`,adminHeaders);check(Boolean(task));
    acceptedShape={writes:[{update:{name:task.name,fields:{status:{stringValue:'pending'},completedAt:{nullValue:null},revision:{integerValue:String(Number(task.fields.revision.integerValue)+1)}}},updateMask:{fieldPaths:['status','completedAt','revision']},updateTransforms:[{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}]}]};
    const accepted=await request(`${apiRoot}:commit`,{token:fixture.token,method:'POST',body:JSON.stringify(acceptedShape)});check(accepted.ok);
    await expect(page.getByRole('checkbox',{name:`${edited} 완료`,exact:true})).not.toBeChecked();
    await page.getByRole('checkbox',{name:`${edited} 완료`,exact:true}).click();await expect(page.getByRole('checkbox',{name:`${edited} 완료`,exact:true})).toBeChecked();
  });
  await scene('archive is read only and rules reject mutation',async()=>{
    await page.getByRole('button',{name:`${edited} 보관`,exact:true}).click();await expect(page.locator('.task-text')).toHaveCount(0);
    await page.getByRole('button',{name:'보관함',exact:true}).click();await page.getByRole('tab',{name:/일일/}).click();await expect(page.locator('.task-text')).toContainText(edited);
    await expect(page.getByRole('button',{name:`${edited} 수정`,exact:true})).toHaveCount(0);await expect(page.getByRole('checkbox')).toHaveCount(0);
    await caption('08  예외 상황 | 보관함은 읽기 전용','보관한 항목에는 수정·완료 버튼이 없습니다. 본문과 이력은 그대로 보존합니다.');await hold(8);
    stage='read archived task';
    const before=await request(`https://firestore.googleapis.com/v1/${task.name}`,{token:fixture.token});check(before.ok);const archived=await before.json();
    acceptedShape.writes[0].update.fields.revision={integerValue:String(Number(archived.fields.revision.integerValue)+1)};
    stage='archived owner write returns 403';
    const denied=await request(`${apiRoot}:commit`,{token:fixture.token,method:'POST',body:JSON.stringify(acceptedShape)});check(denied.status===403);
    stage='archived contents unchanged after rejection';
    const after=await request(`https://firestore.googleapis.com/v1/${task.name}`,{token:fixture.token});check(after.ok);check(isDeepStrictEqual((await after.json()).fields,archived.fields));
    await caption('서버 검증 결과 | HTTP 403 PERMISSION_DENIED','보관 전 허용된 동일 형태의 소유자 요청도 보관 후에는 거절되며 원본이 유지됩니다.');await hold(10);
  });
  await scene('one sentence architecture explanation',async()=>{
    await caption('09  구조 설명 | 역할을 나눈 저장 흐름','화면 요청은 Command → Repository → Firestore로 전달되고, State와 UID별 Rules가 변경 권한을 검사합니다.');await hold(14);
    await page.getByRole('button',{name:'로그아웃',exact:true}).click();await expect(page.getByRole('button',{name:'로그인',exact:true})).toBeVisible();
    await caption('갈피 | 실제 JCloud 시연 완료','로그인·주간 계획·오늘 작업·완료 유지·이력·예외 처리와 실제 서버 저장을 확인했습니다.');await hold(6);
  });
} catch {
  failed=true;console.error(`FAIL ${stage}; credential-bearing error details intentionally omitted`);
} finally {
  if(context)await context.close().catch(()=>{failed=true});
  if(rawVideo&&!failed)await rawVideo.saveAs('output/video/raw/galpi-jcloud-demo.webm');
  if(browser)await browser.close().catch(()=>{failed=true});
  for(const fixture of fixtures){try{await cleanup(fixture);results.push({check:'disposable account and document cleanup',status:'passed'});}catch{failed=true;console.error('FAIL fixture cleanup');}}
  await mkdir('output/test-results',{recursive:true});
  await writeFile('output/test-results/jcloud-demo.json',JSON.stringify({timestamp:new Date().toISOString(),status:failed?'failed':'passed',frontend:frontendUrl,backend:'real Firebase Authentication and Firestore',recording:'Playwright automatic operation with Korean captions; no voiceover; no grading credentials',results},null,2));
}
process.exitCode=failed?1:0;

