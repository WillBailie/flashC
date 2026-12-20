import { advanceOnFlip, advanceOnSwipeLeft, advanceOnSwipeRight, advanceOnRate, applySchedulingResult, SessionSnapshot, splitDueRelearningCards } from '../practiceSession';
import { CardWithReview } from '../../storage/database';
import { previewRating } from '../ratings';

function makeCard(id: number): CardWithReview {
  return {
    id, deck_id: 1, front_text: `front${id}`, back_text: `back${id}`,
    template_id: null, field_values: null, created_at: '', modified_at: '',
    ease_factor: 2.5, interval: 0, repetitions: 0,
    learning_step: 0, lapses: 0, leeched: false,
    next_review_date: '', last_review_date: null,
  };
}

function snap(overrides: Partial<SessionSnapshot> = {}): SessionSnapshot {
  return {
    cards: [makeCard(1), makeCard(2)],
    currentIndex: 0,
    isFlipped: false,
    stats: { reviewed: 0 },
    ...overrides,
  };
}

describe('advanceOnFlip', () => {
  test('daily mode, front → flips to back, index unchanged', () => {
    const result = advanceOnFlip(snap({ isFlipped: false }), 'daily');
    expect(result.isFlipped).toBe(true);
    expect(result.currentIndex).toBe(0);
    expect(result.stats.reviewed).toBe(0);
    expect(result.isComplete).toBe(false);
  });

  test('daily mode, back → no-op (waits for rating button)', () => {
    const result = advanceOnFlip(snap({ isFlipped: true }), 'daily');
    expect(result.isFlipped).toBe(true);
    expect(result.currentIndex).toBe(0);
    expect(result.stats.reviewed).toBe(0);
    expect(result.isComplete).toBe(false);
  });

  test('freeflow, front → flips to back', () => {
    const result = advanceOnFlip(snap({ isFlipped: false }), 'freeflow');
    expect(result.isFlipped).toBe(true);
    expect(result.currentIndex).toBe(0);
    expect(result.stats.reviewed).toBe(0);
    expect(result.isComplete).toBe(false);
  });

  test('freeflow, back → advances to next card, increments reviewed', () => {
    const result = advanceOnFlip(snap({ isFlipped: true }), 'freeflow');
    expect(result.isFlipped).toBe(false);
    expect(result.currentIndex).toBe(1);
    expect(result.stats.reviewed).toBe(1);
    expect(result.isComplete).toBe(false);
  });

  test('freeflow, back on last card → session complete', () => {
    const result = advanceOnFlip(
      snap({ isFlipped: true, currentIndex: 1 }),
      'freeflow'
    );
    expect(result.isComplete).toBe(true);
    expect(result.stats.reviewed).toBe(1);
    expect(result.isFlipped).toBe(false);
  });
});

describe('advanceOnSwipeLeft', () => {
  test('daily, back → advances, isFlipped false, stats incremented', () => {
    const result = advanceOnSwipeLeft(snap({ isFlipped: true }), 'daily');
    expect(result.isFlipped).toBe(false);
    expect(result.currentIndex).toBe(1);
    expect(result.stats.reviewed).toBe(1);
    expect(result.isComplete).toBe(false);
  });

  test('freeflow, back → advances, stats incremented', () => {
    const result = advanceOnSwipeLeft(snap({ isFlipped: true }), 'freeflow');
    expect(result.isFlipped).toBe(false);
    expect(result.currentIndex).toBe(1);
    expect(result.stats.reviewed).toBe(1);
    expect(result.isComplete).toBe(false);
  });

  test('front → no-op', () => {
    const result = advanceOnSwipeLeft(snap({ isFlipped: false }), 'daily');
    expect(result.isFlipped).toBe(false);
    expect(result.currentIndex).toBe(0);
    expect(result.stats.reviewed).toBe(0);
    expect(result.isComplete).toBe(false);
  });

  test('last card back → complete', () => {
    const result = advanceOnSwipeLeft(
      snap({ isFlipped: true, currentIndex: 1 }),
      'daily'
    );
    expect(result.isComplete).toBe(true);
    expect(result.stats.reviewed).toBe(1);
  });
});

describe('advanceOnSwipeRight', () => {
  test('back → flips to front, index unchanged, stats unchanged', () => {
    const result = advanceOnSwipeRight(snap({ isFlipped: true }));
    expect(result.isFlipped).toBe(false);
    expect(result.currentIndex).toBe(0);
    expect(result.stats.reviewed).toBe(0);
    expect(result.isComplete).toBe(false);
  });

  test('front → no-op', () => {
    const result = advanceOnSwipeRight(snap({ isFlipped: false }));
    expect(result.isFlipped).toBe(false);
    expect(result.currentIndex).toBe(0);
    expect(result.stats.reviewed).toBe(0);
  });

  test('stats never increment', () => {
    const result = advanceOnSwipeRight(snap({ isFlipped: true, stats: { reviewed: 5 } }));
    expect(result.stats.reviewed).toBe(5);
  });
});

describe('advanceOnRate', () => {
  test('quality>0: advances to next card, stats incremented', () => {
    const result = advanceOnRate(snap({ isFlipped: true }), 3);
    expect(result.isFlipped).toBe(false);
    expect(result.currentIndex).toBe(1);
    expect(result.stats.reviewed).toBe(1);
    expect(result.isComplete).toBe(false);
  });

  test('quality=0 (Again): card leaves the active queue and stats do not increment', () => {
    const result = advanceOnRate(snap({ isFlipped: true }), 0);
    expect(result.isFlipped).toBe(false);
    expect(result.currentIndex).toBe(0);
    expect(result.stats.reviewed).toBe(0);
    expect(result.isComplete).toBe(false);
    expect(result.cards.map((card) => card.id)).toEqual([2]);
  });

  test('quality=0 on last card: index wraps to the next remaining card, NOT complete', () => {
    const result = advanceOnRate(
      snap({ isFlipped: true, currentIndex: 1 }),
      0
    );
    expect(result.isFlipped).toBe(false);
    expect(result.currentIndex).toBe(0);
    expect(result.stats.reviewed).toBe(0);
    expect(result.isComplete).toBe(false);
    expect(result.cards.map((card) => card.id)).toEqual([1]);
  });

  test('quality>0 on last card: complete', () => {
    const result = advanceOnRate(
      snap({ isFlipped: true, currentIndex: 1 }),
      3
    );
    expect(result.isComplete).toBe(true);
    expect(result.stats.reviewed).toBe(1);
  });

  test('quality=0 with single card: stays at index 0, not complete', () => {
    const singleSnap = snap({ cards: [makeCard(1)], currentIndex: 0, isFlipped: true });
    const result = advanceOnRate(singleSnap, 0);
    expect(result.currentIndex).toBe(0);
    expect(result.isComplete).toBe(false);
    expect(result.cards).toEqual([]);
  });

  test('quality=0 removes the failed card and preserves the others', () => {
    const s = snap({ cards: [makeCard(1), makeCard(2), makeCard(3)], currentIndex: 0, isFlipped: true });
    const result = advanceOnRate(s, 0);
    expect(result.cards.map(c => c.id)).toEqual([2, 3]);
  });
});

describe('Again (quality=0) card-identity swap — regression for flash bug', () => {
  /** The bug: When "Again" is rated, advanceOnRate keeps currentIndex the same
   *  (the next card slides into position) and sets isFlipped=false. But the
   *  PracticeScreen used key={currentIndex} on the FlipCard wrapper, so React
   *  reused the SAME component instance. Its rotation shared value was at 180°
   *  (showing the back), and the useEffect animated rotation from 180→0 —
   *  during which the new card's answer was visible.
   *
   *  Fix: key={currentCard?.id}. When the card identity at the same index
   *  changes, React unmounts/remounts FlipCard, resetting rotation to 0
   *  instantly. These tests verify the invariant that makes the fix correct:
   *  after "Again", result.cards[result.currentIndex] MUST be a different
   *  card than the one the user just rated. The failed card is held outside
   *  the active queue until its timed relearning slot. */

  test('Again on first of 3 cards: index stays 0 but card is different', () => {
    const cards = [makeCard(10), makeCard(20), makeCard(30)];
    const originalCard = cards[0];
    const s = snap({ cards, currentIndex: 0, isFlipped: true });

    const result = advanceOnRate(s, 0);

    expect(result.currentIndex).toBe(0);
    expect(result.isFlipped).toBe(false);
    expect(result.cards[0].id).not.toBe(originalCard.id);
    expect(result.cards[0].id).toBe(20); // card 20 slid into position 0
    expect(result.cards.some((card) => card.id === 10)).toBe(false);
  });

  test('Again on middle of 3 cards: index stays 1 but card is different', () => {
    const cards = [makeCard(10), makeCard(20), makeCard(30)];
    const originalCard = cards[1];
    const s = snap({ cards, currentIndex: 1, isFlipped: true });

    const result = advanceOnRate(s, 0);

    expect(result.currentIndex).toBe(1);
    expect(result.isFlipped).toBe(false);
    expect(result.cards[1].id).not.toBe(originalCard.id);
    expect(result.cards[1].id).toBe(30); // card 30 slid into position 1
    expect(result.cards.some((card) => card.id === 20)).toBe(false);
  });

  test('Again on last card: index wraps to 0 and card is not the rated card', () => {
    const cards = [makeCard(10), makeCard(20), makeCard(30)];
    const originalCard = cards[2];
    const s = snap({ cards, currentIndex: 2, isFlipped: true });

    const result = advanceOnRate(s, 0);

    expect(result.currentIndex).toBe(0);
    expect(result.isFlipped).toBe(false);
    expect(result.cards[0].id).not.toBe(originalCard.id);
    expect(result.cards[0].id).toBe(10);
    expect(result.cards.some((card) => card.id === 30)).toBe(false);
  });

  test('Again removes only the failed card and preserves the others', () => {
    const cards = [makeCard(1), makeCard(2), makeCard(3), makeCard(4), makeCard(5)];
    const s = snap({ cards, currentIndex: 2, isFlipped: true });

    const result = advanceOnRate(s, 0);

    expect(result.currentIndex).toBe(2);
    expect(result.cards.map(c => c.id)).toEqual([1, 2, 4, 5]);
  });
});

describe('timed relearning release', () => {
  const baseTime = new Date(2026, 11, 20, 9, 0, 0).getTime();
  const learningCard = {
    ...makeCard(99),
    next_review_date: new Date(baseTime + 10 * 60 * 1000).toISOString(),
    learning_step: 1,
  };

  test('holds a failed card before its due time', () => {
    const result = splitDueRelearningCards([learningCard], baseTime + 9 * 60 * 1000);
    expect(result.due).toEqual([]);
    expect(result.waiting.map((card) => card.id)).toEqual([99]);
  });

  test('releases a failed card exactly when its relearn delay has elapsed', () => {
    const result = splitDueRelearningCards([learningCard], baseTime + 10 * 60 * 1000);
    expect(result.due.map((card) => card.id)).toEqual([99]);
    expect(result.waiting).toEqual([]);
  });
});

describe('example data should survive front→back flip', () => {
  /** The rule: clear example data only when the card index changes OR session ends.
   *  A front→back flip keeps the same card — example must persist so the
   *  translation is visible on the back face. */
  function signalsClearExample(result: { currentIndex: number; isComplete: boolean }, previousIndex: number): boolean {
    return result.currentIndex !== previousIndex || result.isComplete;
  }

  test('daily mode, front→back flip: does NOT signal clear (same card)', () => {
    const s = snap({ isFlipped: false, currentIndex: 0 });
    const result = advanceOnFlip(s, 'daily');
    expect(signalsClearExample(result, s.currentIndex)).toBe(false);
    expect(result.isFlipped).toBe(true); // stayed on same card, just flipped
  });

  test('daily mode, back tap: does NOT signal clear (daily mode stays)', () => {
    const s = snap({ isFlipped: true, currentIndex: 0 });
    const result = advanceOnFlip(s, 'daily');
    expect(signalsClearExample(result, s.currentIndex)).toBe(false);
    expect(result.isFlipped).toBe(true); // waits for rating button
  });

  test('freeflow, front→back flip: does NOT signal clear (same card)', () => {
    const s = snap({ isFlipped: false, currentIndex: 0 });
    const result = advanceOnFlip(s, 'freeflow');
    expect(signalsClearExample(result, s.currentIndex)).toBe(false);
    expect(result.isFlipped).toBe(true);
  });

  test('freeflow, back tap: DOES signal clear (advances to next card)', () => {
    const s = snap({ isFlipped: true, currentIndex: 0 });
    const result = advanceOnFlip(s, 'freeflow');
    expect(signalsClearExample(result, s.currentIndex)).toBe(true);
    expect(result.isFlipped).toBe(false);
    expect(result.currentIndex).toBe(1);
  });

  test('freeflow, last card back tap: DOES signal clear (session complete)', () => {
    const s = snap({ isFlipped: true, currentIndex: 1 });
    const result = advanceOnFlip(s, 'freeflow');
    expect(signalsClearExample(result, s.currentIndex)).toBe(true);
    expect(result.isComplete).toBe(true);
  });

  test('swipe-left on back: always signals clear (new card)', () => {
    const s = snap({ isFlipped: true, currentIndex: 0 });
    const result = advanceOnSwipeLeft(s, 'daily');
    expect(signalsClearExample(result, s.currentIndex)).toBe(true);
  });

  test('rate (not Again): always signals clear (new card)', () => {
    const s = snap({ isFlipped: true, currentIndex: 0 });
    const result = advanceOnRate(s, 3);
    expect(signalsClearExample(result, s.currentIndex)).toBe(true);
  });
});

describe('swipe-right peek → flip → advance flow', () => {
  test('peek (swipe-right on back) flips to front, stays on same card', () => {
    const s = snap({ isFlipped: true, currentIndex: 0, stats: { reviewed: 2 } });
    const result = advanceOnSwipeRight(s);
    expect(result.isFlipped).toBe(false);
    expect(result.currentIndex).toBe(0);
    expect(result.stats.reviewed).toBe(2);
    expect(result.isComplete).toBe(false);
  });

  test('after peek, flip to back keeps same card', () => {
    const s = snap({ isFlipped: false, currentIndex: 0 });
    const peekResult = advanceOnSwipeRight(s);
    expect(peekResult.isFlipped).toBe(false); // already front, no-op

    const flipResult = advanceOnFlip(peekResult, 'freeflow');
    expect(flipResult.isFlipped).toBe(true);
    expect(flipResult.currentIndex).toBe(0);
  });

  test('after peek then flip, swipe-left advances in daily', () => {
    const s = snap({ isFlipped: true, currentIndex: 0, stats: { reviewed: 0 } });
    const afterPeek = advanceOnSwipeRight(s); // isFlipped: false
    const afterFlip = advanceOnFlip(afterPeek, 'daily'); // isFlipped: true
    expect(afterFlip.isFlipped).toBe(true);
    expect(afterFlip.currentIndex).toBe(0);

    const advance = advanceOnSwipeLeft(afterFlip, 'daily');
    expect(advance.isFlipped).toBe(false);
    expect(advance.currentIndex).toBe(1);
    expect(advance.stats.reviewed).toBe(1);
  });

  test('after peek then flip, tap advances in freeflow', () => {
    const s = snap({ isFlipped: true, currentIndex: 0, stats: { reviewed: 0 } });
    const afterPeek = advanceOnSwipeRight(s); // isFlipped: false
    const afterFlip = advanceOnFlip(afterPeek, 'freeflow'); // isFlipped: true
    expect(afterFlip.isFlipped).toBe(true);
    expect(afterFlip.currentIndex).toBe(0);

    const advance = advanceOnFlip(afterFlip, 'freeflow');
    expect(advance.isFlipped).toBe(false);
    expect(advance.currentIndex).toBe(1);
    expect(advance.stats.reviewed).toBe(1);
  });

  test('advanceOnSwipeRight does not increment stats even with high count', () => {
    const s = snap({ isFlipped: true, stats: { reviewed: 99 } });
    const result = advanceOnSwipeRight(s);
    expect(result.stats.reviewed).toBe(99);
  });

  test('advanceOnSwipeRight on last card does not complete session', () => {
    const s = snap({ isFlipped: true, currentIndex: 1, stats: { reviewed: 0 } });
    const result = advanceOnSwipeRight(s);
    expect(result.isComplete).toBe(false);
    expect(result.currentIndex).toBe(1);
    expect(result.isFlipped).toBe(false);
  });
});

describe('Again then Good scheduling chain', () => {
  test('updating the in-memory card after Again prevents a stale long interval', () => {
    const mature = makeCard(10);
    mature.ease_factor = 2.5;
    mature.interval = 10;
    mature.repetitions = 5;
    mature.last_review_date = '2026-12-01T09:00:00.000Z';

    const reviewedAt = '2026-12-20T09:00:00.000Z';
    const again = previewRating(mature, 'again');
    const afterAgain = applySchedulingResult(mature, again, reviewedAt);
    expect(afterAgain.interval).toBe(0);
    expect(afterAgain.repetitions).toBe(0);
    expect(afterAgain.learning_step).toBe(1);
    expect(afterAgain.ease_factor).toBeCloseTo(2.3);
    expect(afterAgain.last_review_date).toBe(reviewedAt);

    const first = advanceOnRate(
      { cards: [afterAgain, makeCard(2)], currentIndex: 0, isFlipped: true, stats: { reviewed: 0 } },
      0
    );
    expect(first.cards.map((card) => card.id)).toEqual([2]);
    const heldForRelearning = afterAgain;
    expect(heldForRelearning.interval).toBe(0);
    expect(heldForRelearning.learning_step).toBe(1);

    const goodAfterAgain = previewRating(heldForRelearning, 'good');
    expect(goodAfterAgain.interval).toBe(2);
    expect(goodAfterAgain.repetitions).toBe(1);
    expect(goodAfterAgain.learningStep).toBe(0);
    expect(goodAfterAgain.lapses).toBe(1);

    // The stale pre-lapse snapshot would have produced a 25-day interval,
    // bypassing the required relearning step entirely.
    expect(previewRating(mature, 'good').interval).toBe(25);
  });
});
