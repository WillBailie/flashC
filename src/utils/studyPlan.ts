export type NewCardAdmissionReason =
  | 'available'
  | 'daily_limit_reached'
  | 'no_new_cards'
  | 'limit_zero'
  | 'backlog_paused'
  | 'backlog_throttled'
  | 'retention_paused'
  | 'retention_reduced';

export interface NewCardAdmissionInput {
  baseLimit: number;
  introducedToday: number;
  availableNewCards: number;
  dueCount: number;
  /** Rolling daily-review success rate (quality >= 3), when enough history exists. */
  recentSuccessRate?: number | null;
  recentReviewCount?: number;
}

export interface NewCardAdmission {
  allowed: number;
  remainingBaseBudget: number;
  dailyCapacity: number;
  duePressure: number;
  backlogFactor: number;
  retentionFactor: number;
  reason: NewCardAdmissionReason;
}

const MIN_DAILY_REVIEW_CAPACITY = 20;
const REVIEWS_PER_NEW_CARD_CAPACITY = 3;
const COMFORTABLE_DUE_PRESSURE = 0.75;
const PAUSE_DUE_PRESSURE = 1.5;
const MIN_RETENTION_SAMPLE = 10;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * One admission policy for every source of new cards. It deliberately favours
 * retention: new material is throttled before a large backlog is allowed to
 * grow, but a normal due load no longer pushes every new word behind all due
 * work for the entire session.
 */
export function computeNewCardAdmission(input: NewCardAdmissionInput): NewCardAdmission {
  const baseLimit = Number.isFinite(input.baseLimit)
    ? Math.max(0, Math.floor(input.baseLimit))
    : 0;
  const introducedToday = Number.isFinite(input.introducedToday)
    ? Math.max(0, Math.floor(input.introducedToday))
    : 0;
  const availableNewCards = Number.isFinite(input.availableNewCards)
    ? Math.max(0, Math.floor(input.availableNewCards))
    : 0;
  const dueCount = Number.isFinite(input.dueCount) ? Math.max(0, input.dueCount) : 0;
  const remainingBaseBudget = Math.max(0, baseLimit - introducedToday);
  const dailyCapacity = Math.max(
    MIN_DAILY_REVIEW_CAPACITY,
    baseLimit * REVIEWS_PER_NEW_CARD_CAPACITY
  );
  const duePressure = dueCount / dailyCapacity;

  let backlogFactor = 1;
  if (duePressure > COMFORTABLE_DUE_PRESSURE) {
    backlogFactor = clamp01(
      (PAUSE_DUE_PRESSURE - duePressure) /
        (PAUSE_DUE_PRESSURE - COMFORTABLE_DUE_PRESSURE)
    );
  }

  const sampleSize = input.recentReviewCount ?? 0;
  const recentSuccessRate = input.recentSuccessRate;
  let retentionFactor = 1;
  if (
    sampleSize >= MIN_RETENTION_SAMPLE &&
    recentSuccessRate !== null &&
    recentSuccessRate !== undefined
  ) {
    if (recentSuccessRate < 0.7) retentionFactor = 0;
    else if (recentSuccessRate < 0.8) retentionFactor = 0.5;
    else if (recentSuccessRate < 0.9) retentionFactor = 0.8;
  }

  let allowed = Math.min(
    availableNewCards,
    Math.floor(remainingBaseBudget * backlogFactor * retentionFactor)
  );
  if (allowed < 0) allowed = 0;

  let reason: NewCardAdmissionReason = 'available';
  if (baseLimit === 0) reason = 'limit_zero';
  else if (availableNewCards === 0) reason = 'no_new_cards';
  else if (remainingBaseBudget === 0) reason = 'daily_limit_reached';
  else if (retentionFactor === 0) reason = 'retention_paused';
  else if (backlogFactor === 0) reason = 'backlog_paused';
  else if (allowed === 0) reason = 'backlog_paused';
  else if (retentionFactor < 1) reason = 'retention_reduced';
  else if (backlogFactor < 1) reason = 'backlog_throttled';

  return {
    allowed,
    remainingBaseBudget,
    dailyCapacity,
    duePressure,
    backlogFactor,
    retentionFactor,
    reason,
  };
}

/**
 * Places admitted new cards evenly among due reviews. Due cards keep their
 * priority order; new cards are no longer reachable only after every overdue
 * card has been answered.
 */
export function interleaveNewCards<T>(
  dueCards: readonly T[],
  newCards: readonly T[]
): T[] {
  if (newCards.length === 0) return [...dueCards];
  if (dueCards.length === 0) return [...newCards];

  const result: T[] = [];
  let nextNew = 0;
  for (let dueIndex = 0; dueIndex < dueCards.length; dueIndex += 1) {
    result.push(dueCards[dueIndex]);
    while (
      nextNew < newCards.length &&
      dueIndex + 1 >=
        Math.ceil(((nextNew + 1) * dueCards.length) / newCards.length)
    ) {
      result.push(newCards[nextNew]);
      nextNew += 1;
    }
  }
  while (nextNew < newCards.length) {
    result.push(newCards[nextNew]);
    nextNew += 1;
  }
  return result;
}

function dailyHash(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Picks unseen cards fairly across decks and rotates the order by local day.
 * Oldest-created-first was deterministic, but a large old backlog in one deck
 * could permanently hide every newly added word in another.
 */
export function selectNewCardsForDay<T extends { id: number; deck_id: number }>(
  cards: readonly T[],
  localDateKey: string,
  limit: number
): T[] {
  const allowed = Math.max(0, Math.floor(limit));
  if (allowed === 0) return [];

  const groups = new Map<number, T[]>();
  for (const card of cards) {
    const group = groups.get(card.deck_id);
    if (group) group.push(card);
    else groups.set(card.deck_id, [card]);
  }
  const deckIds = [...groups.keys()].sort(
    (a, b) =>
      dailyHash(`${localDateKey}:deck:${a}`) - dailyHash(`${localDateKey}:deck:${b}`) ||
      a - b
  );
  for (const deckId of deckIds) {
    groups.get(deckId)!.sort(
      (a, b) =>
        dailyHash(`${localDateKey}:card:${a.id}`) - dailyHash(`${localDateKey}:card:${b.id}`) ||
        a.id - b.id
    );
  }

  const selected: T[] = [];
  let round = 0;
  while (selected.length < allowed) {
    let addedThisRound = false;
    for (const deckId of deckIds) {
      const card = groups.get(deckId)![round];
      if (!card) continue;
      selected.push(card);
      addedThisRound = true;
      if (selected.length >= allowed) break;
    }
    if (!addedThisRound) break;
    round += 1;
  }
  return selected;
}
