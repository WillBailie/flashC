import * as database from '../../storage/database';
import {
  MANDARIN_CAFE_LESSON,
  MANDARIN_PACK,
} from '../../content/mandarin';
import { LessonStepResult, getLessonSteps } from '../../content/lessonTypes';
import { completeMandarinLesson, ensureMandarinCards } from '../mandarinPack';
import { getMandarinTodayPlan } from '../mandarinPlan';
import { toLocalDateKey } from '../../utils/dates';

const lesson = MANDARIN_CAFE_LESSON;

describe('Mandarin pack service', () => {
  beforeAll(async () => {
    await database.getDatabase();
    await database.saveLearnerProfile({
      language: 'zh-CN',
      goalId: 'first-trip-cafe',
      comfortLevel: 'new',
      dailyMinutes: 10,
    });
  });

  test('today plan starts with the cafe lesson before any completion', async () => {
    const plan = await getMandarinTodayPlan();
    expect(plan.kind).toBe('lesson');
    if (plan.kind !== 'lesson') return;
    expect(plan.lessonId).toBe(lesson.id);
    expect(plan.minutes).toBe(10);
    expect(plan.completedLessons).toBe(0);
    expect(plan.totalLessons).toBe(1);
  });

  test('ensureMandarinCards creates one deck and six mapped cards idempotently', async () => {
    const first = await ensureMandarinCards(lesson.id);
    const second = await ensureMandarinCards(lesson.id);

    expect(second.deck.id).toBe(first.deck.id);
    expect(first.deck.language).toBe(MANDARIN_PACK.displayName);
    const items = await database.getPackItems(MANDARIN_PACK.id);
    expect(items).toHaveLength(6);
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

  test('completing the lesson records evidence and schedules all target cards', async () => {
    const sessionId = 'complete-test-1';
    await database.startLessonSession({
      id: sessionId,
      lessonId: lesson.id,
      stepsTotal: getLessonSteps(lesson, 10).length,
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
        evidence: 'Caught the café follow-up on the first listen.',
      },
      speak_to_go: {
        correct: true,
        usedSupport: false,
        evidence: 'Said 带走，谢谢。 on my own.',
      },
    };

    const completion = await completeMandarinLesson({
      sessionId,
      lessonId: lesson.id,
      startedAtMs: Date.now() - 60_000,
      results,
    });

    expect(completion.outcome).toBe('independent');
    expect(completion.scheduledCount).toBe(6);
    expect(completion.outcomes).toHaveLength(3);
    expect(completion.outcomes.every((item) => item.status === 'independent')).toBe(true);

    const sessions = await database.getLessonSessions(lesson.id);
    const completed = sessions.find((session) => session.id === sessionId)!;
    expect(completed.completedAt).not.toBeNull();
    expect(completed.outcome).toBe('independent');
    expect(completed.stepsCompleted).toBe(7);

    const evidence = await database.getCanDoEvidence(sessionId);
    expect(evidence).toHaveLength(3);
    expect(evidence.every((item) => item.status === 'independent')).toBe(true);

    const items = await database.getPackItems(MANDARIN_PACK.id);
    for (const item of items) {
      const events = await database.getReviewEventsForCard(item.cardId);
      expect(events).toHaveLength(1);
      expect(events[0].sessionId).toBe(sessionId);
      const card = await database.getCardWithReviewById(item.cardId);
      expect(card!.last_review_date).not.toBeNull();
      expect(card!.repetitions).toBeGreaterThanOrEqual(1);
    }
    expect((await database.getReviewEventsForCard(items.find((item) => item.itemKey === 'order_tea')!.cardId))[0].rating).toBe('good');
    expect((await database.getReviewEventsForCard(items.find((item) => item.itemKey === 'hello')!.cardId))[0].rating).toBe('hard');

    // A repeated completion call with the same session id is a no-op.
    const retried = await completeMandarinLesson({
      sessionId,
      lessonId: lesson.id,
      startedAtMs: Date.now() - 60_000,
      results,
    });
    expect(retried.scheduledCount).toBe(6);
    expect(await database.getCanDoEvidence(sessionId)).toHaveLength(3);
    for (const item of items) {
      expect(await database.getReviewEventsForCard(item.cardId)).toHaveLength(1);
    }
  });

  test('the next day due cards turn the Today plan into a review', async () => {
    const planAfterCompletion = await getMandarinTodayPlan();
    expect(planAfterCompletion.kind).toBe('done');
    if (planAfterCompletion.kind === 'done') {
      expect(planAfterCompletion.independentCanDos).toHaveLength(3);
      expect(planAfterCompletion.supportedCanDos).toHaveLength(0);
      expect(planAfterCompletion.needsPracticeCanDos).toHaveLength(0);
      expect(planAfterCompletion.nextReviewCount).toBe(6);
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      expect(toLocalDateKey(planAfterCompletion.nextReviewDate!)).toBe(
        toLocalDateKey(tomorrow)
      );
    }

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
});
