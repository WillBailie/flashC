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
  setPackDeck,
  upsertPackItem,
} from '../storage/database';
import { previewRating } from '../utils/ratings';

export interface MandarinCards {
  deck: Deck;
  cards: Record<string, CardWithReview>;
}

/**
 * Creates or repairs the built-in Mandarin deck/card mappings only when the
 * learner finishes a lesson. That avoids filling their general daily review
 * queue with unseen curated cards before the lesson has introduced them.
 */
export async function ensureMandarinCards(lessonId?: string): Promise<MandarinCards> {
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

  const targets = new Map<string, { lesson: LessonDefinition; key: string }>();
  for (const lesson of MANDARIN_LESSONS) {
    for (const key of lesson.targetPhraseKeys) {
      if (!targets.has(key)) targets.set(key, { lesson, key });
    }
  }

  const existingItems = new Map(
    (await getPackItems(MANDARIN_PACK.id)).map((item) => [item.itemKey, item])
  );
  const cards: Record<string, CardWithReview> = {};

  for (const [key, { lesson, key: phraseKey }] of targets) {
    const phrase = lesson.phrases[phraseKey];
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
        lessonId: lessonId ?? lesson.id,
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
}

export interface CompleteMandarinLessonResult {
  outcomes: CanDoOutcome[];
  outcome: 'independent' | 'with_support' | 'not_yet';
  scheduledCount: number;
}

function buildLessonRatings(
  lesson: LessonDefinition,
  results: Record<string, LessonStepResult>
): Record<string, ReviewRating> {
  const ratings: Record<string, ReviewRating> = {};
  for (const key of lesson.targetPhraseKeys) ratings[key] = 'hard';

  for (const step of lesson.steps) {
    if (step.kind === 'build' || step.kind === 'speak') {
      const result = results[step.id];
      if (!result) continue;
      ratings[step.itemKey] = !result.correct
        ? 'again'
        : result.usedSupport
          ? 'hard'
          : 'good';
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
  const includedSteps = getLessonSteps(lesson, profile?.dailyMinutes ?? 10);
  const outcomes = evaluateCanDos(lesson, includedSteps, input.results);
  const outcome: 'independent' | 'with_support' | 'not_yet' =
    outcomes.length > 0 && outcomes.every((item) => item.status === 'independent')
      ? 'independent'
      : outcomes.some((item) => item.status === 'not_yet')
        ? 'not_yet'
        : 'with_support';
  const completedAt = new Date().toISOString();

  const { cards } = await ensureMandarinCards(lesson.id);
  const ratings = buildLessonRatings(lesson, input.results);
  const reviewUpdates = lesson.targetPhraseKeys.flatMap((phraseKey) => {
    const card = cards[phraseKey];
    if (!card) return [];
    const rating = ratings[phraseKey] ?? 'hard';
    return [{ card, rating, next: previewRating(card, rating) }];
  });

  await completeLessonTransaction({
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
  });

  return { outcomes, outcome, scheduledCount: reviewUpdates.length };
}

export async function getMandarinLessonCount(): Promise<number> {
  return MANDARIN_LESSONS.length;
}
