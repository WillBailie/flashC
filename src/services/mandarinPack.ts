import {
  CanDoOutcome,
  LessonDefinition,
  LessonStepResult,
  evaluateCanDos,
  getLessonSteps,
} from '../content/lessonTypes';
import {
  MANDARIN_LESSONS,
  MANDARIN_PACK,
  getMandarinLesson,
} from '../content/mandarin';
import { Deck, ReviewRating } from '../models/types';
import {
  CardWithReview,
  completeLessonTransaction,
  createCard,
  createDeck,
  getCardById,
  getCardWithReviewById,
  getDeckById,
  getLearnerProfile,
  getPackDeck,
  getPackItems,
  getGlobalStats,
  setPackDeck,
  upsertPackItem,
} from '../storage/database';
import { previewRating } from '../utils/ratings';
import { getDailyNewCardLimit } from '../utils/settings';

export interface MandarinCards {
  deck: Deck;
  cards: Record<string, CardWithReview>;
}

/**
 * Creates or repairs the built-in Mandarin deck/card mappings only when the
 * learner finishes a lesson. That avoids filling their general daily review
 * queue with unseen curated cards before the lesson has introduced them.
 */
export async function ensureMandarinCards(lessonId: string): Promise<MandarinCards> {
  const lesson = getMandarinLesson(lessonId);
  if (!lesson) throw new Error(`Unknown Mandarin lesson: ${lessonId}`);

  let packDeck = await getPackDeck(MANDARIN_PACK.id);
  let deck = packDeck ? await getDeckById(packDeck.deckId) : null;
  if (!deck) {
    deck = await createDeck(
      MANDARIN_PACK.deckName,
      MANDARIN_PACK.deckDescription,
      MANDARIN_PACK.displayName
    );
    await setPackDeck(MANDARIN_PACK.id, deck.id);
  }

  const existingItems = new Map(
    (await getPackItems(MANDARIN_PACK.id)).map((item) => [item.itemKey, item])
  );
  const cards: Record<string, CardWithReview> = {};

  for (const key of lesson.targetPhraseKeys) {
    const phrase = lesson.phrases[key];
    if (!phrase) continue;
    const existingItem = existingItems.get(key);
    let card = existingItem ? await getCardById(existingItem.cardId) : null;

    if (!card) {
      card = await createCard(
        deck.id,
        phrase.hanzi,
        `${phrase.pinyin}\n${phrase.english}`
      );
      await upsertPackItem({
        itemKey: key,
        packId: MANDARIN_PACK.id,
        lessonId: lesson.id,
        cardId: card.id,
      });
    } else if (existingItem && (existingItem.packId !== MANDARIN_PACK.id || existingItem.lessonId !== lesson.id)) {
      await upsertPackItem({
        itemKey: key,
        packId: MANDARIN_PACK.id,
        lessonId: lesson.id,
        cardId: card.id,
      });
    }

    const withReview = await getCardWithReviewById(card.id);
    if (withReview) cards[key] = withReview;
  }

  return { deck, cards };
}

export interface CompleteMandarinLessonInput {
  sessionId: string;
  lessonId: string;
  startedAtMs: number;
  results: Record<string, LessonStepResult>;
  /** Set when the learner takes the short fallback path from Today. */
  dailyMinutes?: number;
}

export interface CompleteMandarinLessonResult {
  outcomes: CanDoOutcome[];
  outcome: 'independent' | 'with_support' | 'not_yet';
  scheduledCount: number;
}

export function buildLessonRatings(
  lesson: LessonDefinition,
  includedSteps: LessonDefinition['steps'],
  results: Record<string, LessonStepResult>
): Record<string, ReviewRating> {
  const ratings: Record<string, ReviewRating> = {};
  const severity: Record<ReviewRating, number> = { easy: 0, good: 0, hard: 1, again: 2 };
  for (const step of includedSteps) {
    if (step.kind === 'build' || step.kind === 'speak') {
      const result = results[step.id];
      if (!result) continue;
      const rating: ReviewRating = !result.correct
        ? 'again'
        : result.usedSupport
          ? 'hard'
          : 'good';
      const previous = ratings[step.itemKey];
      if (!previous || severity[rating] > severity[previous]) {
        ratings[step.itemKey] = rating;
      }
    }
  }
  return ratings;
}

export async function completeMandarinLesson(
  input: CompleteMandarinLessonInput
): Promise<CompleteMandarinLessonResult> {
  const lesson = getMandarinLesson(input.lessonId);
  if (!lesson) throw new Error(`Unknown Mandarin lesson: ${input.lessonId}`);

  const profile = await getLearnerProfile();
  const includedSteps = getLessonSteps(
    lesson,
    input.dailyMinutes ?? profile?.dailyMinutes ?? 10
  );
  const outcomes = evaluateCanDos(lesson, includedSteps, input.results);
  const outcome: 'independent' | 'with_support' | 'not_yet' =
    outcomes.length > 0 && outcomes.every((item) => item.status === 'independent')
      ? 'independent'
      : outcomes.some((item) => item.status === 'not_yet')
        ? 'not_yet'
        : 'with_support';
  const completedAt = new Date().toISOString();

  const { cards } = await ensureMandarinCards(lesson.id);
  const ratings = buildLessonRatings(lesson, includedSteps, input.results);
  const dailyLimit = await getDailyNewCardLimit();
  const stats = await getGlobalStats(new Date(completedAt), dailyLimit);
  const reviewUpdates = lesson.targetPhraseKeys.flatMap((phraseKey) => {
    const card = cards[phraseKey];
    const rating = ratings[phraseKey];
    // A dialogue or pattern reference is exposure, not demonstrated recall.
    if (!card || !rating) return [];
    return [{
      card,
      rating,
      next: previewRating(card, rating, {
        reviewedAt: completedAt,
        fuzzSeed: card.id,
      }),
    }];
  });

  const transaction = await completeLessonTransaction({
    sessionId: input.sessionId,
    lessonId: lesson.id,
    stepsCompleted: includedSteps.length,
    stepsTotal: includedSteps.length,
    outcome,
    durationMs: Date.now() - input.startedAtMs,
    completedAt,
    evidence: outcomes.map((canDo) => ({
      canDoId: canDo.canDoId,
      status: canDo.status,
      evidence: canDo.evidence,
    })),
    reviewUpdates,
    maxNewCards: stats.plannedNewToday,
  });

  return { outcomes, outcome, scheduledCount: transaction.scheduledCount };
}

export async function getMandarinLessonCount(): Promise<number> {
  return MANDARIN_LESSONS.length;
}
