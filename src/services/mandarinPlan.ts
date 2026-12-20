import {
  MANDARIN_LESSONS,
  MANDARIN_PACK,
  getMandarinGoal,
  getMandarinLesson,
  getOrderedMandarinLessons,
} from '../content/mandarin';
import {
  getCanDoEvidence,
  getCardWithReviewById,
  getCardsDueForReview,
  getDeckById,
  getLearnerProfile,
  getLessonSessions,
  getPackDeck,
  getPackItems,
} from '../storage/database';
import { LessonSession } from '../models/learning';
import { toLocalDateKey } from '../utils/dates';

export interface MandarinStretch {
  goalId: string;
  goalTitle: string;
  lessonId: string;
  phraseKey: string;
  hanzi: string;
  pinyin: string;
  english: string;
  audioKey: string;
}

export type MandarinTodayPlan =
  | { kind: 'setup' }
  | {
      kind: 'lesson';
      lessonId: string;
      title: string;
      subtitle: string;
      minutes: number;
      completedLessons: number;
      totalLessons: number;
      goalId: string;
      goalTitle: string;
      fallbackMinutes: number | null;
      stretch: MandarinStretch | null;
    }
  | {
      kind: 'review';
      deckId: number;
      deckName: string;
      dueCount: number;
      minutes: number;
      stretch: MandarinStretch | null;
    }
  | {
      kind: 'done';
      lessonId: string;
      lessonTitle: string;
      completedAt: string;
      independentCanDos: string[];
      supportedCanDos: string[];
      needsPracticeCanDos: string[];
      nextReviewDate: string | null;
      nextReviewCount: number;
      stretch: MandarinStretch | null;
    };

function latestCompleted(sessions: LessonSession[]): LessonSession | null {
  return sessions
    .filter((session) => session.completedAt !== null)
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))[0] ?? null;
}

/** One goal-relevant dialogue line per day; deterministic, no extra storage. */
export function getMandarinStretch(
  goalId: string,
  now: Date = new Date()
): MandarinStretch | null {
  const goal = getMandarinGoal(goalId);
  const lesson = getMandarinLesson(goal.lessonId);
  if (!lesson) return null;
  const keys = goal.stretchPhraseKeys.filter((key) => Boolean(lesson.phrases[key]));
  if (keys.length === 0) return null;

  const day = toLocalDateKey(now);
  let hash = 0;
  for (let index = 0; index < day.length; index += 1) {
    hash = (hash * 31 + day.charCodeAt(index)) >>> 0;
  }
  const phrase = lesson.phrases[keys[hash % keys.length]];
  if (!phrase) return null;

  return {
    goalId: goal.id,
    goalTitle: goal.title,
    lessonId: lesson.id,
    phraseKey: phrase.key,
    hanzi: phrase.hanzi,
    pinyin: phrase.pinyin,
    english: phrase.english,
    audioKey: phrase.audioKey,
  };
}

export async function getMandarinTodayPlan(
  now: Date = new Date()
): Promise<MandarinTodayPlan> {
  const profile = await getLearnerProfile();
  if (!profile) return { kind: 'setup' };

  const selectedGoal = getMandarinGoal(profile.goalId);
  const lessonIds = new Set(MANDARIN_LESSONS.map((lesson) => lesson.id));
  const sessions = await getLessonSessions();
  const validCompleted = sessions.filter(
    (session) => session.completedAt !== null && lessonIds.has(session.lessonId)
  );
  const completedLessonIds = new Set(validCompleted.map((session) => session.lessonId));
  const nextLesson = getOrderedMandarinLessons(selectedGoal.id).find(
    (lesson) => !completedLessonIds.has(lesson.id)
  );
  // The stretch follows the goal the learner is currently working on.
  const activeGoalId = nextLesson?.goalId ?? selectedGoal.id;
  const stretch = getMandarinStretch(activeGoalId, now);

  const packDeck = await getPackDeck(MANDARIN_PACK.id);
  const deck = packDeck ? await getDeckById(packDeck.deckId) : null;
  if (deck) {
    // Delayed recall gets the first action once cards are due; the next lesson
    // becomes Today's action again as soon as the review queue is clear.
    const due = await getCardsDueForReview(deck.id, { includeNew: false, now });
    if (due.length > 0) {
      return {
        kind: 'review',
        deckId: deck.id,
        deckName: deck.name,
        dueCount: due.length,
        minutes: Math.max(3, Math.ceil(due.length * 0.5)),
        stretch,
      };
    }
  }

  if (nextLesson) {
    const lessonGoal = getMandarinGoal(nextLesson.goalId);
    return {
      kind: 'lesson',
      lessonId: nextLesson.id,
      title: nextLesson.title,
      subtitle: nextLesson.subtitle,
      minutes: profile.dailyMinutes,
      completedLessons: completedLessonIds.size,
      totalLessons: MANDARIN_LESSONS.length,
      goalId: lessonGoal.id,
      goalTitle: lessonGoal.title,
      fallbackMinutes: profile.dailyMinutes > 5 ? 5 : null,
      stretch,
    };
  }

  const last = latestCompleted(validCompleted);
  if (!last) return { kind: 'setup' };
  const lesson = getMandarinLesson(last.lessonId);
  const evidence = await getCanDoEvidence(last.id);
  const evidenceByCanDo = new Map(evidence.map((item) => [item.canDoId, item]));
  const independentCanDos: string[] = [];
  const supportedCanDos: string[] = [];
  const needsPracticeCanDos: string[] = [];
  for (const canDo of lesson?.canDos ?? []) {
    const outcome = evidenceByCanDo.get(canDo.id);
    if (!outcome) continue;
    if (outcome.status === 'independent') independentCanDos.push(canDo.title);
    else if (outcome.status === 'with_support') supportedCanDos.push(canDo.title);
    else needsPracticeCanDos.push(canDo.title);
  }

  const items = await getPackItems(MANDARIN_PACK.id);
  const cardStates = deck
    ? await Promise.all(items.map((item) => getCardWithReviewById(item.cardId)))
    : [];
  const scheduled = cardStates.filter(
    (card): card is NonNullable<typeof card> =>
      card !== null && card.last_review_date !== null
  );
  let nextReviewDate: string | null = null;
  let nextReviewCount = 0;
  if (scheduled.length > 0) {
    const earliest = Math.min(
      ...scheduled.map((card) => new Date(card.next_review_date).getTime())
    );
    nextReviewDate = new Date(earliest).toISOString();
    const earliestKey = toLocalDateKey(nextReviewDate);
    nextReviewCount = scheduled.filter(
      (card) => toLocalDateKey(card.next_review_date) === earliestKey
    ).length;
  }

  return {
    kind: 'done',
    lessonId: last.lessonId,
    lessonTitle: lesson?.title ?? 'Mandarin lesson',
    completedAt: last.completedAt ?? now.toISOString(),
    independentCanDos,
    supportedCanDos,
    needsPracticeCanDos,
    nextReviewDate,
    nextReviewCount,
    stretch,
  };
}
