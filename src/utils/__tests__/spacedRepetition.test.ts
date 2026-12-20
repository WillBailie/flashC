import {
  calculateSM2,
  LEECH_THRESHOLD,
  MAX_INTERVAL_DAYS,
  RELEARNING_DELAY_MINUTES,
  scheduleReview,
} from '../spacedRepetition';

const reviewedAt = new Date(2026, 11, 20, 9, 0, 0);

describe('scheduleReview', () => {
  test('Again creates a durable ten-minute relearning step instead of a day interval', () => {
    const result = scheduleReview(
      { easeFactor: 2.5, interval: 10, repetitions: 5 },
      'again',
      { reviewedAt }
    );

    expect(result.interval).toBe(0);
    expect(result.repetitions).toBe(0);
    expect(result.learningStep).toBe(1);
    expect(result.lapses).toBe(1);
    expect(result.easeFactor).toBeCloseTo(2.3);
    expect(new Date(result.nextReviewDate).getTime()).toBe(
      reviewedAt.getTime() + RELEARNING_DELAY_MINUTES * 60 * 1000
    );
  });

  test('repeated Again inside one lapse episode does not compound ease or lapses', () => {
    const first = scheduleReview(
      { easeFactor: 2.5, interval: 10, repetitions: 5 },
      'again',
      { reviewedAt }
    );
    const second = scheduleReview(
      {
        easeFactor: first.easeFactor,
        interval: first.interval,
        repetitions: first.repetitions,
        learningStep: first.learningStep,
        lapses: first.lapses,
        leeched: first.leeched,
      },
      'again',
      { reviewedAt: new Date(reviewedAt.getTime() + 60_000) }
    );

    expect(second.easeFactor).toBeCloseTo(first.easeFactor);
    expect(second.lapses).toBe(first.lapses);
    expect(second.learningStep).toBe(1);
    expect(second.nextReviewDate).not.toBe(first.nextReviewDate);
  });

  test('a successful relearning review graduates back to day intervals', () => {
    const relearned = scheduleReview(
      { easeFactor: 2.3, interval: 0, repetitions: 0, learningStep: 1, lapses: 1 },
      'good',
      { reviewedAt }
    );

    expect(relearned.learningStep).toBe(0);
    expect(relearned.repetitions).toBe(1);
    expect(relearned.interval).toBe(2);
    expect(relearned.lapses).toBe(1);
    expect(new Date(relearned.nextReviewDate).getDate()).toBe(22);
  });

  test('Hard, Good and Easy have immediately distinct first intervals', () => {
    const state = { easeFactor: 2.5, interval: 0, repetitions: 0 };
    const hard = scheduleReview(state, 'hard', { reviewedAt });
    const good = scheduleReview(state, 'good', { reviewedAt });
    const easy = scheduleReview(state, 'easy', { reviewedAt });

    expect(hard.repetitions).toBe(1);
    expect(good.repetitions).toBe(1);
    expect(easy.repetitions).toBe(1);
    expect(hard.interval).toBe(1);
    expect(good.interval).toBe(2);
    expect(easy.interval).toBe(3);
    expect(hard.interval).toBeLessThan(good.interval);
    expect(good.interval).toBeLessThan(easy.interval);
  });

  test('second successful reviews keep all passing grades distinct', () => {
    const state = { easeFactor: 2.5, interval: 2, repetitions: 1 };
    const hard = scheduleReview(state, 'hard', { reviewedAt });
    const good = scheduleReview(state, 'good', { reviewedAt });
    const easy = scheduleReview(state, 'easy', { reviewedAt });

    expect([hard.interval, good.interval, easy.interval]).toEqual([5, 6, 8]);
    expect(good.easeFactor).toBe(2.5);
    expect(hard.easeFactor).toBeLessThan(2.5);
    expect(easy.easeFactor).toBeGreaterThan(2.5);
  });

  test('mature intervals use ease and preserve Hard <= Good <= Easy', () => {
    const state = { easeFactor: 2.5, interval: 10, repetitions: 5 };
    const hard = scheduleReview(state, 'hard', { reviewedAt });
    const good = scheduleReview(state, 'good', { reviewedAt });
    const easy = scheduleReview(state, 'easy', { reviewedAt });

    expect(good.interval).toBe(25);
    expect(hard.interval).toBe(20);
    expect(easy.interval).toBe(33);
    expect(hard.interval).toBeLessThan(good.interval);
    expect(good.interval).toBeLessThan(easy.interval);
  });

  test('ease never drops below 1.3 or rises above 3.0', () => {
    const low = scheduleReview(
      { easeFactor: 1.3, interval: 10, repetitions: 5 },
      'again',
      { reviewedAt }
    );
    expect(low.easeFactor).toBe(1.3);

    let result = { easeFactor: 2.9, interval: 10, repetitions: 5, learningStep: 0, lapses: 0, leeched: false };
    for (let index = 0; index < 4; index += 1) {
      const next = scheduleReview(
        {
          easeFactor: result.easeFactor,
          interval: result.interval,
          repetitions: result.repetitions,
          learningStep: result.learningStep,
          lapses: result.lapses,
          leeched: result.leeched,
        },
        'easy',
        { reviewedAt }
      );
      result = {
        easeFactor: next.easeFactor,
        interval: next.interval,
        repetitions: next.repetitions,
        learningStep: next.learningStep,
        lapses: next.lapses,
        leeched: next.leeched,
      };
    }
    expect(result.easeFactor).toBe(3.0);
  });

  test('the fourth distinct lapse marks a card as a leech', () => {
    const result = scheduleReview(
      {
        easeFactor: 2.5,
        interval: 10,
        repetitions: 5,
        lapses: LEECH_THRESHOLD - 1,
      },
      'again',
      { reviewedAt }
    );

    expect(result.lapses).toBe(LEECH_THRESHOLD);
    expect(result.leeched).toBe(true);
  });

  test('interval fuzz is deterministic, bounded, and keeps rating order', () => {
    const state = { easeFactor: 2.5, interval: 10, repetitions: 5 };
    const options = { reviewedAt, fuzzSeed: 'card-42' };
    const first = scheduleReview(state, 'good', options);
    const second = scheduleReview(state, 'good', options);
    expect(second.interval).toBe(first.interval);
    expect(first.interval).toBeGreaterThanOrEqual(24);
    expect(first.interval).toBeLessThanOrEqual(26);

    const hard = scheduleReview(state, 'hard', options);
    const good = scheduleReview(state, 'good', options);
    const easy = scheduleReview(state, 'easy', options);
    expect(hard.interval).toBeLessThan(good.interval);
    expect(good.interval).toBeLessThan(easy.interval);
  });

  test('intervals keep local time-of-day instead of snapping to midnight', () => {
    const late = new Date(2026, 11, 20, 23, 59, 0);
    const result = scheduleReview(
      { easeFactor: 2.5, interval: 0, repetitions: 0 },
      'hard',
      { reviewedAt: late }
    );
    const due = new Date(result.nextReviewDate);
    expect(due.getDate()).toBe(21);
    expect(due.getHours()).toBe(23);
    expect(due.getMinutes()).toBe(59);
  });

  test('intervals are capped at the configured maximum', () => {
    const result = scheduleReview(
      { easeFactor: 3, interval: 30000, repetitions: 10 },
      'good',
      { reviewedAt }
    );
    expect(result.interval).toBeLessThanOrEqual(MAX_INTERVAL_DAYS);
  });

  test('invalid review timestamps are rejected', () => {
    expect(() =>
      scheduleReview(
        { easeFactor: 2.5, interval: 1, repetitions: 1 },
        'good',
        { reviewedAt: 'not a date' }
      )
    ).toThrow('Invalid review timestamp');
  });
});

describe('calculateSM2 compatibility wrapper', () => {
  test('maps a failed quality to the relearning path', () => {
    const result = calculateSM2(2.5, 10, 5, 0, { reviewedAt });
    expect(result.interval).toBe(0);
    expect(result.repetitions).toBe(0);
    expect(result.learningStep).toBe(1);
  });

  test('maps quality 3 to Hard and quality 5 to Easy at revision time', () => {
    const hard = calculateSM2(2.5, 10, 5, 3, { reviewedAt });
    const good = calculateSM2(2.5, 10, 5, 4, { reviewedAt });
    const easy = calculateSM2(2.5, 10, 5, 5, { reviewedAt });
    expect(hard.interval).toBeLessThan(good.interval);
    expect(good.interval).toBeLessThan(easy.interval);
  });
});
