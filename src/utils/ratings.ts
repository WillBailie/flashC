import { ReviewRating } from '../models/types';
import {
  RATING_QUALITY,
  SchedulingOptions,
  scheduleReview,
  SM2Result,
} from './spacedRepetition';

export { RATING_QUALITY };

export const REVIEW_RATINGS: readonly ReviewRating[] = [
  'again',
  'hard',
  'good',
  'easy',
];

/** Shape shared by practice cards and the ratings preview API. */
export interface RatingState {
  ease_factor: number;
  interval: number;
  repetitions: number;
  learning_step?: number;
  lapses?: number;
  leeched?: boolean | number;
}

export function previewRating(
  state: RatingState,
  rating: ReviewRating,
  options: SchedulingOptions = {}
): SM2Result {
  return scheduleReview(
    {
      easeFactor: state.ease_factor,
      interval: state.interval,
      repetitions: state.repetitions,
      learningStep: state.learning_step,
      lapses: state.lapses,
      leeched: Boolean(state.leeched),
    },
    rating,
    options
  );
}

export function previewAllRatings(
  state: RatingState,
  options: SchedulingOptions = {}
): Record<ReviewRating, SM2Result> {
  const sharedOptions: SchedulingOptions = {
    ...options,
    reviewedAt: options.reviewedAt ?? new Date(),
  };
  return {
    again: previewRating(state, 'again', sharedOptions),
    hard: previewRating(state, 'hard', sharedOptions),
    good: previewRating(state, 'good', sharedOptions),
    easy: previewRating(state, 'easy', sharedOptions),
  };
}
