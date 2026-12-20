import { previewAllRatings, previewRating, RATING_QUALITY } from '../ratings';
import { calculateSM2 } from '../spacedRepetition';

describe('review rating semantics', () => {
  test('Again is the only lapse; Hard is a successful, effortful grade', () => {
    expect(RATING_QUALITY).toEqual({
      again: 0,
      hard: 3,
      good: 4,
      easy: 5,
    });

    const state = { ease_factor: 2.5, interval: 10, repetitions: 5 };
    const again = previewRating(state, 'again');
    expect(again.repetitions).toBe(0);
    expect(again.interval).toBe(1);

    for (const rating of ['hard', 'good', 'easy'] as const) {
      const result = previewRating(state, rating);
      expect(result.repetitions).toBe(6);
      expect(result.interval).toBe(25);
    }
  });

  test('previews use the same real SM-2 calculation as the rating path', () => {
    const state = { ease_factor: 1.9, interval: 6, repetitions: 2 };
    const previews = previewAllRatings(state);

    for (const rating of ['again', 'hard', 'good', 'easy'] as const) {
      expect(previews[rating]).toEqual(
        calculateSM2(state.ease_factor, state.interval, state.repetitions, RATING_QUALITY[rating])
      );
    }
  });
});
