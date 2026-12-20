import { ReviewEvent } from '../../models/types';
import { computeStudyAnalytics } from '../reviewAnalytics';

function makeEvent(id: number, overrides: Partial<ReviewEvent> = {}): ReviewEvent {
  return {
    id,
    cardId: 1,
    mode: 'daily',
    rating: 'good',
    quality: 4,
    wasNew: false,
    reviewedAt: '2026-12-20T09:00:00.000Z',
    reviewedLocalDate: '2026-12-20',
    easeFactorBefore: 2.5,
    intervalBefore: 1,
    repetitionsBefore: 1,
    nextReviewBefore: '2026-12-20T00:00:00.000Z',
    easeFactorAfter: 2.5,
    intervalAfter: 6,
    repetitionsAfter: 2,
    nextReviewAfter: '2026-12-26T00:00:00.000Z',
    sessionId: null,
    durationMs: null,
    ...overrides,
  };
}

const NOW = new Date(2026, 11, 20, 12, 0, 0);

describe('computeStudyAnalytics', () => {
  test('one card reviewed on consecutive days builds a multi-day streak', () => {
    const events = [
      makeEvent(1, { reviewedLocalDate: '2026-12-18' }),
      makeEvent(2, { reviewedLocalDate: '2026-12-19' }),
      makeEvent(3, { reviewedLocalDate: '2026-12-20' }),
    ];
    const analytics = computeStudyAnalytics(events, NOW);
    expect(analytics.streak).toBe(3);
    expect(analytics.activeToday).toBe(true);
  });

  test('a yesterday-only streak stays alive but does not claim activity today', () => {
    const events = [
      makeEvent(1, { reviewedLocalDate: '2026-12-18' }),
      makeEvent(2, { reviewedLocalDate: '2026-12-19' }),
    ];
    const analytics = computeStudyAnalytics(events, NOW);
    expect(analytics.streak).toBe(2);
    expect(analytics.activeToday).toBe(false);
  });

  test('a missing day breaks the streak', () => {
    const events = [
      makeEvent(1, { reviewedLocalDate: '2026-12-17' }),
      makeEvent(2, { reviewedLocalDate: '2026-12-20' }),
    ];
    expect(computeStudyAnalytics(events, NOW).streak).toBe(1);
  });

  test('successful daily cards are distinct; lapses and freeflow are only attempts', () => {
    const events = [
      makeEvent(1, { cardId: 10 }),
      makeEvent(2, { cardId: 10 }),
      makeEvent(3, { cardId: 11 }),
      makeEvent(4, { cardId: 12, rating: 'again', quality: 0, intervalAfter: 1, repetitionsAfter: 0 }),
      makeEvent(5, { cardId: 13, mode: 'freeflow', rating: null, quality: null }),
    ];
    const analytics = computeStudyAnalytics(events, NOW);
    expect(analytics.reviewsToday).toBe(2);
    expect(analytics.attemptsToday).toBe(5);
  });

  test('new cards are counted once even after multiple attempts', () => {
    const events = [
      makeEvent(1, { cardId: 21, wasNew: true }),
      makeEvent(2, { cardId: 21, wasNew: false }),
      makeEvent(3, { cardId: 22, wasNew: true }),
      makeEvent(4, { cardId: 23, mode: 'freeflow', wasNew: true }),
    ];
    expect(computeStudyAnalytics(events, NOW).newCardsIntroducedToday).toBe(2);
  });

  test('long-interval recall is computed only from mature daily reviews', () => {
    const events = [
      makeEvent(1, { intervalBefore: 30, quality: 4 }),
      makeEvent(2, { intervalBefore: 21, quality: 3 }),
      makeEvent(3, { intervalBefore: 60, quality: 0 }),
      makeEvent(4, { intervalBefore: 60, quality: 5, mode: 'freeflow' }),
      makeEvent(5, { intervalBefore: 6, quality: 5 }),
    ];
    const analytics = computeStudyAnalytics(events, NOW);
    expect(analytics.longIntervalReviewCount).toBe(3);
    expect(analytics.longIntervalSuccessRate).toBeCloseTo(2 / 3);
  });

  test('no mature reviews returns a null rate rather than fake success', () => {
    const analytics = computeStudyAnalytics([makeEvent(1, { intervalBefore: 6 })], NOW);
    expect(analytics.longIntervalReviewCount).toBe(0);
    expect(analytics.longIntervalSuccessRate).toBeNull();
  });

  test('recent recall is limited to the last 28 days and ignores freeflow', () => {
    const old = new Date(NOW.getTime() - 40 * 24 * 60 * 60 * 1000).toISOString();
    const analytics = computeStudyAnalytics(
      [
        makeEvent(1, { reviewedAt: '2026-12-20T09:00:00.000Z', quality: 4 }),
        makeEvent(2, { reviewedAt: '2026-12-19T09:00:00.000Z', quality: 0, rating: 'again' }),
        makeEvent(3, { reviewedAt: old, quality: 0, rating: 'again' }),
        makeEvent(4, { mode: 'freeflow', quality: null, rating: null }),
      ],
      NOW
    );

    expect(analytics.recentReviewCount).toBe(2);
    expect(analytics.recentSuccessRate).toBeCloseTo(0.5);
  });

  test('no recent daily reviews returns a null recent success rate', () => {
    const analytics = computeStudyAnalytics([], NOW);
    expect(analytics.recentReviewCount).toBe(0);
    expect(analytics.recentSuccessRate).toBeNull();
  });
});
