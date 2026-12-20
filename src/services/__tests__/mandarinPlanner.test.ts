import * as database from '../../storage/database';
import { MANDARIN_INTRO_LESSON } from '../../content/mandarin';
import {
  getMandarinTodayPlan,
  scorePlannerCandidate,
} from '../mandarinPlan';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('score-based Mandarin planner', () => {
  test('a single due review edges out a new selected-goal lesson; volume raises its score', () => {
    const dueOne = scorePlannerCandidate({
      goalValue: 0.8,
      gap: 0.5,
      forgettingRisk: 0.62,
      minutes: 3,
      budgetMinutes: 10,
    });
    const newLesson = scorePlannerCandidate({
      goalValue: 0.95,
      gap: 1,
      forgettingRisk: 0.25,
      minutes: 10,
      budgetMinutes: 10,
    });
    const dueSix = scorePlannerCandidate({
      goalValue: 0.8,
      gap: 0.5,
      forgettingRisk: 0.82,
      minutes: 3,
      budgetMinutes: 10,
    });
    expect(dueOne).toBeCloseTo(0.62, 3);
    expect(newLesson).toBeCloseTo(0.615, 3);
    expect(dueOne).toBeGreaterThan(newLesson);
    expect(dueSix).toBeGreaterThan(dueOne);
  });

  test('the time-fit multiplier reduces a candidate that does not fit the budget', () => {
    const fits = scorePlannerCandidate({
      goalValue: 1,
      gap: 1,
      forgettingRisk: 1,
      minutes: 10,
      budgetMinutes: 10,
    });
    const overBudget = scorePlannerCandidate({
      goalValue: 1,
      gap: 1,
      forgettingRisk: 1,
      minutes: 20,
      budgetMinutes: 10,
    });
    expect(fits).toBe(1);
    expect(overBudget).toBe(0.5);
  });

  test('an old independent proof can outrank the next lesson and appears with an alternative', async () => {
    const now = new Date();
    const oldIso = new Date(now.getTime() - 4 * DAY_MS).toISOString();
    await database.getDatabase();
    await database.saveLearnerProfile({
      language: 'zh-CN',
      goalId: 'introductions',
      comfortLevel: 'new',
      dailyMinutes: 10,
    });
    await database.startLessonSession({
      id: 'intro-old-session',
      lessonId: MANDARIN_INTRO_LESSON.id,
      stepsTotal: 8,
    });
    await database.completeLessonSession('intro-old-session', {
      stepsCompleted: 8,
      stepsTotal: 8,
      outcome: 'independent',
      durationMs: 600_000,
      completedAt: oldIso,
    });
    await database.recordLessonAttempt({
      sessionId: 'intro-old-session',
      lessonId: MANDARIN_INTRO_LESSON.id,
      stepId: 'build_name',
      itemKey: 'whats_your_name',
      capability: 'recall',
      format: 'build',
      correct: true,
      usedSupport: false,
      attemptedAt: oldIso,
    });

    const plan = await getMandarinTodayPlan(now);
    expect(plan.kind).toBe('return');
    if (plan.kind !== 'return') return;
    expect(plan.lessonId).toBe(MANDARIN_INTRO_LESSON.id);
    expect(plan.alternatives).toEqual([
      expect.objectContaining({
        kind: 'lesson',
        lessonId: 'zh-cafe-01',
        title: 'Coffee or tea, please',
        score: expect.any(Number),
      }),
    ]);
    expect(plan.alternatives[0].score).toBeCloseTo(0.565, 3);
    expect(plan.stretch?.goalId).toBe('introductions');
  });
});
