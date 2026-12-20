import { MANDARIN_LESSONS, MANDARIN_PACK } from '../content/mandarin';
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
    }
  | {
      kind: 'review';
      deckId: number;
      deckName: string;
      dueCount: number;
      minutes: number;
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
    };

function latestCompleted(sessions: LessonSession[]): LessonSession | null {
  return sessions
    .filter((session) => session.completedAt !== null)
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))[0] ?? null;
}

export async function getMandarinTodayPlan(
  now: Date = new Date()
): Promise<MandarinTodayPlan> {
  const profile = await getLearnerProfile();
  if (!profile) return { kind: 'setup' };

  const lessonIds = new Set(MANDARIN_LESSONS.map((lesson) => lesson.id));
  const sessions = await getLessonSessions();
  const completedLessonIds = new Set(
    sessions
      .filter((session) => session.completedAt !== null && lessonIds.has(session.lessonId))
      .map((session) => session.lessonId)
  );
  const nextLesson = MANDARIN_LESSONS.find((lesson) => !completedLessonIds.has(lesson.id));
  if (nextLesson) {
    return {
      kind: 'lesson',
      lessonId: nextLesson.id,
      title: nextLesson.title,
      subtitle: nextLesson.subtitle,
      minutes: profile.dailyMinutes,
      completedLessons: completedLessonIds.size,
      totalLessons: MANDARIN_LESSONS.length,
    };
  }

  const packDeck = await getPackDeck(MANDARIN_PACK.id);
  const deck = packDeck ? await getDeckById(packDeck.deckId) : null;
  if (deck) {
    const due = await getCardsDueForReview(deck.id, { includeNew: false, now });
    if (due.length > 0) {
      return {
        kind: 'review',
        deckId: deck.id,
        deckName: deck.name,
        dueCount: due.length,
        minutes: Math.max(3, Math.ceil(due.length * 0.5)),
      };
    }
  }

  const last = latestCompleted(sessions);
  if (!last) return { kind: 'setup' };
  const lesson = MANDARIN_LESSONS.find((item) => item.id === last.lessonId);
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
  };
}
