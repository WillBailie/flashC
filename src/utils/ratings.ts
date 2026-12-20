import { Quality, ReviewRating } from '../models/types';
import { calculateSM2, SM2Result } from './spacedRepetition';

export const REVIEW_RATINGS: readonly ReviewRating[] = [
  'again',
  'hard',
  'good',
  'easy',
];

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

export interface RatingState {
  ease_factor: number;
  interval: number;
  repetitions: number;
}

export function previewRating(state: RatingState, rating: ReviewRating): SM2Result {
  return calculateSM2(
    state.ease_factor,
    state.interval,
    state.repetitions,
    RATING_QUALITY[rating]
  );
}

export function previewAllRatings(state: RatingState): Record<ReviewRating, SM2Result> {
  return {
    again: previewRating(state, 'again'),
    hard: previewRating(state, 'hard'),
    good: previewRating(state, 'good'),
    easy: previewRating(state, 'easy'),
  };
}
