import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
// These addresses are deliberately fixed. This script never seeds a cloud project.
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
const projectId = 'demo-weekly-workspace';
initializeApp({ projectId });
const db = getFirestore();
const date = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date());
const addDays = (date, n) => {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const monday = addDays(date, -(new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7);
const stamp = Timestamp.now();
for (const email of ['student@example.com', 'other@example.com']) {
  const body = { email, password: 'Study1234!', returnSecureToken: true };
  let res = await fetch(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key',
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
  );
  let account = await res.json();
  if (account.error?.message === 'EMAIL_EXISTS') {
    res = await fetch(
      'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-api-key',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
    account = await res.json();
  }
  if (!account.localId) throw new Error(JSON.stringify(account.error));
  if (email !== 'student@example.com') continue;
  const root = db.collection('users').doc(account.localId);
  // Idempotent: never overwrite a user's existing emulator sample edits.
  if (!(await root.collection('tasks').doc('sample-1').get()).exists) {
    const batch = db.batch();
    const plans = [
      [
        'study',
        '초급프로젝트 완성하기',
        '기능을 작은 단위로 나누고, 구현한 흐름을 직접 검증한다.',
        'orange',
      ],
      [
        'reading',
        '읽고 정리하는 습관',
        '매일 20분 읽고, 기억에 남은 문장을 나의 말로 정리한다.',
        'teal',
      ],
      ['life', '여유 있는 일주일', '완벽하게 끝내기보다 꾸준히 이어가는 데 집중한다.', 'plum'],
    ];
    for (const [id, title, solution, colorKey] of plans) {
      batch.set(root.collection('weeklyItems').doc(id), {
        weekStart: monday,
        title,
        solution,
        colorKey,
        revision: 0,
        archivedAt: null,
        createdAt: stamp,
        updatedAt: stamp,
      });
      batch.set(root.collection('weeks').doc(monday).collection('colors').doc(colorKey), {
        itemId: id,
      });
    }
    const tasks = [
      [
        'sample-1',
        date,
        'study',
        '초급프로젝트 완성하기',
        '기능명세서를 읽고 구현할 흐름 정리하기',
        'completed',
        0,
      ],
      [
        'sample-2',
        date,
        'study',
        '초급프로젝트 완성하기',
        'Firebase 인증과 사용자별 데이터 저장 연결하기',
        'pending',
        2,
      ],
      [
        'sample-3',
        date,
        'reading',
        '읽고 정리하는 습관',
        '책 20분 읽고 중요한 내용 세 줄로 정리하기',
        'pending',
        0,
      ],
      ['sample-4', date, null, null, '저녁에 가볍게 산책하기', 'pending', 0],
      [
        'past-1',
        addDays(date, -3),
        'study',
        '초급프로젝트 완성하기',
        '주간 계획과 일일 작업의 관계를 설계하기',
        'completed',
        0,
      ],
    ];
    for (const [
      id,
      taskDate,
      weeklyItemId,
      weeklyTitleSnapshot,
      text,
      status,
      historyCount,
    ] of tasks)
      batch.set(root.collection('tasks').doc(id), {
        date: taskDate,
        weeklyItemId,
        weeklyTitleSnapshot,
        text,
        status,
        historyCount,
        revision: historyCount,
        completedAt: status === 'completed' ? stamp : null,
        archivedAt: null,
        createdAt: stamp,
        updatedAt: stamp,
      });
    batch.set(root.collection('tasks').doc('sample-2').collection('revisions').doc('0'), {
      text: 'Firebase 연결 방법 확인하기',
      previousRevision: 0,
      replacedAt: Timestamp.fromMillis(Date.now() - 120000),
    });
    batch.set(root.collection('tasks').doc('sample-2').collection('revisions').doc('1'), {
      text: '이메일과 비밀번호를 사용해 로그인하고, 사용자마다 자신의 데이터만 읽고 쓸 수 있도록 인증 상태와 Firestore Security Rules를 함께 연결한다. 다른 계정으로 접근했을 때 요청이 거절되는지도 실제로 확인한다.',
      previousRevision: 1,
      replacedAt: Timestamp.fromMillis(Date.now() - 60000),
    });
    await batch.commit();
  }
}
console.log(
  'Emulator ready. student@example.com / Study1234! (other@example.com is an empty second account).',
);
