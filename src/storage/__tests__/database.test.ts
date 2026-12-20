import * as database from '../database';
import { Deck, Card, ReviewRating } from '../../models/types';
import { previewRating } from '../../utils/ratings';
import { toLocalDateKey } from '../../utils/dates';

async function getCardState(cardId: number) {
  const card = await database.getCardById(cardId);
  const review = await database.getReviewByCardId(cardId);
  if (!card || !review) throw new Error('card/review missing in test');
  return {
    ...card,
    ease_factor: review.ease_factor,
    interval: review.interval,
    repetitions: review.repetitions,
    learning_step: review.learning_step,
    lapses: review.lapses,
    leeched: Boolean(review.leeched),
    next_review_date: review.next_review_date,
    last_review_date: review.last_review_date,
  };
}

async function clearReviewEvents() {
  const events = await database.getAllReviewEvents();
  const db = await database.getDatabase();
  for (const event of events) {
    await db.runAsync('DELETE FROM review_events WHERE id = ?', [event.id]);
  }
}

describe('Database Operations', () => {
  beforeAll(async () => {
    await database.getDatabase();
  });

  beforeEach(async () => {
    await clearReviewEvents();
  });

  describe('Deck operations', () => {
    let deck: Deck;

    test('createDeck creates a new deck', async () => {
      deck = await database.createDeck('Test Deck', 'Test Description');
      expect(deck.id).toBeDefined();
      expect(deck.name).toBe('Test Deck');
      expect(deck.description).toBe('Test Description');
      expect(deck.created_at).toBeDefined();
    });

    test('getAllDecks returns all decks', async () => {
      const decks = await database.getAllDecks();
      expect(decks.length).toBeGreaterThanOrEqual(1);
      expect(decks.some((d) => d.id === deck.id)).toBe(true);
    });

    test('getDeckById returns correct deck', async () => {
      const found = await database.getDeckById(deck.id);
      expect(found).not.toBeNull();
      expect(found!.name).toBe('Test Deck');
    });

    test('getDeckById returns null for non-existent deck', async () => {
      const found = await database.getDeckById(99999);
      expect(found).toBeNull();
    });

    test('updateDeck updates deck fields', async () => {
      await database.updateDeck(deck.id, 'Updated Deck', 'Updated Desc');
      const updated = await database.getDeckById(deck.id);
      expect(updated!.name).toBe('Updated Deck');
      expect(updated!.description).toBe('Updated Desc');
      deck = updated!;
    });

    test('deleteDeck removes a deck', async () => {
      const tempDeck = await database.createDeck('To Delete', '');
      await database.deleteDeck(tempDeck.id);
      const found = await database.getDeckById(tempDeck.id);
      expect(found).toBeNull();
    });

    test('createDeck with language param', async () => {
      const d = await database.createDeck('Lang Deck', '', 'zh-CN');
      expect(d.language).toBe('zh-CN');
      await database.deleteDeck(d.id);
    });

    test('createDeck with only name defaults description and language', async () => {
      const d = await database.createDeck('Minimal');
      expect(d.description).toBe('');
      expect(d.language).toBe('');
      await database.deleteDeck(d.id);
    });

    test('updateDeck with language param sets language', async () => {
      const d = await database.createDeck('Lang Test', '', 'en');
      await database.updateDeck(d.id, 'Updated', 'Desc', 'fr');
      const updated = await database.getDeckById(d.id);
      expect(updated!.language).toBe('fr');
      await database.deleteDeck(d.id);
    });

    test('updateDeck without language preserves existing language', async () => {
      const d = await database.createDeck('Preserve', '', 'ja');
      await database.updateDeck(d.id, 'New Name', 'New Desc');
      const updated = await database.getDeckById(d.id);
      expect(updated!.language).toBe('ja');
      await database.deleteDeck(d.id);
    });
  });

  describe('Card operations', () => {
    let deck: Deck;
    let card: Card;

    beforeAll(async () => {
      deck = await database.createDeck('Card Test Deck', '');
    });

    afterAll(async () => {
      await database.deleteDeck(deck.id);
    });

    test('createCard creates a new card with a review record', async () => {
      card = await database.createCard(deck.id, 'Front Text', 'Back Text');
      expect(card.id).toBeDefined();
      expect(card.deck_id).toBe(deck.id);
      expect(card.front_text).toBe('Front Text');
      expect(card.back_text).toBe('Back Text');

      const review = await database.getReviewByCardId(card.id);
      expect(review).not.toBeNull();
      expect(review!.ease_factor).toBe(2.5);
      expect(review!.interval).toBe(0);
      expect(review!.repetitions).toBe(0);
    });

    test('getCardsByDeckId returns cards for a deck', async () => {
      await database.createCard(deck.id, 'Card 2 Front', 'Card 2 Back');
      const cards = await database.getCardsByDeckId(deck.id);
      expect(cards.length).toBe(2);
    });

    test('getCardById returns correct card', async () => {
      const found = await database.getCardById(card.id);
      expect(found).not.toBeNull();
      expect(found!.front_text).toBe('Front Text');
    });

    test('updateCard modifies card text', async () => {
      await database.updateCard(card.id, 'Updated Front', 'Updated Back');
      const updated = await database.getCardById(card.id);
      expect(updated!.front_text).toBe('Updated Front');
      expect(updated!.back_text).toBe('Updated Back');
    });

    test('deleteCard removes a card', async () => {
      const tempCard = await database.createCard(deck.id, 'Temp', 'Temp');
      await database.deleteCard(tempCard.id);
      const found = await database.getCardById(tempCard.id);
      expect(found).toBeNull();
    });

    test('cascade delete: deleting a deck removes its cards', async () => {
      const cascadeDeck = await database.createDeck('Cascade', '');
      await database.createCard(cascadeDeck.id, 'F', 'B');
      await database.deleteDeck(cascadeDeck.id);
      const cards = await database.getCardsByDeckId(cascadeDeck.id);
      expect(cards.length).toBe(0);
    });

    test('deleting template sets card template_id to NULL', async () => {
      const template = await database.createTemplate('Cascade Test');
      const deck = await database.createDeck('Cascade Deck', '');
      const card = await database.createCard(deck.id, 'F', 'B', template.id);
      expect(card.template_id).toBe(template.id);
      await database.deleteTemplate(template.id);
      const updated = await database.getCardById(card.id);
      expect(updated!.template_id).toBeNull();
      await database.deleteDeck(deck.id);
    });

    test('createCard without templateId uses default template', async () => {
      const deck = await database.createDeck('Default Template Test', '');
      const card = await database.createCard(deck.id, 'NoTemplate', 'Back');
      expect(card.template_id).toBeGreaterThan(0);
      const template = await database.getTemplateById(card.template_id!);
      expect(template!.name).toBe('Basic');
      await database.deleteDeck(deck.id);
    });

    test('updateCard can set template_id to null', async () => {
      const deck = await database.createDeck('Null Template', '');
      const card = await database.createCard(deck.id, 'F', 'B');
      await database.updateCard(card.id, 'F2', 'B2', undefined);
      const updated = await database.getCardById(card.id);
      expect(updated!.template_id).toBeNull();
      await database.deleteDeck(deck.id);
    });

    test('card with extra field_values not in template is handled', async () => {
      const deck = await database.createDeck('Extra Fields', '');
      const card = await database.createCard(
        deck.id, 'hello', 'hola', undefined,
        { Front: 'hello', Back: 'hola', Extra: 'unused' }
      );
      const parsed = JSON.parse(card.field_values!);
      expect(parsed.Front).toBe('hello');
      expect(parsed.Extra).toBe('unused');
      await database.deleteDeck(deck.id);
    });
  });

  describe('Review operations', () => {
    let deck: Deck;
    let card: Card;
    let dueCard: Card;

    beforeAll(async () => {
      deck = await database.createDeck('Review Deck', '');
      card = await database.createCard(deck.id, 'Review Front', 'Review Back');
      dueCard = await database.createCard(deck.id, 'Due Front', 'Due Back');
    });

    afterAll(async () => {
      await database.deleteDeck(deck.id);
    });

    test('updateReview updates review stats', async () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(0, 0, 0, 0);

      await database.updateReview(card.id, 2.6, 1, 1, tomorrow.toISOString());

      const review = await database.getReviewByCardId(card.id);
      expect(review!.ease_factor).toBe(2.6);
      expect(review!.interval).toBe(1);
      expect(review!.repetitions).toBe(1);
      expect(review!.next_review_date).toBe(tomorrow.toISOString());
      expect(review!.last_review_date).toBeDefined();
    });

    test('getCardsDueForReview returns cards past their review date', async () => {
      const cards = await database.getCardsDueForReview(deck.id);
      expect(cards.length).toBeGreaterThanOrEqual(1);
      expect(cards.some((c) => c.id === dueCard.id)).toBe(true);
    });

    test('getCardsDueForReview filters by deck', async () => {
      const otherDeck = await database.createDeck('Other', '');
      const otherCard = await database.createCard(otherDeck.id, 'OF', 'OB');
      try {
        const cards = await database.getCardsDueForReview(deck.id);
        expect(cards.some((c) => c.id === otherCard.id)).toBe(false);
      } finally {
        await database.deleteDeck(otherDeck.id);
      }
    });
  });

  describe('Import operations', () => {
    let deck: Deck;

    beforeAll(async () => {
      deck = await database.createDeck('Import Deck', '');
    });

    afterAll(async () => {
      await database.deleteDeck(deck.id);
    });

    test('importCards bulk imports cards', async () => {
      const count = await database.importCards(deck.id, [
        { front_text: 'one', back_text: 'uno' },
        { front_text: 'two', back_text: 'dos' },
        { front_text: 'three', back_text: 'tres' },
      ]);
      expect(count).toBe(3);

      const cards = await database.getCardsByDeckId(deck.id);
      expect(cards.length).toBe(3);
    });
  });

  describe('Deck stats', () => {
    let deck: Deck;

    beforeAll(async () => {
      deck = await database.createDeck('Stats Deck', '');
      await database.createCard(deck.id, 'F1', 'B1');
      await database.createCard(deck.id, 'F2', 'B2');
    });

    afterAll(async () => {
      await database.deleteDeck(deck.id);
    });

    test('getDeckStats returns correct counts', async () => {
      const stats = await database.getDeckStats(deck.id);
      expect(stats.totalCards).toBe(2);
      expect(stats.newCards).toBe(2);
    });

    test('getDeckStats returns zero for non-existent deck', async () => {
      const stats = await database.getDeckStats(99999);
      expect(stats.totalCards).toBe(0);
      expect(stats.newCards).toBe(0);
      expect(stats.dueCards).toBe(0);
    });
  });

  describe('Template operations', () => {
    test('getDefaultTemplateId returns the seeded Basic template', async () => {
      const id = await database.getDefaultTemplateId();
      expect(id).toBeGreaterThan(0);
    });

    test('getAllTemplates returns at least the Basic template', async () => {
      const templates = await database.getAllTemplates();
      expect(templates.length).toBeGreaterThanOrEqual(1);
      expect(templates.some((t) => t.name === 'Basic')).toBe(true);
    });

    test('getTemplateFields returns fields for Basic template', async () => {
      const defaultId = await database.getDefaultTemplateId();
      const fields = await database.getTemplateFields(defaultId);
      expect(fields.length).toBe(2);
      expect(fields.some((f) => f.name === 'Front' && f.side === 'front')).toBe(true);
      expect(fields.some((f) => f.name === 'Back' && f.side === 'back')).toBe(true);
    });

    test('createTemplate creates a custom template', async () => {
      const template = await database.createTemplate('Chinese Vocab');
      expect(template.name).toBe('Chinese Vocab');
      expect(template.id).toBeGreaterThan(0);
    });

    test('addTemplateField adds a field to a template', async () => {
      const template = await database.createTemplate('Test Fields');
      const field = await database.addTemplateField(template.id, 'Hanzi', 'front', 0);
      expect(field.name).toBe('Hanzi');
      expect(field.side).toBe('front');
      expect(field.position).toBe(0);

      const field2 = await database.addTemplateField(template.id, 'Pinyin', 'back', 0);
      expect(field2.side).toBe('back');

      const fields = await database.getTemplateFields(template.id);
      expect(fields.length).toBe(2);
    });

    test('deleteTemplateField removes a field', async () => {
      const template = await database.createTemplate('Field Delete');
      const field = await database.addTemplateField(template.id, 'Extra', 'front', 0);
      await database.deleteTemplateField(field.id);
      const fields = await database.getTemplateFields(template.id);
      expect(fields.length).toBe(0);
    });

    test('deleteTemplate removes a template', async () => {
      const template = await database.createTemplate('To Delete');
      await database.deleteTemplate(template.id);
      const templates = await database.getAllTemplates();
      expect(templates.some((t) => t.id === template.id)).toBe(false);
    });

    test('getTemplateById returns template for valid ID', async () => {
      const defaultId = await database.getDefaultTemplateId();
      const template = await database.getTemplateById(defaultId);
      expect(template).not.toBeNull();
      expect(template!.name).toBe('Basic');
    });

    test('getTemplateById returns null for non-existent ID', async () => {
      const template = await database.getTemplateById(99999);
      expect(template).toBeNull();
    });

    test('getDefaultTemplate returns the seeded Basic template', async () => {
      const template = await database.getDefaultTemplate();
      expect(template).toBeDefined();
      expect(template.name).toBe('Basic');
    });

    test('template fields preserve side position ordering', async () => {
      const template = await database.createTemplate('Order Test');
      await database.addTemplateField(template.id, 'First', 'front', 0);
      await database.addTemplateField(template.id, 'Second', 'front', 1);
      await database.addTemplateField(template.id, 'Third', 'back', 0);
      const fields = await database.getTemplateFields(template.id);
      const frontFields = fields.filter((f) => f.side === 'front');
      const backFields = fields.filter((f) => f.side === 'back');
      expect(frontFields.map((f) => f.position)).toEqual([0, 1]);
      expect(backFields.map((f) => f.position)).toEqual([0]);
      await database.deleteTemplate(template.id);
    });
  });

  describe('Card with template', () => {
    test('createCard with template and field values', async () => {
      const deck = await database.createDeck('Template Deck', '');
      const defaultId = await database.getDefaultTemplateId();
      const fieldValues = { Front: 'hello', Back: 'hola' };

      const card = await database.createCard(
        deck.id, 'hello', 'hola', defaultId, fieldValues
      );

      expect(card.template_id).toBe(defaultId);
      expect(card.field_values).toBe(JSON.stringify(fieldValues));

      await database.deleteDeck(deck.id);
    });

    test('updateCard with template and field values', async () => {
      const deck = await database.createDeck('Update Template Deck', '');
      const defaultId = await database.getDefaultTemplateId();
      const card = await database.createCard(deck.id, 'hello', 'hola');

      const newValues = { Front: 'updated', Back: 'actualizado' };
      await database.updateCard(card.id, 'updated', 'actualizado', defaultId, newValues);

      const updated = await database.getCardById(card.id);
      expect(updated!.field_values).toBe(JSON.stringify(newValues));

      await database.deleteDeck(deck.id);
    });

    test('importCards with template id', async () => {
      const deck = await database.createDeck('Import Template Deck', '');
      const count = await database.importCards(
        deck.id,
        [{ front_text: 'cat', back_text: 'gato' }],
        undefined
      );
      expect(count).toBe(1);

      const cards = await database.getCardsByDeckId(deck.id);
      expect(cards[0].template_id).toBeGreaterThan(0);

      await database.deleteDeck(deck.id);
    });
  });

  describe('Global stats', () => {
    let deck: Deck;
    let card1: Card;
    let card2: Card;

    beforeAll(async () => {
      deck = await database.createDeck('Stats Deck', '');
      card1 = await database.createCard(deck.id, 'a', 'A');
      card2 = await database.createCard(deck.id, 'b', 'B');
      // Mark card1 as reviewed (not new, and with interval > 0)
      await database.updateReview(card1.id, 2.5, 30, 2, new Date(2099, 0, 1).toISOString());
    });

    afterAll(async () => {
      await database.deleteDeck(deck.id);
    });

    test('getGlobalStats returns correct counts', async () => {
      const stats = await database.getGlobalStats();
      expect(stats.totalCards).toBeGreaterThanOrEqual(2);
      expect(stats.totalDecks).toBeGreaterThanOrEqual(1);
      expect(stats.totalTemplates).toBeGreaterThanOrEqual(1);
      expect(stats.newCards).toBeGreaterThanOrEqual(1);
      expect(stats.masteredCards).toBeGreaterThanOrEqual(1);
    });

    test('getGlobalStats has sensible defaults', async () => {
      const stats = await database.getGlobalStats();
      expect(stats.avgEaseFactor).toBeGreaterThanOrEqual(2.0);
      expect(stats.reviewsToday).toBeGreaterThanOrEqual(0);
      expect(stats.dueCards).toBeGreaterThanOrEqual(0);
    });
  });

  describe('getRandomCardsForReview', () => {
    let deck: Deck;

    beforeAll(async () => {
      deck = await database.createDeck('Random Review Deck', '');
      await database.createCard(deck.id, 'A', 'AA');
      await database.createCard(deck.id, 'B', 'BB');
      await database.createCard(deck.id, 'C', 'CC');
    });

    afterAll(async () => {
      await database.deleteDeck(deck.id);
    });

    test('returns cards from specified deck', async () => {
      const cards = await database.getRandomCardsForReview(deck.id, 10);
      expect(cards.length).toBe(3);
      expect(cards.every((c) => c.deck_id === deck.id)).toBe(true);
    });

    test('respects count limit', async () => {
      const cards = await database.getRandomCardsForReview(deck.id, 2);
      expect(cards.length).toBe(2);
    });

    test('returns CardWithReview fields', async () => {
      const cards = await database.getRandomCardsForReview(deck.id, 1);
      const c = cards[0];
      expect(c).toHaveProperty('ease_factor');
      expect(c).toHaveProperty('interval');
      expect(c).toHaveProperty('repetitions');
      expect(c).toHaveProperty('learning_step');
      expect(c).toHaveProperty('lapses');
      expect(c).toHaveProperty('leeched');
      expect(c).toHaveProperty('next_review_date');
      expect(c).toHaveProperty('last_review_date');
    });

    test('returns empty array when no cards in deck', async () => {
      const emptyDeck = await database.createDeck('Empty Random', '');
      const cards = await database.getRandomCardsForReview(emptyDeck.id, 10);
      expect(cards).toEqual([]);
      await database.deleteDeck(emptyDeck.id);
    });

    test('without deckId, returns cards from all decks', async () => {
      const cards = await database.getRandomCardsForReview(undefined, 50);
      expect(cards.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('getExtraCardsForReview', () => {
    let deck: Deck;

    beforeAll(async () => {
      deck = await database.createDeck('Extra Cards Deck', '');
      await database.createCard(deck.id, 'X1', 'Y1');
      await database.createCard(deck.id, 'X2', 'Y2');
      await database.createCard(deck.id, 'X3', 'Y3');
    });

    afterAll(async () => {
      await database.deleteDeck(deck.id);
    });

    test('returns cards not in exclude list', async () => {
      const all = await database.getCardsByDeckId(deck.id);
      const excludedId = all[0].id;
      const extra = await database.getExtraCardsForReview(deck.id, [excludedId], 10);
      expect(extra.every((c) => c.id !== excludedId)).toBe(true);
      expect(extra.length).toBe(2);
    });

    test('respects deck filter', async () => {
      const otherDeck = await database.createDeck('Other Extra', '');
      await database.createCard(otherDeck.id, 'OX', 'OY');
      const extra = await database.getExtraCardsForReview(deck.id, [], 10);
      expect(extra.every((c) => c.deck_id === deck.id)).toBe(true);
      await database.deleteDeck(otherDeck.id);
    });

    test('respects limit', async () => {
      const extra = await database.getExtraCardsForReview(deck.id, [], 1);
      expect(extra.length).toBe(1);
    });

    test('exclude all cards returns empty', async () => {
      const all = await database.getCardsByDeckId(deck.id);
      const allIds = all.map((c) => c.id);
      const extra = await database.getExtraCardsForReview(deck.id, allIds, 10);
      expect(extra).toEqual([]);
    });

    test('empty exclude list returns all', async () => {
      const extra = await database.getExtraCardsForReview(deck.id, [], 10);
      expect(extra.length).toBe(3);
    });
  });

  describe('getStreak', () => {
    async function reviewCardOn(
      cardId: number,
      daysAgo: number,
      rating: ReviewRating = 'good'
    ) {
      const card = await database.getCardById(cardId);
      const review = await database.getReviewByCardId(cardId);
      if (!card || !review) throw new Error('card/review missing in test');
      const state = {
        ...card,
        ease_factor: review.ease_factor,
        interval: review.interval,
        repetitions: review.repetitions,
        next_review_date: review.next_review_date,
        last_review_date: review.last_review_date,
      };
      const date = new Date();
      date.setDate(date.getDate() - daysAgo);
      date.setHours(10, 0, 0, 0);
      await database.recordDailyReview(state, rating, previewRating(state, rating), {
        reviewedAt: date.toISOString(),
        sessionId: 'streak-test',
      });
    }

    test('no events → streak 0, activeToday false', async () => {
      const { streak, activeToday } = await database.getStreak();
      expect(streak).toBe(0);
      expect(activeToday).toBe(false);
    });

    test('single review today → streak 1, activeToday true', async () => {
      const deck = await database.createDeck('Streak Test 1', '');
      const card = await database.createCard(deck.id, 'F', 'B');
      await reviewCardOn(card.id, 0);
      const { streak, activeToday } = await database.getStreak();
      expect({ streak, activeToday }).toEqual({ streak: 1, activeToday: true });
      expect((await database.getReviewAnalytics()).newCardsIntroducedToday).toBe(1);
      await database.deleteDeck(deck.id);
    });

    test('reviewing the same card on consecutive days builds the streak', async () => {
      const deck = await database.createDeck('Streak Test 3', '');
      const card = await database.createCard(deck.id, 'a', 'A');
      await reviewCardOn(card.id, 2);
      await reviewCardOn(card.id, 1);
      await reviewCardOn(card.id, 0);
      const { streak, activeToday } = await database.getStreak();
      expect({ streak, activeToday }).toEqual({ streak: 3, activeToday: true });
      const analytics = await database.getReviewAnalytics();
      expect(analytics.reviewsToday).toBe(1);
      expect(analytics.attemptsToday).toBe(1);
      // The card was introduced two days ago, not today.
      expect(analytics.newCardsIntroducedToday).toBe(0);
      await database.deleteDeck(deck.id);
    });

    test('gap of one day breaks streak (today + 2 days ago only)', async () => {
      const deck = await database.createDeck('Streak Gap', '');
      const card = await database.createCard(deck.id, 'g1', 'G1');
      await reviewCardOn(card.id, 2);
      await reviewCardOn(card.id, 0);
      const { streak } = await database.getStreak();
      expect(streak).toBe(1);
      await database.deleteDeck(deck.id);
    });

    test('multiple attempts today count as one reviewed card, not one review event', async () => {
      const deck = await database.createDeck('Streak SameDay', '');
      const c1 = await database.createCard(deck.id, 'h1', 'H1');
      const c2 = await database.createCard(deck.id, 'h2', 'H2');
      await reviewCardOn(c1.id, 0);
      await reviewCardOn(c2.id, 0);
      await reviewCardOn(c1.id, 0, 'again');

      const analytics = await database.getReviewAnalytics();
      expect(analytics.reviewsToday).toBe(2);
      expect(analytics.attemptsToday).toBe(3);
      expect(analytics.newCardsIntroducedToday).toBe(2);
      expect((await database.getStreak()).streak).toBe(1);
      await database.deleteDeck(deck.id);
    });

    test('freeflow is visible in activity but not counted as a scheduled review', async () => {
      const deck = await database.createDeck('Freeflow Log', '');
      const card = await database.createCard(deck.id, 'f', 'F');
      const review = await database.getReviewByCardId(card.id);
      const state = {
        ...card,
        ease_factor: review!.ease_factor,
        interval: review!.interval,
        repetitions: review!.repetitions,
        next_review_date: review!.next_review_date,
        last_review_date: review!.last_review_date,
      };
      await database.recordFreeflowAttempt(state, { reviewedAt: new Date().toISOString() });
      const events = await database.getReviewEventsForCard(card.id);
      const analytics = await database.getReviewAnalytics();
      expect(events).toHaveLength(1);
      expect(events[0].mode).toBe('freeflow');
      expect(events[0].quality).toBeNull();
      expect(analytics.attemptsToday).toBe(1);
      expect(analytics.reviewsToday).toBe(0);
      expect(analytics.newCardsIntroducedToday).toBe(0);
      expect(analytics.streak).toBe(1);
      await database.deleteDeck(deck.id);
    });
  });

  describe('Daily words queries', () => {
    beforeAll(async () => {
      const deck = await database.createDeck('French Deck', '', 'French');
      await database.createCard(deck.id, 'bonjour', 'hello');
      await database.createCard(deck.id, 'merci', 'thank you');
      await database.createCard(deck.id, 'au revoir', 'goodbye');
      await database.createCard(deck.id, 'oui', 'yes');

      const cards = await database.getCardsByDeckId(deck.id);
      for (const card of cards) {
        await database.updateReview(card.id, 2.5, 1, 1, '2026-06-20');
      }
    });

    describe('getAnchorCards', () => {
      test('returns cards reviewed in the given language', async () => {
        const anchors = await database.getAnchorCards('French');
        expect(anchors.length).toBeGreaterThanOrEqual(1);
        expect(anchors[0]).toHaveProperty('front_text');
        expect(anchors[0]).toHaveProperty('back_text');
      });

      test('returns empty array for language with no cards', async () => {
        const anchors = await database.getAnchorCards('Klingon');
        expect(anchors).toEqual([]);
      });

      test('returns at most 3 anchors', async () => {
        const anchors = await database.getAnchorCards('French');
        expect(anchors.length).toBeLessThanOrEqual(3);
      });
    });

    describe('getAllFrontTextsByLanguage', () => {
      test('returns all front_text for the language', async () => {
        const texts = await database.getAllFrontTextsByLanguage('French');
        expect(texts.length).toBeGreaterThanOrEqual(1);
        expect(texts).toContain('bonjour');
        expect(texts).toContain('merci');
      });

      test('returns empty array for language with no decks', async () => {
        const texts = await database.getAllFrontTextsByLanguage('Esperanto');
        expect(texts).toEqual([]);
      });
    });

    describe('getAvgIntervalByLanguage', () => {
      test('returns average interval for the language', async () => {
        const avg = await database.getAvgIntervalByLanguage('French');
        expect(typeof avg).toBe('number');
      });

      test('returns 0 for language with no cards', async () => {
        const avg = await database.getAvgIntervalByLanguage('Esperanto');
        expect(avg).toBe(0);
      });

    });
  });

  describe('Migration idempotency', () => {
    test('calling getDatabase twice does not error', async () => {
      const db1 = await database.getDatabase();
      const db2 = await database.getDatabase();
      expect(db1).toBe(db2);
    });

    test('migrations are idempotent (run on already-migrated database)', async () => {
      await expect(database.getDatabase()).resolves.toBeDefined();
    });

    test('language column exists on decks after migration', async () => {
      const deck = await database.createDeck('Migration Test', '');
      const fetched = await database.getDeckById(deck.id);
      expect(fetched).toHaveProperty('language');
      expect(fetched!.language).toBe('');
      await database.deleteDeck(deck.id);
    });
  });

  describe('Orphan card operations', () => {
    test('getOrphanCards returns empty when no orphans exist', async () => {
      const cards = await database.getOrphanCards();
      expect(cards).toEqual([]);
    });

    test('getOrphanCardCount returns 0 when no orphans exist', async () => {
      const count = await database.getOrphanCardCount();
      expect(count).toBe(0);
    });

    test('getOrphanCards returns cards with broken deck_id references', async () => {
      const db = await database.getDatabase();
      // Insert a card with a deck_id that points to a non-existent deck
      const result = await db.runAsync(
        'INSERT INTO cards (deck_id, front_text, back_text, created_at, modified_at) VALUES (?, ?, ?, ?, ?)',
        [99999, 'Orphan Front', 'Orphan Back', new Date().toISOString(), new Date().toISOString()]
      );

      const cards = await database.getOrphanCards();
      expect(cards.length).toBe(1);
      expect(cards[0].front_text).toBe('Orphan Front');
      expect(cards[0].deck_id).toBe(99999);

      // Clean up
      await db.runAsync('DELETE FROM cards WHERE id = ?', [result.lastInsertRowId]);
    });

    test('getOrphanCardCount returns correct count with orphans', async () => {
      const db = await database.getDatabase();
      const r1 = await db.runAsync(
        'INSERT INTO cards (deck_id, front_text, back_text, created_at, modified_at) VALUES (?, ?, ?, ?, ?)',
        [99998, 'Orphan 1', 'Back 1', new Date().toISOString(), new Date().toISOString()]
      );
      const r2 = await db.runAsync(
        'INSERT INTO cards (deck_id, front_text, back_text, created_at, modified_at) VALUES (?, ?, ?, ?, ?)',
        [99997, 'Orphan 2', 'Back 2', new Date().toISOString(), new Date().toISOString()]
      );

      const count = await database.getOrphanCardCount();
      expect(count).toBe(2);

      await db.runAsync('DELETE FROM cards WHERE id = ?', [r1.lastInsertRowId]);
      await db.runAsync('DELETE FROM cards WHERE id = ?', [r2.lastInsertRowId]);
    });

    test('moveCardsToDeck reassigns cards to a target deck', async () => {
      const db = await database.getDatabase();
      const deck = await database.createDeck('Target Deck', '');
      try {
        const r1 = await db.runAsync(
          'INSERT INTO cards (deck_id, front_text, back_text, created_at, modified_at) VALUES (?, ?, ?, ?, ?)',
          [99999, 'Move Me', 'Back', new Date().toISOString(), new Date().toISOString()]
        );

        const orphans = await database.getOrphanCards();
        expect(orphans.length).toBe(1);

        await database.moveCardsToDeck(orphans.map((c) => c.id), deck.id);

        const remaining = await database.getOrphanCards();
        expect(remaining.length).toBe(0);

        const deckCards = await database.getCardsByDeckId(deck.id);
        expect(deckCards.some((c) => c.front_text === 'Move Me')).toBe(true);
        expect(deckCards.some((c) => c.deck_id === deck.id)).toBe(true);
      } finally {
        await database.deleteDeck(deck.id);
      }
    });

    test('deleteOrphanCards removes all orphans and returns count', async () => {
      const db = await database.getDatabase();
      await db.runAsync(
        'INSERT INTO cards (deck_id, front_text, back_text, created_at, modified_at) VALUES (?, ?, ?, ?, ?)',
        [99999, 'Delete Me 1', 'Back', new Date().toISOString(), new Date().toISOString()]
      );
      await db.runAsync(
        'INSERT INTO cards (deck_id, front_text, back_text, created_at, modified_at) VALUES (?, ?, ?, ?, ?)',
        [99999, 'Delete Me 2', 'Back', new Date().toISOString(), new Date().toISOString()]
      );

      const count = await database.deleteOrphanCards();
      expect(count).toBe(2);

      const remaining = await database.getOrphanCards();
      expect(remaining).toEqual([]);
    });
  });

  describe('Review event history', () => {
    test('records full before/after state and appends later attempts', async () => {
      const deck = await database.createDeck('Event History Deck', '');
      const card = await database.createCard(deck.id, 'hola', 'hello');
      try {
        const state = await getCardState(card.id);
        const next = previewRating(state, 'good');
        const reviewedAt = new Date(2026, 11, 20, 9, 30, 0).toISOString();

        await database.recordDailyReview(state, 'good', next, {
          reviewedAt,
          sessionId: 'session-1',
          durationMs: 1234,
        });

        const events = await database.getReviewEventsForCard(card.id);
        expect(events).toHaveLength(1);
        expect(events[0]).toMatchObject({
          cardId: card.id,
          mode: 'daily',
          rating: 'good',
          quality: 4,
          wasNew: true,
          reviewedAt,
          reviewedLocalDate: toLocalDateKey(reviewedAt),
          intervalBefore: 0,
          repetitionsBefore: 0,
          intervalAfter: next.interval,
          repetitionsAfter: next.repetitions,
          nextReviewAfter: next.nextReviewDate,
          sessionId: 'session-1',
          durationMs: 1234,
        });
        expect((await database.getReviewByCardId(card.id))!.last_review_date).toBe(reviewedAt);

        const secondState = await getCardState(card.id);
        const secondNext = previewRating(secondState, 'hard');
        await database.recordDailyReview(secondState, 'hard', secondNext, {
          reviewedAt: new Date(new Date(reviewedAt).getTime() + 60_000).toISOString(),
        });

        const after = await database.getReviewEventsForCard(card.id);
        expect(after).toHaveLength(2);
        expect(after[0]).toEqual(events[0]);
        expect(after[1]).toMatchObject({
          rating: 'hard',
          quality: 3,
          wasNew: false,
          intervalBefore: events[0].intervalAfter,
          repetitionsBefore: events[0].repetitionsAfter,
        });
      } finally {
        await database.deleteDeck(deck.id);
      }
    });

    test('an Again then Good chain uses the post-lapse schedule, not the stale one', async () => {
      const deck = await database.createDeck('Lapse Chain Deck', '');
      const card = await database.createCard(deck.id, 'otra vez', 'again');
      try {
        await database.updateReview(card.id, 2.5, 10, 5, '2027-01-01T00:00:00.000Z');
        const firstState = await getCardState(card.id);
        const again = previewRating(firstState, 'again');
        await database.recordDailyReview(firstState, 'again', again, {
          reviewedAt: new Date().toISOString(),
        });

        const afterAgain = await getCardState(card.id);
        expect(afterAgain.interval).toBe(0);
        expect(afterAgain.repetitions).toBe(0);
        expect(afterAgain.learning_step).toBe(1);
        expect(afterAgain.lapses).toBe(1);

        const good = previewRating(afterAgain, 'good');
        expect(good.interval).toBe(2);
        expect(good.repetitions).toBe(1);
        await database.recordDailyReview(afterAgain, 'good', good, {
          reviewedAt: new Date(Date.now() + 60_000).toISOString(),
        });

        const finalState = await getCardState(card.id);
        expect(finalState.interval).toBe(2);
        expect(finalState.repetitions).toBe(1);
        expect(finalState.learning_step).toBe(0);

        const events = await database.getReviewEventsForCard(card.id);
        expect(events.map((event) => event.rating)).toEqual(['again', 'good']);
        expect(events[1].intervalBefore).toBe(0);
        expect(events[1].repetitionsBefore).toBe(0);
        expect(events[1].learningStepBefore).toBe(1);
        expect(events[1].learningStepAfter).toBe(0);
      } finally {
        await database.deleteDeck(deck.id);
      }
    });

    test('preserves history and consumed budget when the card and deck are deleted', async () => {
      const deck = await database.createDeck('History Retention Deck', '');
      const card = await database.createCard(deck.id, 'history', 'HISTORY');
      const now = new Date();
      now.setHours(12, 0, 0, 0);
      const state = await getCardState(card.id);
      await database.recordDailyReview(state, 'good', previewRating(state, 'good'), {
        reviewedAt: now.toISOString(),
      });

      await database.deleteDeck(deck.id);

      expect(await database.getReviewEventsForCard(card.id)).toHaveLength(1);
      expect((await database.getReviewAnalytics(now)).newCardsIntroducedToday).toBe(1);

      const nextDeck = await database.createDeck('Budget After Delete Deck', '');
      await database.createCard(nextDeck.id, 'next', 'NEXT');
      try {
        const queue = await database.getCardsDueForReview(nextDeck.id, {
          newCardLimit: 1,
          now: new Date(now.getTime() + 60_000),
        });
        expect(queue).toHaveLength(0);
      } finally {
        await database.deleteDeck(nextDeck.id);
      }
    });

    test('repairs a missing schedule row instead of recording a phantom review', async () => {
      const deck = await database.createDeck('Missing Schedule Deck', '');
      const card = await database.createCard(deck.id, 'repair', 'REPAIR');
      try {
        const db = await database.getDatabase();
        await db.runAsync('DELETE FROM reviews WHERE card_id = ?', [card.id]);
        expect(await database.getReviewByCardId(card.id)).toBeNull();

        const state = {
          ...card,
          ease_factor: 2.5,
          interval: 0,
          repetitions: 0,
          next_review_date: '1970-01-01T00:00:00.000Z',
          last_review_date: null,
        };
        const next = previewRating(state, 'good');
        const reviewedAt = new Date().toISOString();
        await database.recordDailyReview(state, 'good', next, { reviewedAt });

        const repaired = await database.getReviewByCardId(card.id);
        expect(repaired).not.toBeNull();
        expect(repaired!.repetitions).toBe(next.repetitions);
        expect(repaired!.interval).toBe(next.interval);
        expect(repaired!.last_review_date).toBe(reviewedAt);
        expect(await database.getReviewEventsForCard(card.id)).toHaveLength(1);
      } finally {
        await database.deleteDeck(deck.id);
      }
    });
  });

  describe('New-card budget and workload forecast', () => {
    test('introduces only the daily budget, then subtracts cards already introduced', async () => {
      const deck = await database.createDeck('Budget Deck', '');
      try {
        for (let i = 0; i < 4; i++) {
          await database.createCard(deck.id, `new${i}`, `N${i}`);
        }
        const now = new Date();
        now.setHours(12, 0, 0, 0);

        const firstQueue = await database.getCardsDueForReview(deck.id, {
          newCardLimit: 2,
          now,
        });
        expect(firstQueue).toHaveLength(2);
        expect(firstQueue.every((card) => card.last_review_date === null)).toBe(true);

        const picked = firstQueue[0];
        await database.recordDailyReview(picked, 'good', previewRating(picked, 'good'), {
          reviewedAt: now.toISOString(),
        });

        const secondQueue = await database.getCardsDueForReview(deck.id, {
          newCardLimit: 2,
          now: new Date(now.getTime() + 60_000),
        });
        expect(secondQueue).toHaveLength(1);
        expect(secondQueue[0].id).not.toBe(picked.id);
      } finally {
        await database.deleteDeck(deck.id);
      }
    });

    test('newCardLimit 0 still returns due reviews and never new cards', async () => {
      const deck = await database.createDeck('Zero Budget Deck', '');
      try {
        const dueCard = await database.createCard(deck.id, 'due', 'DUE');
        await database.createCard(deck.id, 'new', 'NEW');
        const state = await getCardState(dueCard.id);
        const now = new Date();
        now.setHours(12, 0, 0, 0);
        await database.recordDailyReview(state, 'good', previewRating(state, 'good'), {
          reviewedAt: now.toISOString(),
        });

        const future = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
        const queue = await database.getCardsDueForReview(deck.id, {
          newCardLimit: 0,
          now: future,
        });
        expect(queue).toHaveLength(1);
        expect(queue[0].id).toBe(dueCard.id);
      } finally {
        await database.deleteDeck(deck.id);
      }
    });

    test('a due relearning card is prioritized ahead of older ordinary reviews', async () => {
      const deck = await database.createDeck('Relearning Priority Deck', '');
      try {
        const ordinary = await database.createCard(deck.id, 'ordinary', 'ORDINARY');
        await database.updateReview(
          ordinary.id,
          2.5,
          10,
          5,
          new Date(Date.now() - 60 * 60 * 1000).toISOString()
        );

        const relearning = await database.createCard(deck.id, 'relearn', 'RELEARN');
        const now = new Date();
        const reviewedAt = new Date(now.getTime() - 15 * 60 * 1000).toISOString();
        const state = await getCardState(relearning.id);
        await database.recordDailyReview(
          state,
          'again',
          previewRating(state, 'again', { reviewedAt }),
          { reviewedAt }
        );

        const queue = await database.getCardsDueForReview(deck.id, {
          includeNew: false,
          now,
        });
        expect(queue.map((card) => card.id)).toEqual([relearning.id, ordinary.id]);
        expect(queue[0].learning_step).toBe(1);
      } finally {
        await database.deleteDeck(deck.id);
      }
    });

    test('a heavy due backlog throttles new cards and interleaves the admitted ones', async () => {
      const deck = await database.createDeck('Adaptive Backlog Deck', '');
      try {
        const past = new Date(Date.now() - 60_000).toISOString();
        for (let index = 0; index < 30; index += 1) {
          const card = await database.createCard(deck.id, `due${index}`, `D${index}`);
          await database.updateReview(card.id, 2.5, 10, 5, past);
        }
        for (let index = 0; index < 10; index += 1) {
          await database.createCard(deck.id, `fresh${index}`, `N${index}`);
        }
        const now = new Date();
        const queue = await database.getCardsDueForReview(deck.id, {
          newCardLimit: 10,
          now,
        });
        const fresh = queue.filter((card) => card.last_review_date === null);

        expect(queue).toHaveLength(36);
        expect(fresh).toHaveLength(6);
        expect(queue.findIndex((card) => card.last_review_date === null)).toBeLessThan(30);
        expect(new Set(queue.map((card) => card.id)).size).toBe(queue.length);
      } finally {
        await database.deleteDeck(deck.id);
      }
    });

    test('lesson completion enforces an explicit new-card cap inside its transaction', async () => {
      const deck = await database.createDeck('Lesson Cap Deck', '');
      const sessionId = 'lesson-cap-session';
      try {
        const cards = [];
        for (let index = 0; index < 3; index += 1) {
          cards.push(await database.createCard(deck.id, `lesson${index}`, `L${index}`));
        }
        await database.startLessonSession({
          id: sessionId,
          lessonId: 'lesson-cap-test',
          stepsTotal: 1,
        });
        const states = await Promise.all(cards.map((card) => getCardState(card.id)));
        const reviewedAt = new Date().toISOString();
        const result = await database.completeLessonTransaction({
          sessionId,
          lessonId: 'lesson-cap-test',
          stepsCompleted: 1,
          stepsTotal: 1,
          outcome: 'independent',
          durationMs: 1000,
          completedAt: reviewedAt,
          evidence: [],
          reviewUpdates: states.map((card) => ({
            card,
            rating: 'good' as const,
            next: previewRating(card, 'good', { reviewedAt }),
          })),
          maxNewCards: 2,
        });

        expect(result.scheduledCount).toBe(2);
        const statesAfter = await Promise.all(cards.map((card) => getCardState(card.id)));
        expect(statesAfter.filter((card) => card.last_review_date !== null)).toHaveLength(2);
        expect(statesAfter.filter((card) => card.last_review_date === null)).toHaveLength(1);
      } finally {
        await database.deleteDeck(deck.id);
      }
    });

    test('forecast has seven days and reflects the remaining new-card budget', async () => {
      const deck = await database.createDeck('Forecast Deck', '');
      try {
        for (let i = 0; i < 4; i++) {
          await database.createCard(deck.id, `forecast${i}`, `F${i}`);
        }
        const now = new Date();
        now.setHours(12, 0, 0, 0);

        const baseline = await database.getWorkloadForecast(0, now);
        const before = await database.getWorkloadForecast(3, now);
        expect(before.days).toHaveLength(7);
        expect(before.plannedNewToday).toBe(3);
        expect(before.days[0].plannedNew).toBe(3);
        expect(before.days[0].total).toBe(before.days[0].dueReviews + 3);
        // Planned new cards are projected on a Good first interval (two days).
        expect(before.days[2].projectedNewReviews).toBe(3);
        expect(before.days[2].total - baseline.days[2].total).toBe(3);
        for (let i = 1; i < before.days.length; i++) {
          expect(before.days[i].plannedNew).toBe(0);
          expect(before.days[i].total).toBe(
            before.days[i].dueReviews + before.days[i].projectedNewReviews
          );
        }

        const state = await getCardState((await database.getCardsByDeckId(deck.id))[0].id);
        await database.recordDailyReview(state, 'good', previewRating(state, 'good'), {
          reviewedAt: now.toISOString(),
        });

        const after = await database.getWorkloadForecast(3, now);
        expect(after.plannedNewToday).toBe(2);
        expect(after.newCardsIntroducedToday).toBe(1);
        // One planned card became a real 2-day review and two remain projected.
        expect(after.days[2].projectedNewReviews).toBe(2);
        expect(after.days[2].dueReviews).toBeGreaterThanOrEqual(before.days[2].dueReviews);
      } finally {
        await database.deleteDeck(deck.id);
      }
    });

    test('schema migration version is recorded', async () => {
      const db = await database.getDatabase();
      const rows = await db.getAllAsync<{ version: number }>(
        'SELECT version FROM schema_migrations'
      );
      const versions = rows.map((row) => Number(row.version));
      expect(versions).toEqual(expect.arrayContaining([1, 2, 3]));
      expect(Array.isArray(await database.getAllReviewEvents())).toBe(true);
      const reviewColumns = (await db.getAllAsync<{ name: string }>('PRAGMA table_info(reviews)'))
        .map((column) => column.name);
      expect(reviewColumns).toEqual(
        expect.arrayContaining(['learning_step', 'lapses', 'leeched'])
      );
      const eventColumns = (
        await db.getAllAsync<{ name: string }>('PRAGMA table_info(review_events)')
      ).map((column) => column.name);
      expect(eventColumns).toEqual(
        expect.arrayContaining([
          'learning_step_before',
          'learning_step_after',
          'lapses_before',
          'lapses_after',
          'leeched_before',
          'leeched_after',
        ])
      );
    });
  });
});
