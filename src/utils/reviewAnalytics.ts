import { ReviewEvent } from '../models/types';
import { startOfLocalDay, toLocalDateKey } from './dates';

export interface StudyAnalytics {
  /** Consecutive active local-calendar days, ending today or yesterday. */
  streak: number;
  activeToday: boolean;
  /** Distinct cards with at least one successful daily rating today. */
  reviewsToday: number;
  /** All logged attempts today, including lapses and freeflow exposures. */
  attemptsToday: number;
  /** Distinct cards that had their first daily review today. */
  newCardsIntroducedToday: number;
  /** Daily reviews of cards whose previous interval was at least 21 days. */
  longIntervalReviewCount: number;
  /** Share of those mature reviews that were successful; null when there is no data. */
  longIntervalSuccessRate: number | null;
  /** Daily review attempts in the last 28 days, used to calibrate new-card admission. */
  recentReviewCount: number;
  /** Successful share of those recent daily attempts; null when there are none. */
  recentSuccessRate: number | null;
}

const RECENT_REVIEW_WINDOW_DAYS = 28;

export function computeStudyAnalytics(
  events: readonly ReviewEvent[],
  now: Date = new Date()
): StudyAnalytics {
  const activeDates = new Set<string>();
  for (const event of events) {
    if (event.reviewedLocalDate) activeDates.add(event.reviewedLocalDate);
  }

  const todayKey = toLocalDateKey(now);
  const activeToday = activeDates.has(todayKey);

  // A streak should survive an unfinished today, exactly like the old UI implied.
  let cursor = startOfLocalDay(now);
  if (!activeToday) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (activeDates.has(toLocalDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const todayEvents = events.filter((event) => event.reviewedLocalDate === todayKey);
  const reviewedCards = new Set<number>();
  const newCards = new Set<number>();
  for (const event of todayEvents) {
    if (
      event.mode === 'daily' &&
      event.quality !== null &&
      event.quality >= 3
    ) {
      reviewedCards.add(event.cardId);
    }
    if (event.mode === 'daily' && event.wasNew) {
      newCards.add(event.cardId);
    }
  }

  const longIntervalEvents = events.filter(
    (event) =>
      event.mode === 'daily' &&
      event.quality !== null &&
      event.intervalBefore >= 21
  );
  const longIntervalSuccesses = longIntervalEvents.filter(
    (event) => (event.quality ?? 0) >= 3
  ).length;

  const recentCutoff = now.getTime() - RECENT_REVIEW_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const recentEvents = events.filter((event) => {
    if (event.mode !== 'daily' || event.quality === null) return false;
    const reviewedAt = new Date(event.reviewedAt).getTime();
    return Number.isFinite(reviewedAt) && reviewedAt >= recentCutoff && reviewedAt <= now.getTime();
  });
  const recentSuccesses = recentEvents.filter((event) => (event.quality ?? 0) >= 3).length;

  return {
    streak,
    activeToday,
    reviewsToday: reviewedCards.size,
    attemptsToday: todayEvents.length,
    newCardsIntroducedToday: newCards.size,
    longIntervalReviewCount: longIntervalEvents.length,
    longIntervalSuccessRate:
      longIntervalEvents.length > 0
        ? longIntervalSuccesses / longIntervalEvents.length
        : null,
    recentReviewCount: recentEvents.length,
    recentSuccessRate:
      recentEvents.length > 0 ? recentSuccesses / recentEvents.length : null,
  };
}
