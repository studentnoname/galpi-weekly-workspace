import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowRight,
  CalendarDays,
  CalendarClock,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CloudCheck,
  CloudUpload,
  Lightbulb,
  LockKeyhole,
  LogOut,
  Mail,
  Pencil,
  Plus,
  Square,
  Sun,
  X,
} from 'lucide-react';
import {
  AddPlanCommand,
  AddTaskCommand,
  ArchivePlanCommand,
  ArchiveTaskCommand,
  CommandExecutor,
  EditPlanCommand,
  EditTaskCommand,
  ToggleTaskCommand,
} from '../application/commands';
import type { Account, WorkspaceRepository } from '../application/ports';
import { DailyWorkspaceFacade } from '../application/workspace-facade';
import { addDays, shortDate, timeLabel, todayKST, weekLabel, weekStart } from '../domain/dates';
import {
  COLORS,
  COLOR_KEYS,
  ConflictError,
  EMPTY_WORKSPACE,
  errorMessage,
  type ColorKey,
  type Revision,
  type Task,
  type WeeklyItem,
  type Workspace,
} from '../domain/model';
import { db, emulatorMode, FirebaseAuthAdapter } from '../infrastructure/firebase';
import { FirestoreWorkspaceRepository } from '../infrastructure/firestore-repository';
import { LoggingRepository } from '../infrastructure/logging-repository';
import {
  Brand,
  CalendarPicker,
  CollapsibleBody,
  Failure,
  IconButton,
  Modal,
  Skeleton,
} from './components';
const auth = new FirebaseAuthAdapter(),
  executor = new CommandExecutor(),
  facade = new DailyWorkspaceFacade();
type Page = 'today' | 'weekly' | 'archive';
export function App() {
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  useEffect(() => auth.subscribe(setAccount), []);
  if (account === undefined)
    return (
      <div className="boot">
        <Brand large />
        <Skeleton />
      </div>
    );
  return account ? <WorkspaceApp key={account.uid} account={account} /> : <Login />;
}
function Login() {
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(null);
  const login = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await auth.signIn(email, password);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="login-layout">
      <section className="login-intro">
        <Brand large />
        <div className="login-message">
          <p className="login-kicker mono">WEEKLY PLANS / DAILY STEPS</p>
          <h1>
            한 주의 계획,
            <br />
            오늘의 한 걸음<span>.</span>
          </h1>
          <div className="bookmark-art" aria-hidden="true">
            <div />
            <div />
            <div />
          </div>
        </div>
        <p className="login-caption">주간 계획과 일일 작업 관리</p>
      </section>
      <section className="login-panel">
        <form className="login-form" onSubmit={login}>
          <div className="form-mark">
            <Square size={20} />
            <span className="mono">01 / SIGN IN</span>
          </div>
          <h2>나의 작업 공간으로</h2>
          <label className="login-field">
            <Mail size={19} />
            <span className="sr-only">이메일</span>
            <input
              type="email"
              name="email"
              autoComplete="username"
              placeholder="이메일"
              aria-label="이메일"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={busy}
            />
          </label>
          <label className="login-field">
            <LockKeyhole size={19} />
            <span className="sr-only">비밀번호</span>
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              placeholder="비밀번호"
              aria-label="비밀번호"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={busy}
            />
          </label>
          {error != null && (
            <p className="login-error" role="alert">
              <AlertCircle size={18} />
              {errorMessage(error)}
            </p>
          )}
          <div className="login-submit">
            <span className="mono">{emulatorMode ? 'LOCAL TEST' : 'PRIVATE WORKSPACE'}</span>
            <button
              className="icon-button primary login-arrow"
              type="submit"
              title="로그인"
              aria-label="로그인"
              disabled={busy}
            >
              {busy ? <span className="spinner" /> : <ArrowRight size={25} />}
              <span className="tooltip" aria-hidden="true">
                로그인
              </span>
            </button>
          </div>
        </form>
        <span className="login-foot mono">A LITTLE MORE CLEAR. EVERY DAY.</span>
      </section>
    </main>
  );
}
function WorkspaceApp({ account }: { account: Account }) {
  const repository = useMemo(
    () => new LoggingRepository(new FirestoreWorkspaceRepository(db, account.uid)),
    [account.uid],
  );
  const [data, setData] = useState<Workspace>(EMPTY_WORKSPACE),
    [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null),
    [reload, setReload] = useState(0);
  const [today, setToday] = useState(todayKST),
    [selectedDate, setSelectedDate] = useState(today);
  const [page, setPage] = useState<Page>('weekly'),
    [historyId, setHistoryId] = useState<string | null>(null);
  const [showCalendar, setShowCalendar] = useState(false),
    [showAddPlan, setShowAddPlan] = useState(false);
  const [showSolution, setShowSolution] = useState(false),
    [showPast, setShowPast] = useState(false);
  const [archiveTab, setArchiveTab] = useState<'weekly' | 'daily'>('weekly');
  const [globalError, setGlobalError] = useState<unknown>(null);
  const initialized = useRef(false);
  useEffect(() => {
    const interval = window.setInterval(() => setToday(todayKST()), 15000);
    const visibility = () => setToday(todayKST());
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    const watchdog = window.setTimeout(() => {
      setLoadError(new Error('Initial server connection timed out'));
      setLoading(false);
    }, 10000);
    const stop = repository.watch(
      (snapshot) => {
        // Never briefly route from an incomplete local cache before server data arrives.
        if (!initialized.current && snapshot.pending) return;
        window.clearTimeout(watchdog);
        setData(snapshot);
        setLoading(false);
        setLoadError(null);
        if (!initialized.current) {
          const model = facade.compose(snapshot, todayKST(), todayKST());
          setPage(model.initialPage);
          setShowSolution(model.todayTasks.length === 0);
          initialized.current = true;
        }
      },
      (error) => {
        window.clearTimeout(watchdog);
        setLoadError(error);
        setLoading(false);
      },
    );
    return () => {
      window.clearTimeout(watchdog);
      stop();
    };
  }, [repository, reload]);
  const view = facade.compose(data, today, selectedDate);
  useEffect(() => {
    if (!view.todayTasks.length) setShowSolution(true);
  }, [today, view.todayTasks.length]);
  const activeHistory = data.tasks.find((t) => t.id === historyId);
  const signOut = async () => {
    try {
      await auth.signOut();
    } catch (e) {
      setGlobalError(e);
    }
  };
  const navigate = (target: Page) => {
    setPage(target);
    setShowAddPlan(false);
    setGlobalError(null);
  };
  const weekday = new Intl.DateTimeFormat('ko-KR', { weekday: 'long', timeZone: 'UTC' }).format(
    new Date(`${today}T00:00:00Z`),
  );
  return (
    <div className="app-layout">
      <a className="skip-link" href="#content">
        본문으로 이동
      </a>
      <aside className="sidebar">
        <Brand />
        <nav aria-label="주 메뉴">
          <IconButton
            icon={Sun}
            label="오늘 작업"
            aria-current={page === 'today' ? 'page' : undefined}
            className={page === 'today' ? 'nav-active' : ''}
            onClick={() => navigate('today')}
          />
          <IconButton
            icon={CalendarDays}
            label="주간 계획"
            aria-current={page === 'weekly' ? 'page' : undefined}
            className={page === 'weekly' ? 'nav-active' : ''}
            onClick={() => navigate('weekly')}
          />
          <IconButton
            icon={Archive}
            label="보관함"
            aria-current={page === 'archive' ? 'page' : undefined}
            className={page === 'archive' ? 'nav-active' : ''}
            onClick={() => navigate('archive')}
          />
          <IconButton icon={LogOut} label="로그아웃" onClick={signOut} />
        </nav>
        <div className="sidebar-line" />
        <span className="sidebar-year mono">{today.slice(0, 4)}</span>
      </aside>
      <div className="workspace-shell">
        <header className="topbar">
          <span className="topbar-title">
            {page === 'today' ? '오늘 작업' : page === 'weekly' ? '주간 계획' : '보관함'}
          </span>
          <div className="topbar-account">
            <span>{account.email}</span>
            <span className="account-dot" />
          </div>
        </header>
        <main id="content" className="workspace">
          <div className="page-heading">
            <div className="heading-label mono">
              {page === 'archive' ? 'ARCHIVE' : `${today.slice(0, 4)} / ${today.slice(5, 7)}`}
            </div>
            {page === 'today' ? (
              <div className="date-heading">
                <h1>{shortDate(today)}</h1>
                <span>{weekday}</span>
                <div className="heading-tools">
                  <IconButton
                    icon={Lightbulb}
                    label="이번 주 해결 방법"
                    aria-expanded={showSolution}
                    className={showSolution ? 'tool-active' : ''}
                    onClick={() => setShowSolution(!showSolution)}
                  />
                  <IconButton
                    icon={CalendarClock}
                    label="최근 과거 작업"
                    aria-expanded={showPast}
                    className={showPast ? 'tool-active' : ''}
                    onClick={() => setShowPast(!showPast)}
                  />
                  <IconButton
                    icon={data.pending ? CloudUpload : CloudCheck}
                    label={
                      data.pending
                        ? '연결 확인 중'
                        : data.savedAt
                          ? `모든 기기에 저장됨 · ${timeLabel(data.savedAt)}`
                          : '모든 기기에 저장됨'
                    }
                    disabled={loading}
                    className="sync-icon"
                  />
                </div>
              </div>
            ) : page === 'weekly' ? (
              <div className="week-heading">
                <IconButton
                  icon={CalendarDays}
                  label="주 선택"
                  className="large-calendar"
                  onClick={() => setShowCalendar(true)}
                />
                <div>
                  <h1 className="week-title mono">
                    {shortDate(view.selected.start)}
                    <span>—</span>
                    {shortDate(view.selected.end)}
                  </h1>
                  <p>{weekLabel(view.selected.start)}</p>
                </div>
                <div className="heading-tools">
                  <IconButton
                    icon={ChevronLeft}
                    label="이전 주"
                    onClick={() => setSelectedDate(addDays(selectedDate, -7))}
                  />
                  <IconButton
                    icon={ChevronRight}
                    label="다음 주"
                    onClick={() => setSelectedDate(addDays(selectedDate, 7))}
                  />
                  <IconButton
                    icon={Plus}
                    label="할 일 추가"
                    className="primary"
                    disabled={view.selectedPlans.length >= 6 || loading}
                    onClick={() => setShowAddPlan(true)}
                  />
                </div>
              </div>
            ) : (
              <div className="archive-heading">
                <h1>보관함</h1>
                <LockKeyhole size={25} aria-label="읽기 전용" />
              </div>
            )}
          </div>
          {globalError != null && <Failure error={globalError} onRetry={signOut} />}
          {loadError ? (
            <div className="load-error" role="alert">
              <AlertCircle />
              <p>기록을 불러오지 못했어요. 연결 상태를 확인해 주세요.</p>
              <button className="text-button" onClick={() => setReload((value) => value + 1)}>
                다시 시도
              </button>
            </div>
          ) : loading ? (
            <Skeleton />
          ) : (
            <>
              {page === 'today' && (
                <>
                  <div className="week-strip" aria-label="이번 주">
                    <span className="strip-label mono">{weekLabel(view.current.start)}</span>
                    {Array.from({ length: 7 }, (_, i) => {
                      const date = addDays(view.current.start, i),
                        isToday = date === today;
                      return (
                        <div
                          key={date}
                          className={`week-day ${isToday ? 'is-today' : ''}`}
                          aria-current={isToday ? 'date' : undefined}
                        >
                          <span>{['월', '화', '수', '목', '금', '토', '일'][i]}</span>
                          <span className="mono">{date.slice(8)}</span>
                          {isToday && (
                            <small className="mono">
                              {view.todayTasks.filter((t) => t.status === 'completed').length}/
                              {view.todayTasks.length}
                            </small>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {(showSolution || showPast) && (
                    <div className="reference-panels">
                      {showSolution && (
                        <section className="reference-panel">
                          <div className="section-title">
                            <Lightbulb size={17} />
                            <h2>이번 주 해결 방법</h2>
                            <span className="mono">
                              {String(view.currentPlans.length).padStart(2, '0')}
                            </span>
                          </div>
                          {view.currentPlans.length ? (
                            view.currentPlans.map((plan) => (
                              <div key={plan.id} className="solution-line">
                                <span
                                  className="color-marker"
                                  style={{ color: COLORS[plan.colorKey].hex }}
                                >
                                  ■
                                </span>
                                <div>
                                  <h3>{plan.title}</h3>
                                  <p>{plan.solution}</p>
                                </div>
                              </div>
                            ))
                          ) : (
                            <p className="muted empty-small">아직 계획이 없습니다</p>
                          )}
                        </section>
                      )}
                      {showPast && (
                        <section className="reference-panel">
                          <div className="section-title">
                            <CalendarClock size={17} />
                            <h2>최근 과거 작업</h2>
                          </div>
                          {view.previous ? (
                            <>
                              <div className="past-date mono">
                                {view.previous.date} <span>({view.previous.days}일 전)</span>
                              </div>
                              {view.previous.tasks.map((task) => (
                                <div key={task.id} className="past-task">
                                  <span
                                    role="img"
                                    aria-label={task.status === 'completed' ? '완료' : '미완료'}
                                  >
                                    {task.status === 'completed' ? (
                                      <CheckCheck size={18} />
                                    ) : (
                                      <Square size={16} />
                                    )}
                                  </span>
                                  <p className={task.status === 'completed' ? 'done' : ''}>
                                    {task.text}
                                  </p>
                                </div>
                              ))}
                            </>
                          ) : (
                            <p className="muted empty-small">이전 기록이 없어요</p>
                          )}
                        </section>
                      )}
                    </div>
                  )}
                  <TaskComposer
                    key={today}
                    today={today}
                    plans={view.currentPlans}
                    repository={repository}
                  />
                  <div className="task-groups">
                    {renderGroups(view.todayTasks, data.plans, repository, setHistoryId)}
                    {!view.todayTasks.length && (
                      <div className="empty-state">
                        <Sun size={34} strokeWidth={1.2} />
                        <p>아직 오늘 작업이 없어요</p>
                      </div>
                    )}
                  </div>
                </>
              )}
              {page === 'weekly' && (
                <>
                  {showAddPlan && (
                    <PlanComposer
                      key={view.selected.start}
                      start={view.selected.start}
                      repository={repository}
                      onClose={() => setShowAddPlan(false)}
                    />
                  )}
                  {view.selectedPlans.length ? (
                    <div className="plans-list">
                      {view.selectedPlans.map((plan, index) => (
                        <PlanRow
                          key={plan.id}
                          plan={plan}
                          index={index}
                          peers={view.selectedPlans}
                          repository={repository}
                        />
                      ))}
                    </div>
                  ) : (
                    !showAddPlan && (
                      <div className="empty-state weekly-empty">
                        <CalendarDays size={42} strokeWidth={1.2} />
                        <p>아직 계획이 없습니다</p>
                        <button className="outline-button" onClick={() => setShowAddPlan(true)}>
                          <Plus size={18} />할 일 추가
                        </button>
                      </div>
                    )
                  )}
                  {view.selectedPlans.length === 6 && (
                    <p className="capacity-note" role="status">
                      이번 주의 6색을 모두 사용했어요. 계획을 보관하면 새로 추가할 수 있어요.
                    </p>
                  )}
                </>
              )}
              {page === 'archive' && (
                <>
                  <div className="archive-tabs" role="tablist" aria-label="보관 종류">
                    <button
                      role="tab"
                      aria-selected={archiveTab === 'weekly'}
                      aria-controls="archive-panel"
                      id="weekly-tab"
                      onClick={() => setArchiveTab('weekly')}
                    >
                      주간 <span className="mono">{view.archivedPlans.length}</span>
                    </button>
                    <button
                      role="tab"
                      aria-selected={archiveTab === 'daily'}
                      aria-controls="archive-panel"
                      id="daily-tab"
                      onClick={() => setArchiveTab('daily')}
                    >
                      일일 <span className="mono">{view.archivedTasks.length}</span>
                    </button>
                  </div>
                  <section
                    role="tabpanel"
                    id="archive-panel"
                    aria-labelledby={archiveTab === 'weekly' ? 'weekly-tab' : 'daily-tab'}
                  >
                    {archiveTab === 'weekly'
                      ? view.archivedPlans.map((plan) => (
                          <div key={plan.id} className="archived-plan">
                            <span
                              className="color-marker"
                              style={{ color: COLORS[plan.colorKey].hex }}
                            >
                              ■
                            </span>
                            <div>
                              <h2>{plan.title}</h2>
                              <p>{plan.solution}</p>
                              <small className="mono">
                                {plan.weekStart} / {weekLabel(plan.weekStart)}
                              </small>
                            </div>
                          </div>
                        ))
                      : view.archivedTasks.map((task) => (
                          <div className="archived-task" key={task.id}>
                            <small className="mono">{task.date}</small>
                            <TaskRow
                              task={task}
                              plan={data.plans.find((p) => p.id === task.weeklyItemId)}
                              repository={repository}
                              onHistory={() => setHistoryId(task.id)}
                              readonly
                            />
                          </div>
                        ))}
                    {(archiveTab === 'weekly'
                      ? !view.archivedPlans.length
                      : !view.archivedTasks.length) && (
                      <div className="empty-state">
                        <Archive size={34} strokeWidth={1.2} />
                        <p>보관한 항목이 없어요</p>
                      </div>
                    )}
                  </section>
                </>
              )}
            </>
          )}
          <footer className="workspace-footer">
            <span className="mono">
              {page === 'today'
                ? `${view.todayTasks.filter((t) => t.status === 'completed').length} / ${view.todayTasks.length}`
                : page === 'weekly'
                  ? `${String(view.selectedPlans.length).padStart(2, '0')} / 06`
                  : 'READ ONLY'}
            </span>
            <span>
              갈피<span className="footer-dot">.</span>
            </span>
          </footer>
        </main>
      </div>
      {showCalendar && (
        <CalendarPicker
          selected={selectedDate}
          onSelect={(date) => {
            setSelectedDate(date);
            setShowAddPlan(false);
          }}
          onClose={() => setShowCalendar(false)}
        />
      )}
      {activeHistory && (
        <History
          task={activeHistory}
          plan={data.plans.find((p) => p.id === activeHistory.weeklyItemId)}
          repository={repository}
          onClose={() => setHistoryId(null)}
        />
      )}
    </div>
  );
}
function renderGroups(
  tasks: Task[],
  plans: WeeklyItem[],
  repository: WorkspaceRepository,
  onHistory: (id: string) => void,
) {
  const linked = [...new Set(tasks.filter((t) => t.weeklyItemId).map((t) => t.weeklyItemId!))];
  linked.sort((a, b) => {
    const left = plans.find((p) => p.id === a),
      right = plans.find((p) => p.id === b);
    return (left?.createdAt ?? 0) - (right?.createdAt ?? 0) || a.localeCompare(b);
  });
  return [...linked, null].map((id) => {
    const group = tasks.filter((t) => t.weeklyItemId === id),
      plan = plans.find((p) => p.id === id);
    if (!group.length) return null;
    return (
      <section key={id ?? 'unlinked'} className="task-group">
        <div className="group-heading">
          <span
            className={`group-marker ${id ? '' : 'unlinked'}`}
            style={plan ? { background: COLORS[plan.colorKey].hex } : {}}
          />
          <h2>{plan?.title ?? group[0].weeklyTitleSnapshot ?? '미연결'}</h2>
          <span className="mono">{String(group.length).padStart(2, '0')}</span>
        </div>
        {group.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            plan={plan}
            repository={repository}
            onHistory={() => onHistory(task.id)}
          />
        ))}
      </section>
    );
  });
}
function TaskComposer({
  today,
  plans,
  repository,
}: {
  today: string;
  plans: WeeklyItem[];
  repository: WorkspaceRepository;
}) {
  const [text, setText] = useState(''),
    [planId, setPlanId] = useState(''),
    [error, setError] = useState<unknown>(null),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (planId && !plans.some((p) => p.id === planId)) setPlanId('');
  }, [plans, planId]);
  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await executor.run(
        new AddTaskCommand(repository, { date: today, text, weeklyItemId: planId || null }),
      );
      setText('');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="composer-wrap">
      <form
        className={`task-composer ${error ? 'input-error' : ''}`}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="plan-select">
          <span className="sr-only">연결할 계획</span>
          <select
            aria-label="연결할 계획"
            value={planId}
            onChange={(e) => setPlanId(e.target.value)}
            disabled={busy}
          >
            <option value="">미연결</option>
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.title}
              </option>
            ))}
          </select>
        </label>
        <input
          aria-label="오늘 작업 내용"
          placeholder="오늘의 한 걸음을 적어 보세요"
          maxLength={10000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={busy}
          aria-invalid={Boolean(error)}
        />
        <button
          className="icon-button primary"
          type="submit"
          aria-label="오늘 작업 추가"
          title="오늘 작업 추가"
          disabled={busy}
        >
          {busy ? <span className="spinner" /> : <Plus size={23} />}
          <span className="tooltip" aria-hidden="true">
            오늘 작업 추가
          </span>
        </button>
      </form>
      <Failure error={error} onRetry={save} />
    </div>
  );
}
function TaskRow({
  task,
  plan,
  repository,
  onHistory,
  readonly = false,
}: {
  task: Task;
  plan?: WeeklyItem;
  repository: WorkspaceRepository;
  onHistory: () => void;
  readonly?: boolean;
}) {
  const [editing, setEditing] = useState<Task | null>(null),
    [text, setText] = useState('');
  const [error, setError] = useState<unknown>(null),
    [busy, setBusy] = useState(false),
    [retryAction, setRetryAction] = useState<'save' | 'toggle' | 'archive'>('save');
  const perform = async (action: 'save' | 'toggle' | 'archive') => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setRetryAction(action);
    try {
      await executor.run(
        action === 'save'
          ? new EditTaskCommand(repository, editing ?? task, text)
          : action === 'toggle'
            ? new ToggleTaskCommand(repository, task)
            : new ArchiveTaskCommand(repository, task),
      );
      setEditing(null);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const startEditing = (value = task) => {
    setText(value.text);
    setEditing(value);
    setError(null);
  };
  return (
    <div className={`task-row-wrapper ${task.status === 'completed' ? 'completed' : ''}`}>
      <div className="task-row">
        <div className="task-check">
          {readonly ? (
            <span
              role="img"
              style={{ color: plan ? COLORS[plan.colorKey].hex : undefined }}
              aria-label={task.status === 'completed' ? '완료' : '미완료'}
            >
              {task.status === 'completed' ? <CheckCheck size={21} /> : <Square size={20} />}
            </span>
          ) : (
            <input
              type="checkbox"
              aria-label={`${task.text} 완료`}
              checked={task.status === 'completed'}
              disabled={busy || Boolean(editing)}
              onChange={() => void perform('toggle')}
            />
          )}
        </div>
        {editing ? (
          <form
            className="inline-edit"
            onSubmit={(e) => {
              e.preventDefault();
              void perform('save');
            }}
          >
            <textarea
              autoFocus
              aria-label="작업 수정 내용"
              maxLength={10000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={busy}
            />
            <div className="actions">
              <button
                className="icon-button primary"
                type="submit"
                aria-label="작업 수정 저장"
                title="작업 수정 저장"
                disabled={busy}
              >
                {busy ? <span className="spinner" /> : <Check size={20} />}
                <span className="tooltip" aria-hidden="true">
                  작업 수정 저장
                </span>
              </button>
              <IconButton
                icon={X}
                label="작업 수정 취소"
                disabled={busy}
                onClick={() => {
                  setEditing(null);
                  setError(null);
                }}
              />
            </div>
          </form>
        ) : (
          <>
            <button className="task-text" onClick={onHistory} title="변경 이력 열기">
              {task.text}
              {task.historyCount > 0 && (
                <span className="history-count mono">
                  <Clock3 size={12} />
                  {task.historyCount}
                </span>
              )}
            </button>
            {!readonly && (
              <div className="row-actions">
                <IconButton
                  icon={Pencil}
                  label={`${task.text} 수정`}
                  disabled={busy}
                  onClick={() => startEditing()}
                />
                <IconButton
                  icon={Archive}
                  label={`${task.text} 보관`}
                  disabled={busy}
                  onClick={() => void perform('archive')}
                />
              </div>
            )}
          </>
        )}
      </div>
      <Failure
        error={error}
        input={editing ? text : task.text}
        onRetry={() => void perform(retryAction)}
        onRebase={() => {
          if (
            error instanceof ConflictError &&
            'text' in error.latest &&
            error.latest.archivedAt === null
          )
            startEditing(error.latest);
          else {
            setEditing(null);
            setError(null);
          }
        }}
      />
    </div>
  );
}
function PlanComposer({
  start,
  repository,
  onClose,
}: {
  start: string;
  repository: WorkspaceRepository;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(''),
    [solution, setSolution] = useState(''),
    [error, setError] = useState<unknown>(null),
    [busy, setBusy] = useState(false);
  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await executor.run(new AddPlanCommand(repository, { weekStart: start, title, solution }));
      onClose();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="plan-composer">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <input
          autoFocus
          aria-label="할 일 제목"
          placeholder="이번 주에 해야 할 일"
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
          disabled={busy}
          aria-invalid={Boolean(error)}
        />
        <textarea
          aria-label="해결 방법"
          placeholder="어떤 방법으로 해결할까요?"
          value={solution}
          maxLength={10000}
          onChange={(e) => setSolution(e.target.value)}
          disabled={busy}
        />
        <div className="actions">
          <button
            type="submit"
            className="icon-button primary"
            aria-label="주간 계획 저장"
            title="주간 계획 저장"
            disabled={busy}
          >
            {busy ? <span className="spinner" /> : <Check size={20} />}
            <span className="tooltip" aria-hidden="true">
              주간 계획 저장
            </span>
          </button>
          <IconButton icon={X} label="할 일 추가 취소" onClick={onClose} disabled={busy} />
        </div>
      </form>
      <Failure error={error} onRetry={save} />
    </div>
  );
}
function PlanRow({
  plan,
  index,
  peers,
  repository,
}: {
  plan: WeeklyItem;
  index: number;
  peers: WeeklyItem[];
  repository: WorkspaceRepository;
}) {
  const [editing, setEditing] = useState<WeeklyItem | null>(null),
    [title, setTitle] = useState(''),
    [solution, setSolution] = useState('');
  const [palette, setPalette] = useState(false),
    [error, setError] = useState<unknown>(null),
    [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState<() => Promise<void>>(() => async () => {});
  const perform = async (operation: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setRetry(() => operation);
    try {
      await operation();
      setEditing(null);
      setPalette(false);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const startEditing = (value = plan) => {
    setEditing(value);
    setTitle(value.title);
    setSolution(value.solution);
    setError(null);
    setPalette(false);
  };
  const save = () =>
    perform(() =>
      executor.run(new EditPlanCommand(repository, editing ?? plan, { title, solution })),
    );
  return (
    <article
      className="plan-row"
      style={{ '--plan-color': COLORS[plan.colorKey].hex } as React.CSSProperties}
    >
      <div className="plan-color-wrap">
        <button
          className="color-button"
          type="button"
          aria-label={`${plan.title} 색상 선택`}
          title={`${plan.title} 색상 선택`}
          aria-expanded={palette}
          disabled={busy || Boolean(editing)}
          onClick={() => setPalette(!palette)}
        >
          <span className="color-square" />
          <span className="tooltip" aria-hidden="true">
            색상 선택
          </span>
        </button>
        <span className="plan-number mono">{String(index + 1).padStart(2, '0')}</span>
        {palette && (
          <div className="color-palette" role="group" aria-label="계획 색상">
            <div className="palette-heading">
              <span>색상</span>
              <IconButton icon={X} label="색상 선택 닫기" onClick={() => setPalette(false)} />
            </div>
            {COLOR_KEYS.map((key) => {
              const used = peers.some((p) => p.id !== plan.id && p.colorKey === key);
              return (
                <button
                  className={`swatch ${used ? 'used' : ''}`}
                  key={key}
                  type="button"
                  title={used ? `${COLORS[key].name} 사용 중` : COLORS[key].name}
                  aria-label={used ? `${COLORS[key].name} 사용 중` : COLORS[key].name}
                  aria-pressed={key === plan.colorKey}
                  disabled={used || busy}
                  style={{ background: COLORS[key].hex }}
                  onClick={() =>
                    void perform(() =>
                      executor.run(
                        new EditPlanCommand(repository, plan, {
                          title: plan.title,
                          solution: plan.solution,
                          colorKey: key,
                        }),
                      ),
                    )
                  }
                >
                  {key === plan.colorKey && <Check size={19} />}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className="plan-content">
        {editing ? (
          <form
            className="plan-edit"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <input
              autoFocus
              aria-label="할 일 제목 수정"
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
              disabled={busy}
            />
            <textarea
              aria-label="해결 방법 수정"
              value={solution}
              maxLength={10000}
              onChange={(e) => setSolution(e.target.value)}
              disabled={busy}
            />
            <div className="actions">
              <button
                type="submit"
                className="icon-button primary"
                aria-label="계획 수정 저장"
                title="계획 수정 저장"
                disabled={busy}
              >
                <Check size={20} />
                <span className="tooltip" aria-hidden="true">
                  계획 수정 저장
                </span>
              </button>
              <IconButton
                icon={X}
                label="계획 수정 취소"
                disabled={busy}
                onClick={() => {
                  setEditing(null);
                  setError(null);
                }}
              />
            </div>
          </form>
        ) : (
          <>
            <h2>{plan.title}</h2>
            <p>{plan.solution}</p>
          </>
        )}
        <Failure
          error={error}
          input={editing ? `${title}\n${solution}` : `${plan.title}\n${plan.solution}`}
          onRetry={() => void perform(retry)}
          onRebase={() => {
            if (
              error instanceof ConflictError &&
              'solution' in error.latest &&
              error.latest.archivedAt === null
            )
              startEditing(error.latest);
            else setError(null);
          }}
        />
      </div>
      {!editing && (
        <div className="row-actions">
          <IconButton
            icon={Pencil}
            label={`${plan.title} 수정`}
            disabled={busy}
            onClick={() => startEditing()}
          />
          <IconButton
            icon={Archive}
            label={`${plan.title} 보관`}
            disabled={busy}
            onClick={() =>
              void perform(() => executor.run(new ArchivePlanCommand(repository, plan)))
            }
          />
        </div>
      )}
    </article>
  );
}
function History({
  task,
  plan,
  repository,
  onClose,
}: {
  task: Task;
  plan?: WeeklyItem;
  repository: WorkspaceRepository;
  onClose: () => void;
}) {
  const [revisions, setRevisions] = useState<Revision[] | null>(null),
    [error, setError] = useState(false),
    [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    setError(false);
    setRevisions(null);
    repository
      .revisions(task.id)
      .then((value) => {
        if (active) setRevisions(value);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [repository, task.id, task.historyCount, reload]);
  return (
    <Modal title="작업 이력" color={plan ? COLORS[plan.colorKey].hex : undefined} onClose={onClose}>
      <div className="history-current">
        <small className="mono">
          {task.date} / r{task.revision}
        </small>
        <p>{task.text}</p>
      </div>
      {error ? (
        <div role="alert">
          <p>이력을 불러오지 못했어요</p>
          <button className="text-button" onClick={() => setReload((v) => v + 1)}>
            다시 시도
          </button>
        </div>
      ) : revisions === null ? (
        <Skeleton />
      ) : revisions.length === 0 ? (
        <div className="empty-state history-empty">
          <Clock3 size={27} />
          <p>변경 이력 없음</p>
        </div>
      ) : (
        <ol className="history-list">
          {revisions.map((revision, index) => (
            <li key={revision.id}>
              <div className="history-time mono">
                <Clock3 size={14} />
                <time>{timeLabel(revision.replacedAt)}</time>
                <span>
                  r{revision.previousRevision} → r{revision.previousRevision + 1}
                </span>
              </div>
              <div className="history-version before">
                <span>전</span>
                <CollapsibleBody text={revision.text} />
              </div>
              <div className="history-version after">
                <span>후</span>
                <CollapsibleBody text={index === 0 ? task.text : revisions[index - 1].text} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}
