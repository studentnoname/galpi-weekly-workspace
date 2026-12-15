import { describe, expect, it, vi } from 'vitest';
import { MemoryRepository } from '../../src/infrastructure/memory-repository';
import { AppError } from '../../src/domain/model';

describe('Claude F-10 repository contract regressions', () => {
  it('checks linked week, reports missing records, and updates the archive timestamp', async () => {
    const repo = new MemoryRepository(() => 0.999);
    await repo.addPlan({ weekStart: '2026-11-16', title: 'plan', solution: 'solution' });
    const plan = structuredClone(repo.data.plans[0]);
    expect(plan.colorKey).toBe('slate');
    await expect(
      repo.addTask({ date: '2026-12-01', weeklyItemId: plan.id, text: 'task' }),
    ).rejects.toThrow('이번 주의 계획을 선택해 주세요');
    await expect(repo.archivePlan({ ...plan, id: 'missing' })).rejects.toBeInstanceOf(AppError);
    const now = plan.updatedAt + 1000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      await repo.archivePlan(plan);
      expect(repo.data.plans[0].updatedAt).toBe(now);
      expect(repo.data.plans[0].archivedAt).toBe(now);
    } finally {
      clock.mockRestore();
    }
  });
});
