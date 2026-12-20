import {
  computeNewCardAdmission,
  interleaveNewCards,
  selectNewCardsForDay,
} from '../studyPlan';

const baseInput = {
  baseLimit: 10,
  introducedToday: 0,
  availableNewCards: 50,
  dueCount: 0,
  recentSuccessRate: null,
  recentReviewCount: 0,
};

describe('computeNewCardAdmission', () => {
  test('admits the full remaining budget at a comfortable due load', () => {
    const result = computeNewCardAdmission(baseInput);
    expect(result.allowed).toBe(10);
    expect(result.reason).toBe('available');
    expect(result.backlogFactor).toBe(1);
    expect(result.retentionFactor).toBe(1);
  });

  test('subtracts cards already introduced today', () => {
    const result = computeNewCardAdmission({
      ...baseInput,
      introducedToday: 4,
    });
    expect(result.allowed).toBe(6);
    expect(result.remainingBaseBudget).toBe(6);
  });

  test('throttles new cards as due pressure rises', () => {
    const result = computeNewCardAdmission({ ...baseInput, dueCount: 30 });
    expect(result.duePressure).toBe(1);
    expect(result.backlogFactor).toBeLessThan(1);
    expect(result.backlogFactor).toBeGreaterThan(0);
    expect(result.allowed).toBe(6);
    expect(result.reason).toBe('backlog_throttled');
  });

  test('pauses new cards when the backlog exceeds the safe range', () => {
    const result = computeNewCardAdmission({ ...baseInput, dueCount: 45 });
    expect(result.duePressure).toBe(1.5);
    expect(result.backlogFactor).toBe(0);
    expect(result.allowed).toBe(0);
    expect(result.reason).toBe('backlog_paused');
  });

  test('does not lower the allowance from a tiny retention sample', () => {
    const result = computeNewCardAdmission({
      ...baseInput,
      recentSuccessRate: 0.4,
      recentReviewCount: 4,
    });
    expect(result.allowed).toBe(10);
  });

  test('reduces and then pauses new cards when recent recall is poor', () => {
    const reduced = computeNewCardAdmission({
      ...baseInput,
      recentSuccessRate: 0.75,
      recentReviewCount: 20,
    });
    expect(reduced.retentionFactor).toBe(0.5);
    expect(reduced.allowed).toBe(5);
    expect(reduced.reason).toBe('retention_reduced');

    const paused = computeNewCardAdmission({
      ...baseInput,
      recentSuccessRate: 0.6,
      recentReviewCount: 20,
    });
    expect(paused.retentionFactor).toBe(0);
    expect(paused.allowed).toBe(0);
    expect(paused.reason).toBe('retention_paused');
  });

  test('reports structural reasons before workload reasons', () => {
    expect(computeNewCardAdmission({ ...baseInput, baseLimit: 0 }).reason).toBe('limit_zero');
    expect(
      computeNewCardAdmission({ ...baseInput, availableNewCards: 0 }).reason
    ).toBe('no_new_cards');
    expect(
      computeNewCardAdmission({ ...baseInput, introducedToday: 10 }).reason
    ).toBe('daily_limit_reached');
  });

  test('never admits more cards than exist', () => {
    const result = computeNewCardAdmission({
      ...baseInput,
      availableNewCards: 3,
    });
    expect(result.allowed).toBe(3);
  });
});

describe('interleaveNewCards', () => {
  test('spreads new cards evenly among due reviews', () => {
    const due = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9'];
    const fresh = ['n1', 'n2', 'n3'];
    expect(interleaveNewCards(due, fresh)).toEqual([
      'd1', 'd2', 'd3', 'n1',
      'd4', 'd5', 'd6', 'n2',
      'd7', 'd8', 'd9', 'n3',
    ]);
  });

  test('returns due cards unchanged when there are no new cards', () => {
    expect(interleaveNewCards(['d1', 'd2'], [])).toEqual(['d1', 'd2']);
  });

  test('returns only new cards when nothing is due', () => {
    expect(interleaveNewCards([], ['n1', 'n2'])).toEqual(['n1', 'n2']);
  });

  test('does not drop cards when new cards outnumber due cards', () => {
    const result = interleaveNewCards(['d1'], ['n1', 'n2', 'n3']);
    expect(result).toHaveLength(4);
    expect(new Set(result).size).toBe(4);
    expect(result[0]).toBe('d1');
  });
});

describe('selectNewCardsForDay', () => {
  const cards = [
    { id: 1, deck_id: 10 },
    { id: 2, deck_id: 10 },
    { id: 3, deck_id: 10 },
    { id: 4, deck_id: 10 },
    { id: 5, deck_id: 20 },
    { id: 6, deck_id: 20 },
    { id: 7, deck_id: 30 },
  ];

  test('gives every deck a turn before selecting a second card from one', () => {
    const selected = selectNewCardsForDay(cards, '2026-12-20', 3);
    expect(selected).toHaveLength(3);
    expect(new Set(selected.map((card) => card.deck_id)).size).toBe(3);
  });

  test('is stable for the same day and never duplicates cards', () => {
    const first = selectNewCardsForDay(cards, '2026-12-20', 5);
    const second = selectNewCardsForDay(cards, '2026-12-20', 5);
    expect(second).toEqual(first);
    expect(new Set(first.map((card) => card.id)).size).toBe(first.length);
  });

  test('returns nothing for a zero limit and supports more than one round', () => {
    expect(selectNewCardsForDay(cards, '2026-12-20', 0)).toEqual([]);
    expect(selectNewCardsForDay(cards, '2026-12-20', 6)).toHaveLength(6);
  });
});
