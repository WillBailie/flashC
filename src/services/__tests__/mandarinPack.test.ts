import * as database from '../../storage/database';
import {
  MANDARIN_CAFE_LESSON,
  MANDARIN_GOALS,
  MANDARIN_INTRO_LESSON,
  MANDARIN_LESSONS,
  MANDARIN_PACK,
  MANDARIN_TRANSIT_LESSON,
} from '../../content/mandarin';
import {
  LessonDefinition,
  LessonStepResult,
  getLessonSteps,
} from '../../content/lessonTypes';
import { buildLessonRatings, completeMandarinLesson, ensureMandarinCards } from '../mandarinPack';
import {
  MAINTENANCE_INTERVAL_DAYS,
  getMandarinStretch,
  getMandarinTodayPlan,
} from '../mandarinPlan';
import { getCapabilityPath } from '../capabilityEngine';
import { setDailyNewCardLimit } from '../../utils/settings';

const lesson = MANDARIN_CAFE_LESSON;

function independentResults(target: LessonDefinition): Record<string, LessonStepResult> {
  const results: Record<string, LessonStepResult> = {};
  for (const step of getLessonSteps(target, 10)) {
    if (step.kind === 'choice' || step.kind === 'build' || step.kind === 'speak') {
      results[step.id] = {
        correct: true,
        usedSupport: false,
        evidence: `${target.id}:${step.id} independent`,
      };
    }
  }
  return results;
}

async function saveProfile(goalId: string, dailyMinutes = 10) {
  await database.saveLearnerProfile({
    language: 'zh-CN',
    goalId,
    comfortLevel: 'new',
    dailyMinutes,
  });
}

describe('Mandarin pack service', () => {
  beforeAll(async () => {
    await database.getDatabase();
    await saveProfile('first-trip-cafe');
    // Keep this suite focused on evidence/scheduling, not the admission
    // throttle; admission has dedicated tests elsewhere.
    await setDailyNewCardLimit(100);
  });

  test('today plan puts the chosen goal first and offers a short fallback and stretch', async () => {
    for (const goal of MANDARIN_GOALS) {
      await saveProfile(goal.id);
      const plan = await getMandarinTodayPlan();
      expect(plan.kind).toBe('lesson');
      if (plan.kind !== 'lesson') continue;
      expect(plan.lessonId).toBe(goal.lessonId);
      expect(plan.goalId).toBe(goal.id);
      expect(plan.goalTitle).toBe(goal.title);
      expect(plan.minutes).toBe(10);
      expect(plan.completedLessons).toBe(0);
      expect(plan.totalLessons).toBe(MANDARIN_LESSONS.length);
      expect(plan.fallbackMinutes).toBe(5);
      expect(plan.stretch?.goalId).toBe(goal.id);
      expect(goal.stretchPhraseKeys).toContain(plan.stretch?.phraseKey);
      expect(plan.reason).toMatch(/chosen goal/i);
    }

    const morning = getMandarinStretch('first-trip-cafe', new Date('2026-12-20T08:00:00Z'));
    const evening = getMandarinStretch('first-trip-cafe', new Date('2026-12-20T20:00:00Z'));
    expect(evening).toEqual(morning);

    await saveProfile('first-trip-cafe', 5);
    const quickPlan = await getMandarinTodayPlan();
    expect(quickPlan.kind).toBe('lesson');
    if (quickPlan.kind === 'lesson') {
      expect(quickPlan.minutes).toBe(5);
      expect(quickPlan.fallbackMinutes).toBeNull();
    }
    await saveProfile('first-trip-cafe');
  });

  test('ensureMandarinCards seeds only the completed lesson and is idempotent', async () => {
    const first = await ensureMandarinCards(lesson.id);
    const second = await ensureMandarinCards(lesson.id);

    expect(second.deck.id).toBe(first.deck.id);
    expect(first.deck.language).toBe(MANDARIN_PACK.displayName);
    const items = await database.getPackItems(MANDARIN_PACK.id);
    expect(items).toHaveLength(6);
    expect(items.every((item) => item.lessonId === lesson.id)).toBe(true);
    expect(Object.keys(first.cards)).toHaveLength(6);

    for (const [key, card] of Object.entries(first.cards)) {
      const phrase = lesson.phrases[key];
      expect(card.front_text).toBe(phrase.hanzi);
      expect(card.back_text).toContain(phrase.pinyin);
      expect(second.cards[key].id).toBe(card.id);
    }
  });

  test('built-in Mandarin deck and its cards cannot be deleted through the library', async () => {
    const { deck, cards } = await ensureMandarinCards(lesson.id);
    await expect(database.deleteDeck(deck.id)).rejects.toThrow(/Built-in/);
    await expect(database.deleteCard(cards.hello.id)).rejects.toThrow(/built-in/);
    expect(await database.getDeckById(deck.id)).not.toBeNull();
    expect(await database.getCardById(cards.hello.id)).not.toBeNull();
  });

  test('short-path ratings include only scored build/speak targets that ran', () => {
    const ratings = buildLessonRatings(
      lesson,
      getLessonSteps(lesson, 5),
      independentResults(lesson)
    );
    expect(Object.keys(ratings).sort()).toEqual(['order_tea', 'to_go']);
    expect(ratings.how_much).toBeUndefined();
    expect(ratings.hello).toBeUndefined();
  });

  test('completing the café lesson records evidence and schedules only assessed targets', async () => {
    const sessionId = 'complete-test-1';
    await database.startLessonSession({
      id: sessionId,
      lessonId: lesson.id,
      stepsTotal: getLessonSteps(lesson, 10).length,
    });
    const results = independentResults(lesson);

    const completion = await completeMandarinLesson({
      sessionId,
      lessonId: lesson.id,
      startedAtMs: Date.now() - 60_000,
      results,
    });

    expect(completion.outcome).toBe('independent');
    expect(completion.scheduledCount).toBe(3);
    expect(completion.outcomes).toHaveLength(3);
    expect(completion.outcomes.every((item) => item.status === 'independent')).toBe(true);

    const sessions = await database.getLessonSessions(lesson.id);
    const completed = sessions.find((session) => session.id === sessionId)!;
    expect(completed.completedAt).not.toBeNull();
    expect(completed.outcome).toBe('independent');
    expect(completed.stepsCompleted).toBe(getLessonSteps(lesson, 10).length);

    const evidence = await database.getCanDoEvidence(sessionId);
    expect(evidence).toHaveLength(3);
    expect(evidence.every((item) => item.status === 'independent')).toBe(true);

    const items = await database.getPackItems(MANDARIN_PACK.id);
    expect(items).toHaveLength(6);
    const assessedKeys = new Set(['order_tea', 'how_much', 'to_go']);
    for (const item of items) {
      const events = await database.getReviewEventsForCard(item.cardId);
      const card = await database.getCardWithReviewById(item.cardId);
      if (assessedKeys.has(item.itemKey)) {
        expect(events).toHaveLength(1);
        expect(events[0].sessionId).toBe(sessionId);
        expect(card!.last_review_date).not.toBeNull();
        expect(card!.repetitions).toBeGreaterThanOrEqual(1);
      } else {
        // Dialogue/pattern exposure without a scored build or speak step is
        // deliberately not recorded as a successful recall.
        expect(events).toHaveLength(0);
        expect(card!.last_review_date).toBeNull();
      }
    }
    expect((await database.getReviewEventsForCard(items.find((item) => item.itemKey === 'order_tea')!.cardId))[0].rating).toBe('good');
    expect(await database.getReviewEventsForCard(items.find((item) => item.itemKey === 'hello')!.cardId)).toHaveLength(0);

    // A repeated completion call with the same session id is a no-op.
    const retried = await completeMandarinLesson({
      sessionId,
      lessonId: lesson.id,
      startedAtMs: Date.now() - 60_000,
      results,
    });
    expect(retried.scheduledCount).toBe(0);
    expect(await database.getCanDoEvidence(sessionId)).toHaveLength(3);
    const retriedAssessedKeys = new Set(['order_tea', 'how_much', 'to_go']);
    for (const item of items) {
      expect(await database.getReviewEventsForCard(item.cardId)).toHaveLength(
        retriedAssessedKeys.has(item.itemKey) ? 1 : 0
      );
    }

    const nextPlan = await getMandarinTodayPlan();
    expect(nextPlan.kind).toBe('lesson');
    if (nextPlan.kind === 'lesson') {
      expect(nextPlan.lessonId).toBe('zh-intro-01');
      expect(nextPlan.completedLessons).toBe(1);
      expect(nextPlan.totalLessons).toBe(3);
    }
    expect(await database.getPackItems(MANDARIN_PACK.id)).toHaveLength(6);
  });

  test('due reviews take priority over the next lesson and the lesson returns when cleared', async () => {
    const items = await database.getPackItems(MANDARIN_PACK.id);
    const firstCard = await database.getCardWithReviewById(items[0].cardId);
    await database.updateReview(
      firstCard!.id,
      firstCard!.ease_factor,
      firstCard!.interval,
      firstCard!.repetitions,
      '2020-01-01T00:00:00.000Z'
    );

    const reviewPlan = await getMandarinTodayPlan();
    expect(reviewPlan.kind).toBe('review');
    if (reviewPlan.kind === 'review') {
      expect(reviewPlan.dueCount).toBeGreaterThanOrEqual(1);
      expect(reviewPlan.minutes).toBeGreaterThanOrEqual(3);
      expect(reviewPlan.reason).toMatch(/due today/i);
      expect(reviewPlan.alternatives).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: 'lesson', lessonId: 'zh-intro-01' }),
        ])
      );
    }

    await database.updateReview(
      firstCard!.id,
      firstCard!.ease_factor,
      firstCard!.interval,
      firstCard!.repetitions,
      '2099-01-01T00:00:00.000Z'
    );
    const afterReview = await getMandarinTodayPlan();
    expect(afterReview.kind).toBe('lesson');
    if (afterReview.kind === 'lesson') {
      expect(afterReview.lessonId).toBe('zh-intro-01');
    }
  });

  test('a not-yet speaking check is recorded as not_yet and a lapse, not a success', async () => {
    const sessionId = 'not-yet-test-1';
    await database.startLessonSession({
      id: sessionId,
      lessonId: lesson.id,
      stepsTotal: 7,
    });
    const results: Record<string, LessonStepResult> = {
      build_tea: {
        correct: true,
        usedSupport: false,
        evidence: 'Built 我要一杯茶。 on the first try.',
      },
      build_price: {
        correct: true,
        usedSupport: false,
        evidence: 'Built 多少钱？ on the first try.',
      },
      choose_here_or_to_go: {
        correct: true,
        usedSupport: false,
        evidence: 'Caught the follow-up.',
      },
      speak_to_go: {
        correct: false,
        usedSupport: true,
        evidence: 'Not yet: 带走，谢谢。 needs another try.',
      },
    };
    const completion = await completeMandarinLesson({
      sessionId,
      lessonId: lesson.id,
      startedAtMs: Date.now() - 30_000,
      results,
    });

    expect(completion.outcome).toBe('not_yet');
    expect(completion.outcomes.find((item) => item.canDoId === 'handle_followup')?.status).toBe(
      'not_yet'
    );
    const evidence = await database.getCanDoEvidence(sessionId);
    expect(evidence.find((item) => item.canDoId === 'handle_followup')?.status).toBe('not_yet');

    const items = await database.getPackItems(MANDARIN_PACK.id);
    const toGo = items.find((item) => item.itemKey === 'to_go')!;
    const events = await database.getReviewEventsForCard(toGo.cardId);
    const attempt = events.find((event) => event.sessionId === sessionId)!;
    expect(attempt.rating).toBe('again');
    expect(attempt.quality).toBe(0);
  });

  test('completing the other two goals adds their cards, then Today becomes done', async () => {
    const newLessons = [MANDARIN_INTRO_LESSON, MANDARIN_TRANSIT_LESSON];
    for (const nextLesson of newLessons) {
      const before = await database.getPackItems(MANDARIN_PACK.id);
      const sessionId = `complete-${nextLesson.id}`;
      await database.startLessonSession({
        id: sessionId,
        lessonId: nextLesson.id,
        stepsTotal: getLessonSteps(nextLesson, 10).length,
      });
      const completion = await completeMandarinLesson({
        sessionId,
        lessonId: nextLesson.id,
        startedAtMs: Date.now() - 60_000,
        results: independentResults(nextLesson),
      });
      expect(completion.outcome).toBe('independent');
      const assessedKeys = new Set(
        getLessonSteps(nextLesson, 10).flatMap((step) =>
          (step.kind === 'build' || step.kind === 'speak') && step.itemKey
            ? [step.itemKey]
            : []
        )
      );
      expect(completion.scheduledCount).toBe(assessedKeys.size);
      expect(completion.outcomes).toHaveLength(nextLesson.canDos.length);
      expect(completion.outcomes.every((item) => item.status === 'independent')).toBe(true);
      const after = await database.getPackItems(MANDARIN_PACK.id);
      expect(after).toHaveLength(before.length + 6);
      expect(after.filter((item) => item.lessonId === nextLesson.id)).toHaveLength(6);
    }

    expect(await database.getPackItems(MANDARIN_PACK.id)).toHaveLength(18);
    const finalPlan = await getMandarinTodayPlan();
    expect(finalPlan.kind).toBe('done');
    if (finalPlan.kind === 'done') {
      expect(finalPlan.lessonId).toBe(MANDARIN_TRANSIT_LESSON.id);
      expect(finalPlan.independentCanDos).toHaveLength(4);
      expect(finalPlan.nextReviewDate).not.toBeNull();
      expect(finalPlan.nextReviewCount).toBeGreaterThan(0);
      expect(finalPlan.stretch?.goalId).toBe('first-trip-cafe');
      expect(finalPlan.reason).toMatch(/complete/i);
    }
  });

  test('a delayed independent proof creates a return check, then maintenance clears it', async () => {
    const now = new Date();
    const future = new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000);
    const items = await database.getPackItems(MANDARIN_PACK.id);
    for (const item of items) {
      const card = await database.getCardWithReviewById(item.cardId);
      await database.updateReview(
        card!.id,
        card!.ease_factor,
        card!.interval,
        card!.repetitions,
        '2099-01-01T00:00:00.000Z'
      );
    }

    const oldTime = new Date(future.getTime() - 4 * 24 * 60 * 60 * 1000).toISOString();
    await database.recordLessonAttempt({
      sessionId: 'return-old-session',
      lessonId: lesson.id,
      stepId: 'build_tea',
      itemKey: 'order_tea',
      capability: 'recall',
      format: 'build',
      correct: true,
      usedSupport: false,
      attemptedAt: oldTime,
    });

    const returnPlan = await getMandarinTodayPlan(future);
    expect(returnPlan.kind).toBe('return');
    if (returnPlan.kind === 'return') {
      expect(returnPlan.lessonId).toBe(lesson.id);
      expect(returnPlan.daysSince).toBe(4);
      expect(returnPlan.canDoId).toBe('order_drink');
      expect(returnPlan.modality).toBe('writing');
      expect(returnPlan.stepId).toBe('build_tea');
      expect(returnPlan.reason).toMatch(/return check/i);
    }

    await database.recordLessonAttempt({
      sessionId: 'return-new-session',
      lessonId: lesson.id,
      stepId: 'build_tea',
      itemKey: 'order_tea',
      capability: 'recall',
      format: 'build',
      correct: true,
      usedSupport: false,
      attemptedAt: future.toISOString(),
    });
    const progress = await getCapabilityPath();
    const orderDrink = progress.goals
      .flatMap((goal) => goal.canDos)
      .find((canDo) => canDo.canDoId === 'order_drink');
    expect(orderDrink?.modalities.find((item) => item.modality === 'writing')?.level).toBe(
      'maintained'
    );
    const afterReturn = await getMandarinTodayPlan(future);
    expect(afterReturn.kind).toBe('done');

    const maintenanceAt = new Date(
      future.getTime() + (MAINTENANCE_INTERVAL_DAYS + 1) * 24 * 60 * 60 * 1000
    );
    const refreshPlan = await getMandarinTodayPlan(maintenanceAt);
    expect(refreshPlan.kind).toBe('return');
    if (refreshPlan.kind === 'return') {
      expect(refreshPlan.canDoId).toBe('order_drink');
      expect(refreshPlan.modality).toBe('writing');
      expect(refreshPlan.reason).toMatch(/refresh/i);
    }
  });
});
