import { CardWithReview } from '../storage/database';
import { Quality } from '../models/types';
import { SM2Result } from './spacedRepetition';

export type Mode = 'daily' | 'freeflow';

export interface SessionSnapshot {
  cards: CardWithReview[];
  currentIndex: number;
  isFlipped: boolean;
  stats: { reviewed: number };
}

export interface AdvanceResult {
  cards: CardWithReview[];
  currentIndex: number;
  isFlipped: boolean;
  isComplete: boolean;
  stats: { reviewed: number };
}

/**
 * Releases held Again cards only once their durable due timestamp has passed.
 */
export function splitDueRelearningCards<T extends { next_review_date: string }>(
  cards: readonly T[],
  nowMs: number
): { due: T[]; waiting: T[] } {
  const due: T[] = [];
  const waiting: T[] = [];
  for (const card of cards) {
    if (new Date(card.next_review_date).getTime() <= nowMs) due.push(card);
    else waiting.push(card);
  }
  return { due, waiting };
}

/**
 * Returns the in-memory card after a rating. This must be used before
 * re-queueing an Again card so a later rating in the same session sees the
 * post-lapse schedule rather than the stale pre-lapse one.
 */
export function applySchedulingResult(
  card: CardWithReview,
  result: SM2Result,
  reviewedAt: string
): CardWithReview {
  return {
    ...card,
    ease_factor: result.easeFactor,
    interval: result.interval,
    repetitions: result.repetitions,
    learning_step: result.learningStep,
    lapses: result.lapses,
    leeched: result.leeched,
    next_review_date: result.nextReviewDate,
    last_review_date: reviewedAt,
  };
}

export function advanceOnFlip(
  snapshot: SessionSnapshot,
  mode: Mode
): AdvanceResult {
  const { cards, currentIndex, isFlipped, stats } = snapshot;

  if (!isFlipped) {
    return { cards, currentIndex, isFlipped: true, stats, isComplete: false };
  }

  if (mode === 'daily') {
    return { cards, currentIndex, isFlipped: true, stats, isComplete: false };
  }

  const newStats = { reviewed: stats.reviewed + 1 };
  const nextIndex = currentIndex + 1;
  if (nextIndex >= cards.length) {
    return { cards, currentIndex, isFlipped: false, stats: newStats, isComplete: true };
  }
  return { cards, currentIndex: nextIndex, isFlipped: false, stats: newStats, isComplete: false };
}

export function advanceOnSwipeLeft(
  snapshot: SessionSnapshot,
  mode: Mode
): AdvanceResult {
  const { cards, currentIndex, isFlipped, stats } = snapshot;

  if (!isFlipped) {
    return { cards, currentIndex, isFlipped, stats, isComplete: false };
  }

  const newStats = { reviewed: stats.reviewed + 1 };
  const nextIndex = currentIndex + 1;
  if (nextIndex >= cards.length) {
    return { cards, currentIndex, isFlipped: false, stats: newStats, isComplete: true };
  }
  return { cards, currentIndex: nextIndex, isFlipped: false, stats: newStats, isComplete: false };
}

export function advanceOnSwipeRight(
  snapshot: SessionSnapshot
): AdvanceResult {
  const { cards, currentIndex, isFlipped, stats } = snapshot;

  if (!isFlipped) {
    return { cards, currentIndex, isFlipped, stats, isComplete: false };
  }

  return { cards, currentIndex, isFlipped: false, stats, isComplete: false };
}

export function advanceOnRate(
  snapshot: SessionSnapshot,
  quality: Quality
): AdvanceResult {
  const { cards, currentIndex, isFlipped, stats } = snapshot;

  if (quality === 0) {
    // Again is scheduled for a future relearning timestamp and held outside
    // the active queue. Re-inserting it immediately would defeat the timeout.
    const remaining = cards.filter((_, index) => index !== currentIndex);
    const nextIndex = currentIndex < remaining.length ? currentIndex : 0;
    return {
      cards: remaining,
      currentIndex: nextIndex,
      isFlipped: false,
      stats,
      isComplete: false,
    };
  }

  const newStats = { reviewed: stats.reviewed + 1 };
  const nextIndex = currentIndex + 1;
  if (nextIndex >= cards.length) {
    return { cards, currentIndex, isFlipped: false, stats: newStats, isComplete: true };
  }
  return { cards, currentIndex: nextIndex, isFlipped: false, stats: newStats, isComplete: false };
}
