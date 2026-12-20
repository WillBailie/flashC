import {
  MANDARIN_CAFE_LESSON,
  MANDARIN_INTRO_LESSON,
} from '../../content/mandarin';
import { LessonStep } from '../../content/lessonTypes';
import { LessonAttempt } from '../../models/learning';
import { PackItem, ReviewEvent } from '../../models/types';
import {
  CanDoProgress,
  CapabilityPath,
  deriveCapabilityPath,
  highestModalityLevel,
} from '../capabilityEngine';
import { findReturnCandidate } from '../mandarinPlan';

let nextAttemptId = 1;

function attempt(
  lessonId: string,
  step: LessonStep,
  overrides: Partial<LessonAttempt> = {}
): LessonAttempt {
  return {
    id: nextAttemptId++,
    sessionId: 'session-1',
    lessonId,
    stepId: step.id,
    itemKey: 'itemKey' in step ? step.itemKey : null,
    capability: 'capability' in step ? step.capability : 'recall',
    format: step.kind,
    correct: true,
    score: 1,
    usedSupport: false,
    response: null,
    feedback: null,
    attemptedAt: '2026-12-01T10:00:00.000Z',
    durationMs: null,
    ...overrides,
  };
}

function findCanDo(path: CapabilityPath, canDoId: string): CanDoProgress {
  const found = path.goals
    .flatMap((goal) => goal.canDos)
    .find((canDo) => canDo.canDoId === canDoId);
  if (!found) throw new Error(`Missing can-do ${canDoId}`);
  return found;
}

function step(lessonSteps: LessonStep[], stepId: string): LessonStep {
  const found = lessonSteps.find((item) => item.id === stepId);
  if (!found) throw new Error(`Missing step ${stepId}`);
  return found;
}

function packItem(itemKey: string, cardId: number): PackItem {
  return {
    itemKey,
    packId: 'mandarin-first-trip',
    lessonId: MANDARIN_CAFE_LESSON.id,
    cardId,
    createdAt: '2026-12-01T10:00:00.000Z',
  };
}

let nextReviewId = 1;
function reviewEvent(cardId: number, overrides: Partial<ReviewEvent> = {}): ReviewEvent {
  return {
    id: nextReviewId++,
    cardId,
    mode: 'daily',
    rating: 'good',
    quality: 4,
    wasNew: false,
    reviewedAt: '2026-12-02T10:00:00.000Z',
    reviewedLocalDate: '2026-12-02',
    easeFactorBefore: 2.5,
    intervalBefore: 0,
    repetitionsBefore: 0,
    nextReviewBefore: '2026-12-02T10:00:00.000Z',
    easeFactorAfter: 2.5,
    intervalAfter: 1,
    repetitionsAfter: 1,
    nextReviewAfter: '2026-12-03T10:00:00.000Z',
    sessionId: 'review-session',
    durationMs: null,
    ...overrides,
  };
}

const orderDrinkCards: PackItem[] = [
  packItem('hello', 101),
  packItem('order_coffee', 102),
  packItem('order_tea', 103),
];

describe('deriveCapabilityPath', () => {
  test('starts every curated can-do and modality at not_started', () => {
    const path = deriveCapabilityPath([]);
    expect(path.totals.canDos).toBe(11);
    expect(path.totals.totalModalities).toBe(25);
    expect(path.totals.evidencedModalities).toBe(0);
    expect(path.totals.independentModalities).toBe(0);
    expect(path.totals.maintainedModalities).toBe(0);
    for (const goal of path.goals) {
      for (const canDo of goal.canDos) {
        expect(canDo.modalities.every((item) => item.level === 'not_started')).toBe(true);
      }
    }
  });

  test('keeps listening and speaking evidence separate for the same can-do', () => {
    const choose = step(MANDARIN_CAFE_LESSON.steps, 'choose_here_or_to_go');
    const speak = step(MANDARIN_CAFE_LESSON.steps, 'speak_to_go');
    const path = deriveCapabilityPath([
      attempt(MANDARIN_CAFE_LESSON.id, choose),
      attempt(MANDARIN_CAFE_LESSON.id, speak, { correct: false }),
    ]);

    const followup = findCanDo(path, 'handle_followup');
    const listening = followup.modalities.find((item) => item.modality === 'listening');
    const speaking = followup.modalities.find((item) => item.modality === 'speaking');
    // The familiar listening check is recognition, not a production win.
    expect(listening?.level).toBe('recognised');
    // A failed production attempt is seen, not recognised.
    expect(speaking?.level).toBe('seen');
    expect(highestModalityLevel(followup)).toBe('recognised');
  });

  test('separates writing from listening for a question can-do', () => {
    const build = step(MANDARIN_INTRO_LESSON.steps, 'build_where_from');
    const choose = step(MANDARIN_INTRO_LESSON.steps, 'choose_where_from');
    const path = deriveCapabilityPath([
      attempt(MANDARIN_INTRO_LESSON.id, build, { usedSupport: true }),
      attempt(MANDARIN_INTRO_LESSON.id, choose),
    ]);
    const canDo = findCanDo(path, 'ask_background');
    expect(canDo.modalities.find((item) => item.modality === 'writing')?.level).toBe('with_support');
    expect(canDo.modalities.find((item) => item.modality === 'listening')?.level).toBe('recognised');
  });

  test('uses the latest attempt for each skill', () => {
    const build = step(MANDARIN_CAFE_LESSON.steps, 'build_tea');
    const path = deriveCapabilityPath([
      attempt(MANDARIN_CAFE_LESSON.id, build, { id: 1, usedSupport: true }),
      attempt(MANDARIN_CAFE_LESSON.id, build, {
        id: 2,
        usedSupport: false,
        sessionId: 'session-2',
        attemptedAt: '2026-12-02T10:00:00.000Z',
      }),
    ]);
    const writing = findCanDo(path, 'order_drink').modalities.find(
      (item) => item.modality === 'writing'
    );
    expect(writing?.level).toBe('independent');
    expect(writing?.evidenceCount).toBe(2);
  });

  test('requires a meaningful delay before a skill becomes maintained', () => {
    const build = step(MANDARIN_CAFE_LESSON.steps, 'build_tea');
    const close = deriveCapabilityPath([
      attempt(MANDARIN_CAFE_LESSON.id, build, {
        id: 1,
        sessionId: 's1',
        attemptedAt: '2026-12-01T10:00:00.000Z',
      }),
      attempt(MANDARIN_CAFE_LESSON.id, build, {
        id: 2,
        sessionId: 's2',
        attemptedAt: '2026-12-03T10:00:00.000Z',
      }),
    ]);
    expect(
      findCanDo(close, 'order_drink').modalities.find((item) => item.modality === 'writing')
        ?.level
    ).toBe('independent');

    const delayed = deriveCapabilityPath([
      attempt(MANDARIN_CAFE_LESSON.id, build, {
        id: 3,
        sessionId: 's3',
        attemptedAt: '2026-12-01T10:00:00.000Z',
      }),
      attempt(MANDARIN_CAFE_LESSON.id, build, {
        id: 4,
        sessionId: 's4',
        attemptedAt: '2026-12-05T10:00:00.000Z',
      }),
    ]);
    const delayedWriting = findCanDo(delayed, 'order_drink').modalities.find(
      (item) => item.modality === 'writing'
    );
    expect(delayedWriting?.level).toBe('maintained');
    expect(delayedWriting?.receipt).toMatch(/proved again/i);
  });

  test('counts independent and maintained modalities honestly', () => {
    const buildTea = step(MANDARIN_CAFE_LESSON.steps, 'build_tea');
    const buildPrice = step(MANDARIN_CAFE_LESSON.steps, 'build_price');
    const choose = step(MANDARIN_CAFE_LESSON.steps, 'choose_here_or_to_go');
    const path = deriveCapabilityPath([
      attempt(MANDARIN_CAFE_LESSON.id, buildTea, { id: 1, sessionId: 's1', attemptedAt: '2026-12-01T10:00:00.000Z' }),
      attempt(MANDARIN_CAFE_LESSON.id, buildTea, { id: 2, sessionId: 's2', attemptedAt: '2026-12-05T10:00:00.000Z' }),
      attempt(MANDARIN_CAFE_LESSON.id, buildPrice, { id: 3, usedSupport: true }),
      attempt(MANDARIN_CAFE_LESSON.id, choose, { id: 4 }),
    ]);
    expect(path.totals.maintainedModalities).toBe(1);
    expect(path.totals.independentModalities).toBe(1);
    expect(path.totals.evidencedModalities).toBe(3);
  });

  test('offers a return after three days and re-surfaces maintained skills at fourteen days', () => {
    const build = step(MANDARIN_CAFE_LESSON.steps, 'build_tea');
    const first = attempt(MANDARIN_CAFE_LESSON.id, build, {
      id: 1,
      sessionId: 's1',
      attemptedAt: '2026-12-01T10:00:00.000Z',
    });
    const path = deriveCapabilityPath([first]);
    expect(findReturnCandidate(path, new Date('2026-12-03T11:00:00.000Z'))).toBeNull();
    const candidate = findReturnCandidate(path, new Date('2026-12-05T11:00:00.000Z'));
    expect(candidate).toEqual(
      expect.objectContaining({
        lessonId: MANDARIN_CAFE_LESSON.id,
        daysSince: 4,
      })
    );

    const maintained = deriveCapabilityPath([
      first,
      attempt(MANDARIN_CAFE_LESSON.id, build, {
        id: 2,
        sessionId: 's2',
        attemptedAt: '2026-12-05T10:00:00.000Z',
      }),
    ]);
    expect(findReturnCandidate(maintained, new Date('2026-12-12T11:00:00.000Z'))).toBeNull();
    const maintenanceCandidate = findReturnCandidate(
      maintained,
      new Date('2026-12-19T10:30:00.000Z')
    );
    expect(maintenanceCandidate).toEqual(
      expect.objectContaining({
        lessonId: MANDARIN_CAFE_LESSON.id,
        daysSince: 14,
        maintenance: true,
      })
    );
  });

  test('recognition comes from successful Daily review cards, separate from production', () => {
    const path = deriveCapabilityPath(
      [],
      [
        reviewEvent(101),
        reviewEvent(102),
        reviewEvent(103),
      ],
      orderDrinkCards
    );
    const recognition = findCanDo(path, 'order_drink').modalities.find(
      (item) => item.modality === 'recognition'
    );
    expect(recognition?.level).toBe('recognised');
    expect(recognition?.evidenceCount).toBe(3);
    expect(findCanDo(path, 'order_drink').modalities.find(
      (item) => item.modality === 'writing'
    )?.level).toBe('not_started');
    expect(findCanDo(path, 'ask_price').modalities.find(
      (item) => item.modality === 'recognition'
    )?.level).toBe('not_started');
  });

  test('partial recognition stays at seen and a spaced success reaches maintained', () => {
    const partial = deriveCapabilityPath([], [reviewEvent(101)], orderDrinkCards);
    expect(
      findCanDo(partial, 'order_drink').modalities.find((item) => item.modality === 'recognition')
        ?.level
    ).toBe('seen');

    const spaced = deriveCapabilityPath(
      [],
      [
        reviewEvent(101, { intervalBefore: 6, reviewedAt: '2026-12-10T10:00:00.000Z' }),
        reviewEvent(102, { intervalBefore: 6, reviewedAt: '2026-12-10T10:00:00.000Z' }),
        reviewEvent(103, { intervalBefore: 6, reviewedAt: '2026-12-10T10:00:00.000Z' }),
      ],
      orderDrinkCards
    );
    const recognition = findCanDo(spaced, 'order_drink').modalities.find(
      (item) => item.modality === 'recognition'
    );
    expect(recognition?.level).toBe('maintained');
    expect(recognition?.receipt).toMatch(/spaced/i);
  });

  test('a failed latest review is seen, not recognised, even after earlier successes', () => {
    const path = deriveCapabilityPath(
      [],
      [
        reviewEvent(101, { id: 1 }),
        reviewEvent(102, { id: 2 }),
        reviewEvent(103, { id: 3 }),
        reviewEvent(103, { id: 4, quality: 0, rating: 'again', reviewedAt: '2026-12-04T10:00:00.000Z' }),
      ],
      orderDrinkCards
    );
    expect(
      findCanDo(path, 'order_drink').modalities.find((item) => item.modality === 'recognition')
        ?.level
    ).toBe('seen');
  });
});
