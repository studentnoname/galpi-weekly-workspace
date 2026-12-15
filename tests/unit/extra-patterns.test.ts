import { describe, expect, it, vi } from 'vitest';
import { AppError, type Task } from '../../src/domain/model';
import { MemoryRepository } from '../../src/infrastructure/memory-repository';
import { LoggingRepository } from '../../src/infrastructure/logging-repository';
import {
  createAuthErrorChain,
  CredentialFallbackHandler,
  NetworkErrorHandler,
  RateLimitHandler,
} from '../../src/infrastructure/auth-error-chain';
import { MemoryRepositoryCreator } from '../../src/infrastructure/repository-factory';
import {
  AddTaskCommand,
  CommandExecutor,
  EditTaskCommand,
  GuardedCommand,
  ToggleTaskCommand,
} from '../../src/application/commands';

const current = (repo: MemoryRepository): Task => structuredClone(repo.data.tasks[0]);

describe('DP-09 Template Method: GuardedCommand', () => {
  it('runs guard → normalize → perform in a fixed order', async () => {
    const calls: string[] = [];
    class Probe extends GuardedCommand<string> {
      protected guard() {
        calls.push('guard');
      }
      protected normalize() {
        calls.push('normalize');
        return 'value';
      }
      protected async perform(input: string) {
        calls.push(`perform:${input}`);
      }
    }
    await new Probe(new MemoryRepository()).execute();
    expect(calls).toEqual(['guard', 'normalize', 'perform:value']);
  });

  it('rejects an archived task in guard without calling the repository', async () => {
    const repo = new MemoryRepository();
    await repo.addTask({ date: '2026-11-16', text: '작업', weeklyItemId: null });
    await repo.archiveTask(current(repo));
    const edit = vi.spyOn(repo, 'editTask');
    const toggle = vi.spyOn(repo, 'toggleTask');
    expect(() => new EditTaskCommand(repo, current(repo), '수정').execute()).toThrow(
      '보관한 항목은 수정할 수 없어요',
    );
    expect(() => new ToggleTaskCommand(repo, current(repo)).execute()).toThrow(AppError);
    expect(edit).not.toHaveBeenCalled();
    expect(toggle).not.toHaveBeenCalled();
  });

  it('rejects blank text in normalize and passes trimmed text to perform', async () => {
    const repo = new MemoryRepository();
    const add = vi.spyOn(repo, 'addTask');
    expect(() =>
      new AddTaskCommand(repo, { date: '2026-11-16', text: ' \n ', weeklyItemId: null }).execute(),
    ).toThrow('내용을 입력해 주세요');
    expect(add).not.toHaveBeenCalled();
    await new AddTaskCommand(repo, {
      date: '2026-11-16',
      text: '  작업  ',
      weeklyItemId: null,
    }).execute();
    expect(add).toHaveBeenCalledWith({ date: '2026-11-16', text: '작업', weeklyItemId: null });
  });
});

describe('DP-10 Chain of Responsibility: auth error chain', () => {
  const chain = createAuthErrorChain();
  it.each([
    ['auth/network-request-failed', '연결하지 못했어요. 네트워크 상태를 확인해 주세요.', 'network'],
    ['auth/too-many-requests', '잠시 후 다시 시도해 주세요.', 'auth'],
    ['auth/invalid-credential', '이메일 또는 비밀번호가 맞지 않아요', 'auth'],
    [undefined, '이메일 또는 비밀번호가 맞지 않아요', 'auth'],
  ])('translates %s', (code, message, kind) => {
    const error = chain.handle(code);
    expect(error).toBeInstanceOf(AppError);
    expect(error.message).toBe(message);
    expect(error.code).toBe(kind);
  });

  it('stops at the first handler that can handle the code', () => {
    const network = new NetworkErrorHandler();
    const rate = new RateLimitHandler();
    const fallback = new CredentialFallbackHandler();
    network.setNext(rate).setNext(fallback);
    const rateHandle = vi.spyOn(rate, 'handle');
    network.handle('auth/network-request-failed');
    expect(rateHandle).not.toHaveBeenCalled();
    network.handle('auth/user-not-found');
    expect(rateHandle).toHaveBeenCalledOnce();
  });
});

describe('DP-11 Factory Method: RepositoryCreator', () => {
  it('wraps the product from the factory method with the diagnostic decorator', async () => {
    const events: string[] = [];
    const creator = new MemoryRepositoryCreator((e) => events.push(`${e.operation}:${e.result}`));
    const repo = creator.create('user-a');
    expect(repo).toBeInstanceOf(LoggingRepository);
    expect(creator.created).toHaveLength(1);
    await new CommandExecutor().run(
      new AddTaskCommand(repo, { date: '2026-11-16', text: '작업', weeklyItemId: null }),
    );
    expect(creator.created[0].data.tasks.map((t) => t.text)).toEqual(['작업']);
    expect(events).toEqual(['task.add:success']);
  });

  it('creates a separate repository for each user', () => {
    const creator = new MemoryRepositoryCreator(() => {});
    creator.create('user-a');
    creator.create('user-b');
    expect(creator.created).toHaveLength(2);
    expect(creator.created[0]).not.toBe(creator.created[1]);
  });
});
