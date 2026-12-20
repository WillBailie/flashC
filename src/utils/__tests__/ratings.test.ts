import { previewAllRatings, previewRating, RATING_QUALITY } from '../ratings';
import { calculateSM2, RELEARNING_DELAY_MINUTES } from '../spacedRepetition';

describe('review rating semantics', () => {
  const reviewedAt = new Date(2026, 11, 20, 9, 30, 0);

  test('Again is the only lapse; Hard is a successful, effortful grade', () => {
    expect(RATING_QUALITY).toEqual({
      again: 0,
      hard: 3,
      good: 4,
      easy: 5,
    });

    const state = { ease_factor: 2.5, interval: 10, repetitions: 5 };
    const again = previewRating(state, 'again', { reviewedAt });
    expect(again.repetitions).toBe(0);
    expect(again.interval).toBe(0);
    expect(again.learningStep).toBe(1);
    expect(new Date(again.nextReviewDate).getTime()).toBe(
      reviewedAt.getTime() + RELEARNING_DELAY_MINUTES * 60 * 1000
    );

    const hard = previewRating(state, 'hard', { reviewedAt });
    const good = previewRating(state, 'good', { reviewedAt });
    const easy = previewRating(state, 'easy', { reviewedAt });
    expect(hard.repetitions).toBe(6);
    expect(good.repetitions).toBe(6);
    expect(easy.repetitions).toBe(6);
    expect(hard.interval).toBe(20);
    expect(good.interval).toBe(25);
    expect(easy.interval).toBe(33);
  });

  test('previews use the same scheduler and timestamp as the rating path', () => {
    const state = { ease_factor: 1.9, interval: 6, repetitions: 2 };
    const options = { reviewedAt, fuzzSeed: 17 };
    const previews = previewAllRatings(state, options);

    for (const rating of ['again', 'hard', 'good', 'easy'] as const) {
      expect(previews[rating]).toEqual(
        calculateSM2(
          state.ease_factor,
          state.interval,
          state.repetitions,
          RATING_QUALITY[rating],
          options
        )
      );
    }
  });

  test('all passing preview intervals are distinct', () => {
    const previews = previewAllRatings(
      { ease_factor: 2.5, interval: 10, repetitions: 5 },
      { reviewedAt }
    );
    expect(new Set([
      previews.hard.interval,
      previews.good.interval,
      previews.easy.interval,
    ]).size).toBe(3);
  });
});
