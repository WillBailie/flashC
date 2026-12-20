import { Quality, ReviewRating } from '../models/types';

export interface SM2Result {
  easeFactor: number;
  interval: number;
  repetitions: number;
  learningStep: number;
  lapses: number;
  leeched: boolean;
  nextReviewDate: string;
}

export interface SchedulingState {
  easeFactor: number;
  interval: number;
  repetitions: number;
  learningStep?: number;
  lapses?: number;
  leeched?: boolean;
}

export interface SchedulingOptions {
  /** The instant the learner actually answered. Defaults to the current time. */
  reviewedAt?: Date | string | number;
  /**
   * Stable per-card seed for deterministic interval fuzz. The same seed is
   * used for all preview buttons so their displayed intervals are accurate.
   */
  fuzzSeed?: string | number;
  /** Optional state overrides for the compatibility `calculateSM2` entrypoint. */
  learningStep?: number;
  lapses?: number;
  leeched?: boolean;
}

/**
 * How the four user-facing ratings map onto the SM-2 quality scale.
 * Hard is a successful (but effortful) recall; only Again is a lapse.
 */
export const RATING_QUALITY: Record<ReviewRating, Quality> = {
  again: 0,
  hard: 3,
  good: 4,
  easy: 5,
};

export const RELEARNING_DELAY_MINUTES = 10;
export const MIN_EASE_FACTOR = 1.3;
export const MAX_EASE_FACTOR = 3.0;
export const MAX_INTERVAL_DAYS = 36500;
export const LEECH_THRESHOLD = 4;

const FIRST_INTERVAL_DAYS: Record<Exclude<ReviewRating, 'again'>, number> = {
  hard: 1,
  good: 2,
  easy: 3,
};

const INTERVAL_FUZZ_RANGE = 0.05;

function asDate(value: Date | string | number | undefined): Date {
  const date = value === undefined ? new Date() : new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error('Invalid review timestamp');
  return date;
}

function clampEase(value: number): number {
  return Math.min(MAX_EASE_FACTOR, Math.max(MIN_EASE_FACTOR, value));
}

/** Small, stable hash used only for reproducible interval fuzz. */
function stableFraction(seed: string | number): number {
  const text = String(seed);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 0xffffffff;
}

/**
 * Adds up to +/-5% to mature intervals. The same seed and interval bucket
 * produce the same result on every device, while cards introduced together
 * spread across nearby days instead of forming one review spike.
 */
function fuzzInterval(interval: number, options: SchedulingOptions): number {
  if (interval < 4 || options.fuzzSeed === undefined) return interval;
  const fraction = stableFraction(`${options.fuzzSeed}:${interval}`);
  const factor = 1 - INTERVAL_FUZZ_RANGE + fraction * INTERVAL_FUZZ_RANGE * 2;
  return Math.max(1, Math.round(interval * factor));
}

function dayInterval(reviewedAt: Date, days: number): string {
  const due = new Date(reviewedAt.getTime());
  due.setDate(due.getDate() + days);
  return due.toISOString();
}

function minuteInterval(reviewedAt: Date, minutes: number): string {
  return new Date(reviewedAt.getTime() + minutes * 60 * 1000).toISOString();
}

/**
 * Calculates what a learner should see next.
 *
 * - Again is a short, durable relearning step rather than a one-day gap.
 * - Repeated Again presses inside one lapse episode do not compound ease.
 * - Hard, Good and Easy produce distinct intervals immediately.
 * - Long intervals get deterministic fuzz to avoid synchronized spikes.
 * - Calendar intervals keep the local time of day, so "2 days" means two
 *   calendar days rather than a few minutes before the next midnight.
 */
export function scheduleReview(
  state: SchedulingState,
  rating: ReviewRating,
  options: SchedulingOptions = {}
): SM2Result {
  const reviewedAt = asDate(options.reviewedAt);
  const learningStep = state.learningStep ?? 0;
  const lapses = state.lapses ?? 0;
  let easeFactor = clampEase(state.easeFactor);
  let leeched = state.leeched ?? false;

  if (rating === 'again') {
    if (learningStep === 0) {
      easeFactor = clampEase(easeFactor - 0.2);
      if (state.repetitions > 0) {
        const nextLapses = lapses + 1;
        leeched = leeched || nextLapses >= LEECH_THRESHOLD;
        return {
          easeFactor,
          interval: 0,
          repetitions: 0,
          learningStep: 1,
          lapses: nextLapses,
          leeched,
          nextReviewDate: minuteInterval(reviewedAt, RELEARNING_DELAY_MINUTES),
        };
      }
    }
    return {
      easeFactor,
      interval: 0,
      repetitions: 0,
      learningStep: 1,
      lapses,
      leeched,
      nextReviewDate: minuteInterval(reviewedAt, RELEARNING_DELAY_MINUTES),
    };
  }

  const easeAdjustment =
    rating === 'hard' ? -0.14 : rating === 'easy' ? 0.1 : 0;
  easeFactor = clampEase(easeFactor + easeAdjustment);

  // A successful recall during relearning graduates straight back to days.
  const firstReview = learningStep > 0 || state.repetitions === 0;
  let hardInterval: number;
  let goodInterval: number;
  let easyInterval: number;

  if (firstReview) {
    hardInterval = FIRST_INTERVAL_DAYS.hard;
    goodInterval = FIRST_INTERVAL_DAYS.good;
    easyInterval = FIRST_INTERVAL_DAYS.easy;
  } else {
    const goodBase =
      state.repetitions === 1
        ? 6
        : Math.max(1, Math.round(state.interval * state.easeFactor));
    hardInterval = Math.max(1, Math.round(goodBase * 0.8));
    goodInterval = goodBase;
    easyInterval = Math.max(goodInterval + 1, Math.round(goodBase * 1.3));

    hardInterval = fuzzInterval(hardInterval, options);
    goodInterval = fuzzInterval(goodInterval, options);
    easyInterval = fuzzInterval(easyInterval, options);
  }

  goodInterval = Math.min(goodInterval, MAX_INTERVAL_DAYS - 1);
  hardInterval = Math.max(1, Math.min(hardInterval, goodInterval - 1));
  easyInterval = Math.max(
    goodInterval + 1,
    Math.min(easyInterval, MAX_INTERVAL_DAYS)
  );
  const interval = rating === 'hard' ? hardInterval : rating === 'easy' ? easyInterval : goodInterval;

  return {
    easeFactor,
    interval,
    repetitions: firstReview ? 1 : state.repetitions + 1,
    learningStep: 0,
    lapses,
    leeched,
    nextReviewDate: dayInterval(reviewedAt, interval),
  };
}

/**
 * Backwards-compatible quantity-based entrypoint. The app uses the four
 * ratings through `scheduleReview`; this wrapper is useful for migrations and
 * tests that only have a numeric SM-2 quality.
 */
export function calculateSM2(
  currentEaseFactor: number,
  currentInterval: number,
  currentRepetitions: number,
  quality: Quality,
  options: SchedulingOptions = {}
): SM2Result {
  const rating: ReviewRating =
    quality < 3 ? 'again' : quality === 3 ? 'hard' : quality === 4 ? 'good' : 'easy';
  return scheduleReview(
    {
      easeFactor: currentEaseFactor,
      interval: currentInterval,
      repetitions: currentRepetitions,
      learningStep: options.learningStep,
      lapses: options.lapses,
      leeched: options.leeched,
    },
    rating,
    options
  );
}
