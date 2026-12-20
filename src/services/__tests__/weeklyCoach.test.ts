import { LessonAttempt, LessonSession, CanDoEvidence } from '../../models/learning';
import { MandarinTodayPlan } from '../mandarinPlan';
import { buildWeeklyCoachReport } from '../weeklyCoach';

const NOW = new Date('2026-12-20T12:00:00.000Z');

const plan: MandarinTodayPlan = {
  kind: 'review',
  deckId: 7,
  deckName: 'Mandarin Starter',
  dueCount: 2,
  minutes: 3,
  stretch: null,
  reason: '2 phrases are due today. Clearing them first protects what you already learned.',
};

function attempt(overrides: Partial<LessonAttempt>): LessonAttempt {
  return {
    id: 1,
    sessionId: 'recent-session',
    lessonId: 'zh-cafe-01',
    stepId: 'build_tea',
    itemKey: 'order_tea',
    capability: 'recall',
    format: 'build',
    correct: true,
    score: 1,
    usedSupport: false,
    response: null,
    feedback: null,
    attemptedAt: '2026-12-19T10:00:00.000Z',
    durationMs: null,
    ...overrides,
  };
}

function evidence(overrides: Partial<CanDoEvidence>): CanDoEvidence {
  return {
    id: 1,
    canDoId: 'ask_price',
    lessonId: 'zh-cafe-01',
    sessionId: 'recent-session',
    status: 'independent',
    evidence: 'Built 多少钱？',
    createdAt: '2026-12-19T10:00:00.000Z',
    ...overrides,
  };
}

function session(overrides: Partial<LessonSession>): LessonSession {
  return {
    id: 'recent-session',
    lessonId: 'zh-cafe-01',
    startedAt: '2026-12-19T09:50:00.000Z',
    completedAt: '2026-12-19T10:00:00.000Z',
    durationMs: 600000,
    stepsCompleted: 7,
    stepsTotal: 7,
    outcome: 'independent',
    ...overrides,
  };
}

describe('buildWeeklyCoachReport', () => {
  test('reports only new independent can-dos as changed and surfaces weak modalities', () => {
    const report = buildWeeklyCoachReport({
      now: NOW,
      plan,
      attempts: [
        attempt({ id: 1, stepId: 'build_tea', attemptedAt: '2026-12-19T10:00:00.000Z', usedSupport: true }),
        attempt({ id: 2, stepId: 'build_price', attemptedAt: '2026-12-19T10:05:00.000Z' }),
      ],
      evidence: [
        evidence({ id: 1, canDoId: 'order_drink', createdAt: '2026-11-01T10:00:00.000Z' }),
        evidence({ id: 2, canDoId: 'order_drink', createdAt: '2026-12-18T10:00:00.000Z' }),
        evidence({ id: 3, canDoId: 'ask_price', createdAt: '2026-12-19T10:00:00.000Z' }),
      ],
      sessions: [
        session({ id: 'recent-session' }),
        session({
          id: 'old-session',
          startedAt: '2026-11-01T09:50:00.000Z',
          completedAt: '2026-11-01T10:00:00.000Z',
        }),
      ],
    });

    expect(report.startDate).toBe('2026-12-14');
    expect(report.endDate).toBe('2026-12-20');
    expect(report.completedSessions).toBe(1);
    expect(report.lessonAttempts).toBe(2);
    expect(report.newIndependentCanDos).toEqual(['Ask the price']);
    expect(report.independentCanDosThisWeek).toEqual(
      expect.arrayContaining(['Order a drink', 'Ask the price'])
    );
    expect(report.needsAttention).toEqual([
      expect.objectContaining({
        canDoId: 'order_drink',
        modality: 'writing',
        level: 'with_support',
      }),
    ]);
    expect(report.dueReviewCount).toBe(2);
    expect(report.nextAction).toEqual({
      kind: 'review',
      title: 'Review 2 due phrases',
      reason: plan.reason,
    });
  });

  test('does not manufacture changes or attention when there is no evidence', () => {
    const emptyPlan: MandarinTodayPlan = {
      kind: 'lesson',
      lessonId: 'zh-cafe-01',
      title: 'Coffee or tea, please',
      subtitle: 'Order a drink and handle the café follow-up.',
      minutes: 10,
      completedLessons: 0,
      totalLessons: 3,
      goalId: 'first-trip-cafe',
      goalTitle: 'Order at a café',
      fallbackMinutes: 5,
      stretch: null,
      reason: 'Your chosen goal is “Order at a café.” Coffee or tea, please is the next mission.',
    };
    const report = buildWeeklyCoachReport({
      now: NOW,
      plan: emptyPlan,
      attempts: [],
      evidence: [],
      sessions: [],
    });
    expect(report.completedSessions).toBe(0);
    expect(report.lessonAttempts).toBe(0);
    expect(report.newIndependentCanDos).toEqual([]);
    expect(report.needsAttention).toEqual([]);
    expect(report.dueReviewCount).toBe(0);
    expect(report.nextAction.kind).toBe('lesson');
  });
});
