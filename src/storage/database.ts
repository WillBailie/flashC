import * as SQLite from 'expo-sqlite';
import {
  Deck,
  Card,
  Review,
  Template,
  TemplateField,
  AnchorCard,
  ReviewEvent,
  ReviewRating,
} from '../models/types';
import { SM2Result } from '../utils/spacedRepetition';
import { RATING_QUALITY } from '../utils/ratings';
import { computeStudyAnalytics, StudyAnalytics } from '../utils/reviewAnalytics';
import { toLocalDateKey } from '../utils/dates';
import {
  computeNewCardAdmission,
  interleaveNewCards,
  NewCardAdmissionReason,
  selectNewCardsForDay,
} from '../utils/studyPlan';
import {
  CanDoEvidence,
  CanDoEvidenceStatus,
  ComfortLevel,
  LearnerProfile,
  LessonAttempt,
  LessonSession,
  PackDeck,
  PackItem,
} from '../models/learning';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let writeQueue: Promise<void> = Promise.resolve();

export const DEFAULT_DAILY_NEW_CARD_LIMIT = 10;

interface Migration {
  version: number;
  up: (database: SQLite.SQLiteDatabase) => Promise<void>;
}

interface ReviewEventRow {
  id: number;
  card_id: number;
  mode: string;
  rating: string | null;
  quality: number | null;
  was_new: number;
  reviewed_at: string;
  reviewed_local_date: string;
  ease_factor_before: number;
  interval_before: number;
  repetitions_before: number;
  next_review_before: string;
  ease_factor_after: number | null;
  interval_after: number | null;
  repetitions_after: number | null;
  learning_step_before: number;
  learning_step_after: number | null;
  lapses_before: number;
  lapses_after: number | null;
  leeched_before: number;
  leeched_after: number | null;
  next_review_after: string | null;
  session_id: string | null;
  duration_ms: number | null;
}

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    const opening = (async () => {
      const database = await SQLite.openDatabaseAsync('flashcards.db');
      try {
        await database.execAsync('PRAGMA foreign_keys = ON');
        await initializeDatabase(database);
        return database;
      } catch (error) {
        try {
          await database.closeAsync();
        } catch {
          // Keep the original initialization error.
        }
        throw error;
      }
    })();

    dbPromise = opening.catch((error: unknown) => {
      // A failed migration must be retryable, not a permanently cached
      // half-initialized handle.
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

/**
 * Serializes our review writes on the shared connection. withTransactionAsync
 * is not exclusive, so a fire-and-forget freeflow insert must not run while a
 * daily review transaction is open.
 */
function enqueueReviewWrite<T>(task: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(task);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

async function initializeDatabase(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS decks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS template_fields (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      template_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      side TEXT NOT NULL CHECK(side IN ('front', 'back')),
      position INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      deck_id INTEGER NOT NULL,
      template_id INTEGER,
      front_text TEXT NOT NULL DEFAULT '',
      back_text TEXT NOT NULL DEFAULT '',
      field_values TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      modified_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (deck_id) REFERENCES decks(id) ON DELETE CASCADE,
      FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      card_id INTEGER NOT NULL UNIQUE,
      ease_factor REAL NOT NULL DEFAULT 2.5,
      interval INTEGER NOT NULL DEFAULT 0,
      repetitions INTEGER NOT NULL DEFAULT 0,
      next_review_date TEXT NOT NULL DEFAULT '1970-01-01',
      last_review_date TEXT,
      FOREIGN KEY (card_id) REFERENCES cards(id) ON DELETE CASCADE
    );
  `);

  await seedDefaultTemplate(database);
  await migrateDatabase(database);
  await runMigrations(database);

  await database.execAsync(`
    CREATE INDEX IF NOT EXISTS idx_cards_deck_id ON cards(deck_id);
    CREATE INDEX IF NOT EXISTS idx_cards_template_id ON cards(template_id);
    CREATE INDEX IF NOT EXISTS idx_template_fields_template ON template_fields(template_id);
    CREATE INDEX IF NOT EXISTS idx_reviews_card_id ON reviews(card_id);
    CREATE INDEX IF NOT EXISTS idx_reviews_next_review ON reviews(next_review_date);
    CREATE INDEX IF NOT EXISTS idx_review_events_card_id ON review_events(card_id);
    CREATE INDEX IF NOT EXISTS idx_review_events_reviewed_at ON review_events(reviewed_at);
    CREATE INDEX IF NOT EXISTS idx_review_events_local_date ON review_events(reviewed_local_date);
  `);
}

async function migrateDatabase(database: SQLite.SQLiteDatabase): Promise<void> {
  try { await database.execAsync('ALTER TABLE cards ADD COLUMN template_id INTEGER'); } catch {}
  try { await database.execAsync('ALTER TABLE cards ADD COLUMN field_values TEXT'); } catch {}
  try { await database.execAsync('ALTER TABLE cards ADD COLUMN modified_at TEXT'); } catch {}
  try { await database.execAsync('ALTER TABLE decks ADD COLUMN language TEXT NOT NULL DEFAULT \'\''); } catch {}
}

async function migrateToV1(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS review_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      card_id INTEGER NOT NULL,
      mode TEXT NOT NULL DEFAULT 'daily',
      rating TEXT,
      quality INTEGER,
      was_new INTEGER NOT NULL DEFAULT 0,
      reviewed_at TEXT NOT NULL,
      reviewed_local_date TEXT NOT NULL,
      ease_factor_before REAL NOT NULL,
      interval_before INTEGER NOT NULL,
      repetitions_before INTEGER NOT NULL,
      next_review_before TEXT NOT NULL,
      ease_factor_after REAL,
      interval_after INTEGER,
      repetitions_after INTEGER,
      next_review_after TEXT,
      session_id TEXT,
      duration_ms INTEGER
    );
  `);

  // Older installs only kept one mutable schedule row per card. Preserve a
  // truthful marker of what is known: one legacy event per reviewed card that
  // still exists. Pre-fix installs could contain orphaned review rows; an
  // inner join prevents those from aborting the whole migration.
  const legacyRows = (await database.getAllAsync<{
    card_id: number;
    ease_factor: number;
    interval: number;
    repetitions: number;
    next_review_date: string;
    last_review_date: string;
  }>(
    `SELECT r.card_id, r.ease_factor, r.interval, r.repetitions,
            r.next_review_date, r.last_review_date
     FROM reviews r
     INNER JOIN cards c ON c.id = r.card_id
     WHERE r.last_review_date IS NOT NULL`
  )).filter((row) => row.last_review_date !== null && row.last_review_date !== undefined);

  for (const row of legacyRows) {
    await database.runAsync(
      `INSERT INTO review_events (
        card_id, mode, rating, quality, was_new, reviewed_at, reviewed_local_date,
        ease_factor_before, interval_before, repetitions_before, next_review_before,
        ease_factor_after, interval_after, repetitions_after, next_review_after,
        session_id, duration_ms
      ) VALUES (?, 'daily', 'legacy', NULL, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
      [
        row.card_id,
        row.last_review_date,
        toLocalDateKey(row.last_review_date),
        row.ease_factor,
        row.interval,
        row.repetitions,
        row.next_review_date,
        row.ease_factor,
        row.interval,
        row.repetitions,
        row.next_review_date,
      ]
    );
  }
}

async function migrateToV2(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS learner_profile (
      id INTEGER PRIMARY KEY,
      language TEXT NOT NULL,
      goal_id TEXT NOT NULL,
      comfort_level TEXT NOT NULL,
      daily_minutes INTEGER NOT NULL,
      onboarded_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pack_decks (
      pack_id TEXT PRIMARY KEY,
      deck_id INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pack_items (
      item_key TEXT PRIMARY KEY,
      pack_id TEXT NOT NULL,
      lesson_id TEXT NOT NULL,
      card_id INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lesson_sessions (
      id TEXT PRIMARY KEY,
      lesson_id TEXT NOT NULL,
      started_at TEXT NOT NULL,
      completed_at TEXT,
      duration_ms INTEGER,
      steps_completed INTEGER NOT NULL DEFAULT 0,
      steps_total INTEGER NOT NULL DEFAULT 0,
      outcome TEXT
    );

    CREATE TABLE IF NOT EXISTS lesson_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      lesson_id TEXT NOT NULL,
      step_id TEXT NOT NULL,
      item_key TEXT,
      capability TEXT NOT NULL,
      format TEXT NOT NULL,
      correct INTEGER,
      score REAL NOT NULL DEFAULT 0,
      used_support INTEGER NOT NULL DEFAULT 0,
      response TEXT,
      feedback TEXT,
      attempted_at TEXT NOT NULL,
      duration_ms INTEGER
    );

    CREATE TABLE IF NOT EXISTS can_do_evidence (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      can_do_id TEXT NOT NULL,
      lesson_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      status TEXT NOT NULL,
      evidence TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
}

async function migrateToV3(database: SQLite.SQLiteDatabase): Promise<void> {
  const additions = [
    { table: 'reviews', column: 'learning_step', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { table: 'reviews', column: 'lapses', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { table: 'reviews', column: 'leeched', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { table: 'review_events', column: 'learning_step_before', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { table: 'review_events', column: 'learning_step_after', definition: 'INTEGER' },
    { table: 'review_events', column: 'lapses_before', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { table: 'review_events', column: 'lapses_after', definition: 'INTEGER' },
    { table: 'review_events', column: 'leeched_before', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { table: 'review_events', column: 'leeched_after', definition: 'INTEGER' },
  ];
  for (const addition of additions) {
    const columns = await database.getAllAsync<{ name: string }>(
      `PRAGMA table_info(${addition.table})`
    );
    if (columns.some((column) => column.name === addition.column)) continue;
    // Let genuine I/O, locking, or SQL errors fail the migration before its
    // version is recorded. Swallowing them would permanently skip v3.
    await database.execAsync(
      `ALTER TABLE ${addition.table} ADD COLUMN ${addition.column} ${addition.definition}`
    );
  }
}

const MIGRATIONS: Migration[] = [
  { version: 1, up: migrateToV1 },
  { version: 2, up: migrateToV2 },
  { version: 3, up: migrateToV3 },
];

async function runMigrations(database: SQLite.SQLiteDatabase): Promise<void> {
  const appliedRows = await database.getAllAsync<{ version: number }>(
    'SELECT version FROM schema_migrations'
  );
  const applied = new Set(appliedRows.map((row) => Number(row.version)));

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    await database.withTransactionAsync(async () => {
      await migration.up(database);
      await database.runAsync(
        'INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)',
        [migration.version, new Date().toISOString()]
      );
    });
  }
}

async function seedDefaultTemplate(database: SQLite.SQLiteDatabase): Promise<void> {
  const existing = await database.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM templates'
  );
  if (existing && existing.count === 0) {
    const result = await database.runAsync(
      'INSERT INTO templates (name) VALUES (?)',
      ['Basic']
    );
    const templateId = result.lastInsertRowId;
    await database.runAsync(
      'INSERT INTO template_fields (template_id, name, side, position) VALUES (?, ?, ?, ?)',
      [templateId, 'Front', 'front', 0]
    );
    await database.runAsync(
      'INSERT INTO template_fields (template_id, name, side, position) VALUES (?, ?, ?, ?)',
      [templateId, 'Back', 'back', 0]
    );
  }
}

export async function getDefaultTemplate(): Promise<Template> {
  const database = await getDatabase();
  const template = await database.getFirstAsync<Template>(
    'SELECT * FROM templates ORDER BY id ASC LIMIT 1'
  );
  return template!;
}

export async function getDefaultTemplateId(): Promise<number> {
  const template = await getDefaultTemplate();
  return template.id;
}

// ========== Deck operations ==========

export async function createDeck(name: string, description: string = '', language: string = ''): Promise<Deck> {
  const database = await getDatabase();
  const result = await database.runAsync(
    'INSERT INTO decks (name, description, language) VALUES (?, ?, ?)',
    [name, description, language]
  );
  const deck = await database.getFirstAsync<Deck>(
    'SELECT * FROM decks WHERE id = ?',
    [result.lastInsertRowId]
  );
  return deck!;
}

export async function getAllDecks(): Promise<Deck[]> {
  const database = await getDatabase();
  return database.getAllAsync<Deck>('SELECT * FROM decks ORDER BY created_at DESC');
}

export async function getDeckById(id: number): Promise<Deck | null> {
  const database = await getDatabase();
  return database.getFirstAsync<Deck>('SELECT * FROM decks WHERE id = ?', [id]);
}

export async function updateDeck(id: number, name: string, description: string, language?: string): Promise<void> {
  const database = await getDatabase();
  if (language !== undefined) {
    await database.runAsync(
      'UPDATE decks SET name = ?, description = ?, language = ? WHERE id = ?',
      [name, description, language, id]
    );
  } else {
    await database.runAsync(
      'UPDATE decks SET name = ?, description = ? WHERE id = ?',
      [name, description, id]
    );
  }
}

export async function deleteDeck(id: number): Promise<void> {
  if (await isProtectedPackDeck(id)) {
    throw new Error('Built-in lesson decks cannot be deleted.');
  }
  const database = await getDatabase();
  await database.runAsync('DELETE FROM decks WHERE id = ?', [id]);
}

// ========== Template operations ==========

export async function createTemplate(name: string): Promise<Template> {
  const database = await getDatabase();
  const result = await database.runAsync(
    'INSERT INTO templates (name) VALUES (?)',
    [name]
  );
  const template = await database.getFirstAsync<Template>(
    'SELECT * FROM templates WHERE id = ?',
    [result.lastInsertRowId]
  );
  return template!;
}

export async function getAllTemplates(): Promise<Template[]> {
  const database = await getDatabase();
  return database.getAllAsync<Template>('SELECT * FROM templates ORDER BY id ASC');
}

export async function getTemplateById(id: number): Promise<Template | null> {
  const database = await getDatabase();
  return database.getFirstAsync<Template>('SELECT * FROM templates WHERE id = ?', [id]);
}

export async function getTemplateFields(templateId: number): Promise<TemplateField[]> {
  const database = await getDatabase();
  return database.getAllAsync<TemplateField>(
    'SELECT * FROM template_fields WHERE template_id = ? ORDER BY side, position',
    [templateId]
  );
}

export async function addTemplateField(
  templateId: number,
  name: string,
  side: 'front' | 'back',
  position: number
): Promise<TemplateField> {
  const database = await getDatabase();
  const result = await database.runAsync(
    'INSERT INTO template_fields (template_id, name, side, position) VALUES (?, ?, ?, ?)',
    [templateId, name, side, position]
  );
  const field = await database.getFirstAsync<TemplateField>(
    'SELECT * FROM template_fields WHERE id = ?',
    [result.lastInsertRowId]
  );
  return field!;
}

export async function deleteTemplateField(fieldId: number): Promise<void> {
  const database = await getDatabase();
  await database.runAsync('DELETE FROM template_fields WHERE id = ?', [fieldId]);
}

export async function deleteTemplate(id: number): Promise<void> {
  const database = await getDatabase();
  await database.runAsync('DELETE FROM templates WHERE id = ?', [id]);
}

// ========== Card operations ==========

export async function createCard(
  deckId: number,
  frontText: string,
  backText: string,
  templateId?: number,
  fieldValues?: Record<string, string>
): Promise<Card> {
  const database = await getDatabase();
  const now = new Date().toISOString();
  const tid = templateId ?? (await getDefaultTemplateId());
  const fv = fieldValues ? JSON.stringify(fieldValues) : null;

  const result = await database.runAsync(
    `INSERT INTO cards (deck_id, template_id, front_text, back_text, field_values, created_at, modified_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [deckId, tid, frontText, backText, fv, now, now]
  );
  await database.runAsync(
    'INSERT OR IGNORE INTO reviews (card_id) VALUES (?)',
    [result.lastInsertRowId]
  );
  const card = await database.getFirstAsync<Card>(
    'SELECT * FROM cards WHERE id = ?',
    [result.lastInsertRowId]
  );
  return card!;
}

export async function updateCard(
  id: number,
  frontText: string,
  backText: string,
  templateId?: number,
  fieldValues?: Record<string, string>
): Promise<void> {
  const database = await getDatabase();
  const now = new Date().toISOString();
  const tid = templateId ?? null;
  const fv = fieldValues ? JSON.stringify(fieldValues) : null;

  await database.runAsync(
    `UPDATE cards SET front_text = ?, back_text = ?, template_id = ?, field_values = ?, modified_at = ? WHERE id = ?`,
    [frontText, backText, tid, fv, now, id]
  );
  // Editing is the recommended response to a leech. Give the rewritten cue a
  // fresh start while keeping the historical lapse events untouched.
  await database.runAsync(
    'UPDATE reviews SET lapses = 0, leeched = 0 WHERE card_id = ?',
    [id]
  );
}

export async function deleteCard(id: number): Promise<void> {
  if (await isProtectedPackCard(id)) {
    throw new Error('Cards in a built-in lesson deck cannot be deleted.');
  }
  const database = await getDatabase();
  await database.runAsync('DELETE FROM cards WHERE id = ?', [id]);
}

export async function getOrphanCards(): Promise<Card[]> {
  const database = await getDatabase();
  return database.getAllAsync<Card>(
    'SELECT * FROM cards WHERE deck_id NOT IN (SELECT id FROM decks)'
  );
}

export async function getOrphanCardCount(): Promise<number> {
  const database = await getDatabase();
  const result = await database.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM cards WHERE deck_id NOT IN (SELECT id FROM decks)'
  );
  return result?.count ?? 0;
}

export async function moveCardsToDeck(cardIds: number[], deckId: number): Promise<void> {
  const database = await getDatabase();
  const placeholders = cardIds.map(() => '?').join(',');
  await database.runAsync(
    `UPDATE cards SET deck_id = ? WHERE id IN (${placeholders})`,
    [deckId, ...cardIds]
  );
}

export async function deleteOrphanCards(): Promise<number> {
  const database = await getDatabase();
  const result = await database.runAsync(
    'DELETE FROM cards WHERE deck_id NOT IN (SELECT id FROM decks)'
  );
  return result.changes;
}

export async function getCardsByDeckId(deckId: number): Promise<Card[]> {
  const database = await getDatabase();
  return database.getAllAsync<Card>(
    'SELECT * FROM cards WHERE deck_id = ? ORDER BY created_at ASC',
    [deckId]
  );
}

export async function getCardById(id: number): Promise<Card | null> {
  const database = await getDatabase();
  return database.getFirstAsync<Card>('SELECT * FROM cards WHERE id = ?', [id]);
}

export interface CardWithReview extends Card {
  ease_factor: number;
  interval: number;
  repetitions: number;
  learning_step: number;
  lapses: number;
  leeched: boolean;
  next_review_date: string;
  last_review_date: string | null;
}

function mapCardWithReview<T extends Omit<CardWithReview, 'leeched'> & { leeched: boolean | number }>(
  row: T
): CardWithReview {
  return {
    ...row,
    learning_step: row.learning_step ?? 0,
    lapses: row.lapses ?? 0,
    leeched: Boolean(row.leeched),
  };
}

async function getCardsWithReview(deckId?: number): Promise<CardWithReview[]> {
  const database = await getDatabase();
  const cards = deckId !== undefined
    ? await database.getAllAsync<Card>(
        'SELECT * FROM cards WHERE deck_id = ? ORDER BY created_at ASC',
        [deckId]
      )
    : await database.getAllAsync<Card>('SELECT * FROM cards ORDER BY created_at ASC');
  const reviews = await database.getAllAsync<Review>('SELECT * FROM reviews');
  const reviewByCard = new Map(reviews.map((review) => [review.card_id, review]));

  return cards.map((card) => {
    const review = reviewByCard.get(card.id);
    return {
      ...card,
      ease_factor: review?.ease_factor ?? 2.5,
      interval: review?.interval ?? 0,
      repetitions: review?.repetitions ?? 0,
      learning_step: review?.learning_step ?? 0,
      lapses: review?.lapses ?? 0,
      leeched: Boolean(review?.leeched),
      next_review_date: review?.next_review_date ?? '1970-01-01T00:00:00.000Z',
      last_review_date: review?.last_review_date ?? null,
    };
  });
}

export interface DueQueueOptions {
  /** Maximum new cards to introduce today, less any already introduced today. */
  newCardLimit?: number;
  includeNew?: boolean;
  now?: Date;
}

/**
 * Builds today's daily-review queue.
 *
 * - Due review cards come first, oldest due date first (no random sampling).
 * - New cards are only introduced up to the remaining daily budget.
 * - New cards are no longer treated as due just because their placeholder date
 *   is in 1970.
 */
export async function getCardsDueForReview(
  deckId?: number,
  options: DueQueueOptions = {}
): Promise<CardWithReview[]> {
  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  const cards = await getCardsWithReview(deckId);

  const dueReviews = cards
    .filter(
      (card) =>
        card.last_review_date !== null &&
        new Date(card.next_review_date).getTime() <= nowMs
    )
    .sort((a, b) => {
      const aRelearning = a.learning_step > 0 ? 1 : 0;
      const bRelearning = b.learning_step > 0 ? 1 : 0;
      if (aRelearning !== bRelearning) return bRelearning - aRelearning;
      const byDate = new Date(a.next_review_date).getTime() - new Date(b.next_review_date).getTime();
      return byDate !== 0 ? byDate : a.id - b.id;
    });

  if (options.includeNew === false) return dueReviews;

  const limit = Math.max(
    0,
    Math.floor(options.newCardLimit ?? DEFAULT_DAILY_NEW_CARD_LIMIT)
  );
  const analytics = await getReviewAnalytics(now);
  const unseenCards = cards.filter((card) => card.last_review_date === null);
  const admission = computeNewCardAdmission({
    baseLimit: limit,
    introducedToday: analytics.newCardsIntroducedToday,
    availableNewCards: unseenCards.length,
    dueCount: dueReviews.length,
    recentSuccessRate: analytics.recentSuccessRate,
    recentReviewCount: analytics.recentReviewCount,
  });
  if (admission.allowed === 0) return dueReviews;

  const newCards = selectNewCardsForDay(
    unseenCards,
    toLocalDateKey(now),
    admission.allowed
  );

  return interleaveNewCards(dueReviews, newCards);
}

export async function getExtraCardsForReview(
  deckId: number,
  excludeCardIds: number[],
  limit: number
): Promise<CardWithReview[]> {
  const database = await getDatabase();
  let sql = `
    SELECT c.*, r.ease_factor, r.interval, r.repetitions, r.learning_step, r.lapses, r.leeched, r.next_review_date, r.last_review_date
    FROM cards c
    INNER JOIN reviews r ON c.id = r.card_id
    WHERE c.deck_id = ?
  `;
  const params: (string | number)[] = [deckId];

  if (excludeCardIds.length > 0) {
    const placeholders = excludeCardIds.map(() => '?').join(',');
    sql += ` AND c.id NOT IN (${placeholders})`;
    params.push(...excludeCardIds);
  }

  sql += ' ORDER BY RANDOM() LIMIT ?';
  params.push(limit);
  const rows = await database.getAllAsync<CardWithReview>(sql, params);
  return rows.map((row) => mapCardWithReview(row));
}

export async function getRandomCardsForReview(
  deckId: number,
  count: number
): Promise<CardWithReview[]>;
export async function getRandomCardsForReview(
  deckId: number | undefined,
  count: number
): Promise<CardWithReview[]>;
export async function getRandomCardsForReview(
  deckId: number | undefined,
  count: number
): Promise<CardWithReview[]> {
  const database = await getDatabase();
  let sql = `
    SELECT c.*, r.ease_factor, r.interval, r.repetitions, r.learning_step, r.lapses, r.leeched, r.next_review_date, r.last_review_date
    FROM cards c
    INNER JOIN reviews r ON c.id = r.card_id
  `;
  const params: (string | number)[] = [];

  if (deckId !== undefined) {
    sql += ' WHERE c.deck_id = ?';
    params.push(deckId);
  }

  sql += ' ORDER BY RANDOM() LIMIT ?';
  params.push(count);
  const rows = await database.getAllAsync<CardWithReview>(sql, params);
  return rows.map((row) => mapCardWithReview(row));
}

export async function getReviewByCardId(cardId: number): Promise<Review | null> {
  const database = await getDatabase();
  return database.getFirstAsync<Review>(
    'SELECT * FROM reviews WHERE card_id = ?',
    [cardId]
  );
}

export async function updateReview(
  cardId: number,
  easeFactor: number,
  interval: number,
  repetitions: number,
  nextReviewDate: string
): Promise<void> {
  const database = await getDatabase();
  const now = new Date().toISOString();
  await database.runAsync(
    `UPDATE reviews SET ease_factor = ?, interval = ?, repetitions = ?, next_review_date = ?, last_review_date = ? WHERE card_id = ?`,
    [easeFactor, interval, repetitions, nextReviewDate, now, cardId]
  );
}

function mapReviewEventRow(row: ReviewEventRow): ReviewEvent {
  const rating =
    row.rating === 'again' ||
    row.rating === 'hard' ||
    row.rating === 'good' ||
    row.rating === 'easy' ||
    row.rating === 'legacy'
      ? row.rating
      : null;
  return {
    id: row.id,
    cardId: row.card_id,
    mode: row.mode === 'freeflow' ? 'freeflow' : 'daily',
    rating,
    quality: row.quality === null ? null : (row.quality as ReviewEvent['quality']),
    wasNew: Boolean(row.was_new),
    reviewedAt: row.reviewed_at,
    reviewedLocalDate: row.reviewed_local_date,
    easeFactorBefore: row.ease_factor_before,
    intervalBefore: row.interval_before,
    repetitionsBefore: row.repetitions_before,
    nextReviewBefore: row.next_review_before,
    easeFactorAfter: row.ease_factor_after,
    intervalAfter: row.interval_after,
    repetitionsAfter: row.repetitions_after,
    learningStepBefore: row.learning_step_before ?? 0,
    learningStepAfter: row.learning_step_after,
    lapsesBefore: row.lapses_before ?? 0,
    lapsesAfter: row.lapses_after,
    leechedBefore: Boolean(row.leeched_before),
    leechedAfter: row.leeched_after === null || row.leeched_after === undefined
      ? null
      : Boolean(row.leeched_after),
    nextReviewAfter: row.next_review_after,
    sessionId: row.session_id,
    durationMs: row.duration_ms,
  };
}

async function insertReviewEvent(
  database: SQLite.SQLiteDatabase,
  event: Omit<ReviewEvent, 'id'>
): Promise<void> {
  await database.runAsync(
    `INSERT INTO review_events (
      card_id, mode, rating, quality, was_new, reviewed_at, reviewed_local_date,
      ease_factor_before, interval_before, repetitions_before, next_review_before,
      ease_factor_after, interval_after, repetitions_after, next_review_after,
      learning_step_before, learning_step_after, lapses_before, lapses_after,
      leeched_before, leeched_after,
      session_id, duration_ms
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      event.cardId,
      event.mode,
      event.rating,
      event.quality,
      event.wasNew ? 1 : 0,
      event.reviewedAt,
      event.reviewedLocalDate,
      event.easeFactorBefore,
      event.intervalBefore,
      event.repetitionsBefore,
      event.nextReviewBefore,
      event.easeFactorAfter,
      event.intervalAfter,
      event.repetitionsAfter,
      event.nextReviewAfter,
      event.learningStepBefore,
      event.learningStepAfter,
      event.lapsesBefore,
      event.lapsesAfter,
      event.leechedBefore ? 1 : 0,
      event.leechedAfter === null ? null : event.leechedAfter ? 1 : 0,
      event.sessionId,
      event.durationMs,
    ]
  );
}

export async function getReviewEventsForCard(cardId: number): Promise<ReviewEvent[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<ReviewEventRow>(
    'SELECT * FROM review_events WHERE card_id = ? ORDER BY id ASC',
    [cardId]
  );
  return rows.map(mapReviewEventRow);
}

export async function getAllReviewEvents(): Promise<ReviewEvent[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<ReviewEventRow>(
    'SELECT * FROM review_events ORDER BY id ASC'
  );
  return rows.map(mapReviewEventRow);
}

export interface RecordReviewOptions {
  reviewedAt?: string;
  /** Optional client-generated id used to group attempts into one session. */
  sessionId?: string | null;
  durationMs?: number | null;
}

/**
 * Atomically writes the new schedule snapshot and appends the attempt event.
 * The append-only event is the source of truth; `reviews` is derived state.
 */
export function recordDailyReview(
  card: CardWithReview,
  rating: ReviewRating,
  next: SM2Result,
  options: RecordReviewOptions = {}
): Promise<void> {
  return enqueueReviewWrite(async () => {
    const database = await getDatabase();
    const reviewedAt = options.reviewedAt ?? new Date().toISOString();
    const reviewedLocalDate = toLocalDateKey(reviewedAt);

    await database.withTransactionAsync(async () => {
      const update = await database.runAsync(
        `UPDATE reviews
         SET ease_factor = ?, interval = ?, repetitions = ?, learning_step = ?, lapses = ?, leeched = ?,
             next_review_date = ?, last_review_date = ?
         WHERE card_id = ?`,
        [
          next.easeFactor,
          next.interval,
          next.repetitions,
          next.learningStep,
          next.lapses,
          next.leeched ? 1 : 0,
          next.nextReviewDate,
          reviewedAt,
          card.id,
        ]
      );
      if (update.changes === 0) {
        // A damaged/partial legacy install can have a card without its
        // schedule row. Create it rather than silently "saving" an attempt
        // that would leave the card new forever.
        await database.runAsync(
          `INSERT INTO reviews
           (card_id, ease_factor, interval, repetitions, learning_step, lapses, leeched,
            next_review_date, last_review_date)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            card.id,
            next.easeFactor,
            next.interval,
            next.repetitions,
            next.learningStep,
            next.lapses,
            next.leeched ? 1 : 0,
            next.nextReviewDate,
            reviewedAt,
          ]
        );
      }
      await insertReviewEvent(database, {
        cardId: card.id,
        mode: 'daily',
        rating,
        quality: RATING_QUALITY[rating],
        wasNew: card.last_review_date === null,
        reviewedAt,
        reviewedLocalDate,
        easeFactorBefore: card.ease_factor,
        intervalBefore: card.interval,
        repetitionsBefore: card.repetitions,
        nextReviewBefore: card.next_review_date,
        easeFactorAfter: next.easeFactor,
        intervalAfter: next.interval,
        repetitionsAfter: next.repetitions,
        learningStepBefore: card.learning_step,
        learningStepAfter: next.learningStep,
        lapsesBefore: card.lapses,
        lapsesAfter: next.lapses,
        leechedBefore: card.leeched,
        leechedAfter: next.leeched,
        nextReviewAfter: next.nextReviewDate,
        sessionId: options.sessionId ?? null,
        durationMs:
          options.durationMs == null
            ? null
            : Math.max(0, Math.round(options.durationMs)),
      });
    });
  });
}

/**
 * Freeflow exposes answers but intentionally does not change the SM-2
 * schedule. Logging the exposure keeps that practice visible without
 * pretending it was a scheduled review.
 */
export function recordFreeflowAttempt(
  card: CardWithReview,
  options: RecordReviewOptions = {}
): Promise<void> {
  return enqueueReviewWrite(async () => {
    const database = await getDatabase();
    const reviewedAt = options.reviewedAt ?? new Date().toISOString();
    await insertReviewEvent(database, {
      cardId: card.id,
      mode: 'freeflow',
      rating: null,
      quality: null,
      wasNew: card.last_review_date === null,
      reviewedAt,
      reviewedLocalDate: toLocalDateKey(reviewedAt),
      easeFactorBefore: card.ease_factor,
      intervalBefore: card.interval,
      repetitionsBefore: card.repetitions,
      nextReviewBefore: card.next_review_date,
      easeFactorAfter: null,
      intervalAfter: null,
      repetitionsAfter: null,
      learningStepBefore: card.learning_step,
      learningStepAfter: null,
      lapsesBefore: card.lapses,
      lapsesAfter: null,
      leechedBefore: card.leeched,
      leechedAfter: null,
      nextReviewAfter: null,
      sessionId: options.sessionId ?? null,
      durationMs:
        options.durationMs == null
          ? null
          : Math.max(0, Math.round(options.durationMs)),
    });
  });
}

export async function getReviewAnalytics(now: Date = new Date()): Promise<StudyAnalytics> {
  const events = await getAllReviewEvents();
  return computeStudyAnalytics(events, now);
}

// ========== Import operations ==========

export async function importCards(
  deckId: number,
  cards: { front_text: string; back_text: string; field_values?: Record<string, string> }[],
  templateId?: number
): Promise<number> {
  const database = await getDatabase();
  const now = new Date().toISOString();
  const tid = templateId ?? (await getDefaultTemplateId());

  const insertCardStmt = await database.prepareAsync(
    `INSERT INTO cards (deck_id, template_id, front_text, back_text, field_values, created_at, modified_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const insertReviewStmt = await database.prepareAsync(
    'INSERT OR IGNORE INTO reviews (card_id) VALUES (?)'
  );

  let count = 0;

  try {
    await database.withTransactionAsync(async () => {
      for (const card of cards) {
        const fv = card.field_values ? JSON.stringify(card.field_values) : null;
        const result = await insertCardStmt.executeAsync(
          [deckId, tid, card.front_text, card.back_text, fv, now, now]
        );
        await insertReviewStmt.executeAsync([result.lastInsertRowId]);
        count++;
      }
    });
  } finally {
    await insertCardStmt.finalizeAsync();
    await insertReviewStmt.finalizeAsync();
  }

  return count;
}

// ========== Stats ==========

export async function getDeckStats(deckId: number, now: Date = new Date()): Promise<{
  totalCards: number;
  newCards: number;
  dueCards: number;
}> {
  const cards = await getCardsWithReview(deckId);
  const nowMs = now.getTime();
  return {
    totalCards: cards.length,
    newCards: cards.filter((card) => card.last_review_date === null).length,
    dueCards: cards.filter(
      (card) =>
        card.last_review_date !== null &&
        new Date(card.next_review_date).getTime() <= nowMs
    ).length,
  };
}

export interface GlobalStats {
  totalCards: number;
  totalDecks: number;
  totalTemplates: number;
  newCards: number;
  /** Started cards whose next review is due now; excludes unseen cards. */
  dueCards: number;
  /** Distinct cards with a successful daily rating today. */
  reviewsToday: number;
  /** All logged attempts today, including lapses and freeflow exposures. */
  attemptsToday: number;
  /** Distinct cards introduced for the first time today. */
  newCardsIntroducedToday: number;
  avgEaseFactor: number;
  /** Cards currently on a long interval (over 21 days). Not a can-do claim. */
  masteredCards: number;
  longIntervalReviewCount: number;
  longIntervalSuccessRate: number | null;
  /** How many new cards the admission controller will actually offer today. */
  plannedNewToday: number;
  newAdmissionReason: NewCardAdmissionReason;
  /** Today's due burden relative to the soft daily review capacity. */
  duePressure: number;
  recentReviewCount: number;
  recentSuccessRate: number | null;
  /** Cards meeting the repeated-lapse threshold and flagged for a rewrite. */
  leechedCards: number;
}

export async function getGlobalStats(
  now: Date = new Date(),
  newCardLimit: number = DEFAULT_DAILY_NEW_CARD_LIMIT
): Promise<GlobalStats> {
  const database = await getDatabase();
  const totalDecks = await database.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM decks'
  );
  const totalTemplates = await database.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM templates'
  );
  const cards = await getCardsWithReview();
  const analytics = await getReviewAnalytics(now);
  const nowMs = now.getTime();
  const startedCards = cards.filter((card) => card.last_review_date !== null);
  const dueCards = startedCards.filter(
    (card) => new Date(card.next_review_date).getTime() <= nowMs
  ).length;
  const avgEaseFactor = startedCards.length > 0
    ? startedCards.reduce((sum, card) => sum + card.ease_factor, 0) / startedCards.length
    : 2.5;
  const limit = Number.isFinite(newCardLimit)
    ? Math.max(0, Math.floor(newCardLimit))
    : DEFAULT_DAILY_NEW_CARD_LIMIT;
  const admission = computeNewCardAdmission({
    baseLimit: limit,
    introducedToday: analytics.newCardsIntroducedToday,
    availableNewCards: cards.length - startedCards.length,
    dueCount: dueCards,
    recentSuccessRate: analytics.recentSuccessRate,
    recentReviewCount: analytics.recentReviewCount,
  });

  return {
    totalCards: cards.length,
    totalDecks: totalDecks?.count ?? 0,
    totalTemplates: totalTemplates?.count ?? 0,
    newCards: cards.length - startedCards.length,
    dueCards,
    reviewsToday: analytics.reviewsToday,
    attemptsToday: analytics.attemptsToday,
    newCardsIntroducedToday: analytics.newCardsIntroducedToday,
    avgEaseFactor,
    masteredCards: startedCards.filter((card) => card.interval > 21).length,
    longIntervalReviewCount: analytics.longIntervalReviewCount,
    longIntervalSuccessRate: analytics.longIntervalSuccessRate,
    plannedNewToday: admission.allowed,
    newAdmissionReason: admission.reason,
    duePressure: admission.duePressure,
    recentReviewCount: analytics.recentReviewCount,
    recentSuccessRate: analytics.recentSuccessRate,
    leechedCards: startedCards.filter((card) => card.leeched).length,
  };
}

export async function getStreak(
  now: Date = new Date()
): Promise<{ streak: number; activeToday: boolean }> {
  const analytics = await getReviewAnalytics(now);
  return { streak: analytics.streak, activeToday: analytics.activeToday };
}

export interface WorkloadForecastDay {
  date: string;
  /** Already-scheduled cards due that day. */
  dueReviews: number;
  /** New cards the admission policy is willing to introduce today. */
  plannedNew: number;
  /** First reviews of today's planned new cards if each were rated Good (2 days). */
  projectedNewReviews: number;
  total: number;
}

export interface WorkloadForecast {
  newAvailable: number;
  newCardsIntroducedToday: number;
  newCardLimit: number;
  plannedNewToday: number;
  newAdmissionReason: NewCardAdmissionReason;
  duePressure: number;
  days: WorkloadForecastDay[];
}

/**
 * A simple seven-day view of scheduled reviews plus today's remaining
 * new-card budget. Day 0 includes overdue reviews so a backlog is visible
 * honestly rather than hidden. Planned new cards are projected on their
 * Good-rating first interval (two days) and kept separate from scheduled due
 * reviews so the hypothetical does not masquerade as committed workload.
 */
export async function getWorkloadForecast(
  newCardLimit: number = DEFAULT_DAILY_NEW_CARD_LIMIT,
  now: Date = new Date(),
  dayCount: number = 7
): Promise<WorkloadForecast> {
  const cards = await getCardsWithReview();
  const analytics = await getReviewAnalytics(now);
  const limit = Number.isFinite(newCardLimit)
    ? Math.max(0, Math.floor(newCardLimit))
    : DEFAULT_DAILY_NEW_CARD_LIMIT;
  const newAvailable = cards.filter((card) => card.last_review_date === null).length;
  const dueNow = cards.filter(
    (card) =>
      card.last_review_date !== null &&
      new Date(card.next_review_date).getTime() <= now.getTime()
  ).length;
  const admission = computeNewCardAdmission({
    baseLimit: limit,
    introducedToday: analytics.newCardsIntroducedToday,
    availableNewCards: newAvailable,
    dueCount: dueNow,
    recentSuccessRate: analytics.recentSuccessRate,
    recentReviewCount: analytics.recentReviewCount,
  });
  const plannedNewToday = admission.allowed;

  const reviewTimes = cards
    .filter((card) => card.last_review_date !== null)
    .map((card) => new Date(card.next_review_date).getTime())
    .filter((time) => Number.isFinite(time));

  const count = Math.max(1, Math.min(14, Math.floor(dayCount) || 7));
  const start = new Date(now.getTime());
  start.setHours(0, 0, 0, 0);

  const days: WorkloadForecastDay[] = [];
  for (let index = 0; index < count; index++) {
    const day = new Date(start.getTime());
    day.setDate(day.getDate() + index);
    const dayStart = day.getTime();
    const dayEndDate = new Date(day.getTime());
    dayEndDate.setHours(23, 59, 59, 999);
    const dayEnd = dayEndDate.getTime();
    const scheduledDue = index === 0
      ? reviewTimes.filter((time) => time <= dayEnd).length
      : reviewTimes.filter((time) => time >= dayStart && time <= dayEnd).length;
    const dueReviews = scheduledDue;
    const plannedNew = index === 0 ? plannedNewToday : 0;
    const projectedNewReviews = index === 2 ? plannedNewToday : 0;
    days.push({
      date: toLocalDateKey(day),
      dueReviews,
      plannedNew,
      projectedNewReviews,
      total: dueReviews + plannedNew + projectedNewReviews,
    });
  }

  return {
    newAvailable,
    newCardsIntroducedToday: analytics.newCardsIntroducedToday,
    newCardLimit: limit,
    plannedNewToday,
    newAdmissionReason: admission.reason,
    duePressure: admission.duePressure,
    days,
  };
}

export async function getCardWithReviewById(
  cardId: number
): Promise<CardWithReview | null> {
  const card = await getCardById(cardId);
  if (!card) return null;
  const review = await getReviewByCardId(cardId);
  return {
    ...card,
    ease_factor: review?.ease_factor ?? 2.5,
    interval: review?.interval ?? 0,
    repetitions: review?.repetitions ?? 0,
    learning_step: review?.learning_step ?? 0,
    lapses: review?.lapses ?? 0,
    leeched: Boolean(review?.leeched),
    next_review_date: review?.next_review_date ?? '1970-01-01T00:00:00.000Z',
    last_review_date: review?.last_review_date ?? null,
  };
}

// ========== Mandarin learning path ==========

interface LearnerProfileRow {
  id: number;
  language: string;
  goal_id: string;
  comfort_level: string;
  daily_minutes: number;
  onboarded_at: string;
  updated_at: string;
}

interface PackDeckRow {
  pack_id: string;
  deck_id: number;
  created_at: string;
}

interface PackItemRow {
  item_key: string;
  pack_id: string;
  lesson_id: string;
  card_id: number;
  created_at: string;
}

interface LessonSessionRow {
  id: string;
  lesson_id: string;
  started_at: string;
  completed_at: string | null;
  duration_ms: number | null;
  steps_completed: number;
  steps_total: number;
  outcome: string | null;
}

interface LessonAttemptRow {
  id: number;
  session_id: string;
  lesson_id: string;
  step_id: string;
  item_key: string | null;
  capability: string;
  format: string;
  correct: number | null;
  score: number;
  used_support: number;
  response: string | null;
  feedback: string | null;
  attempted_at: string;
  duration_ms: number | null;
}

interface CanDoEvidenceRow {
  id: number;
  can_do_id: string;
  lesson_id: string;
  session_id: string;
  status: string;
  evidence: string;
  created_at: string;
}

function mapLearnerProfileRow(row: LearnerProfileRow): LearnerProfile {
  return {
    id: row.id,
    language: row.language,
    goalId: row.goal_id,
    comfortLevel: row.comfort_level as ComfortLevel,
    dailyMinutes: row.daily_minutes,
    onboardedAt: row.onboarded_at,
    updatedAt: row.updated_at,
  };
}

export async function getLearnerProfile(): Promise<LearnerProfile | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<LearnerProfileRow>(
    'SELECT * FROM learner_profile WHERE id = ?',
    [1]
  );
  return row ? mapLearnerProfileRow(row) : null;
}

export async function saveLearnerProfile(input: {
  language: string;
  goalId: string;
  comfortLevel: ComfortLevel;
  dailyMinutes: number;
}): Promise<LearnerProfile> {
  const database = await getDatabase();
  const existing = await getLearnerProfile();
  const now = new Date().toISOString();
  const dailyMinutes = Math.max(5, Math.min(120, Math.round(input.dailyMinutes)));

  if (existing) {
    await database.runAsync(
      `UPDATE learner_profile
       SET language = ?, goal_id = ?, comfort_level = ?, daily_minutes = ?, updated_at = ?
       WHERE id = ?`,
      [
        input.language,
        input.goalId,
        input.comfortLevel,
        dailyMinutes,
        now,
        existing.id,
      ]
    );
  } else {
    await database.runAsync(
      `INSERT INTO learner_profile
       (id, language, goal_id, comfort_level, daily_minutes, onboarded_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        1,
        input.language,
        input.goalId,
        input.comfortLevel,
        dailyMinutes,
        now,
        now,
      ]
    );
  }

  return (await getLearnerProfile())!;
}

export async function getPackDeck(packId: string): Promise<PackDeck | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<PackDeckRow>(
    'SELECT * FROM pack_decks WHERE pack_id = ?',
    [packId]
  );
  return row
    ? { packId: row.pack_id, deckId: row.deck_id, createdAt: row.created_at }
    : null;
}

export async function setPackDeck(packId: string, deckId: number): Promise<void> {
  const database = await getDatabase();
  const existing = await getPackDeck(packId);
  if (existing) {
    await database.runAsync(
      'UPDATE pack_decks SET deck_id = ? WHERE pack_id = ?',
      [deckId, packId]
    );
  } else {
    await database.runAsync(
      'INSERT INTO pack_decks (pack_id, deck_id, created_at) VALUES (?, ?, ?)',
      [packId, deckId, new Date().toISOString()]
    );
  }
}

export async function getPackItems(packId: string): Promise<PackItem[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<PackItemRow>(
    'SELECT * FROM pack_items WHERE pack_id = ? ORDER BY item_key ASC',
    [packId]
  );
  return rows.map((row) => ({
    itemKey: row.item_key,
    packId: row.pack_id,
    lessonId: row.lesson_id,
    cardId: row.card_id,
    createdAt: row.created_at,
  }));
}

export async function isProtectedPackDeck(deckId: number): Promise<boolean> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ pack_id: string }>(
    'SELECT pack_id FROM pack_decks WHERE deck_id = ?',
    [deckId]
  );
  return Boolean(row);
}

export async function isProtectedPackCard(cardId: number): Promise<boolean> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ item_key: string }>(
    'SELECT item_key FROM pack_items WHERE card_id = ?',
    [cardId]
  );
  return Boolean(row);
}

export async function upsertPackItem(input: {
  itemKey: string;
  packId: string;
  lessonId: string;
  cardId: number;
}): Promise<void> {
  const database = await getDatabase();
  const existing = await database.getFirstAsync<PackItemRow>(
    'SELECT * FROM pack_items WHERE item_key = ?',
    [input.itemKey]
  );
  if (existing) {
    await database.runAsync(
      'UPDATE pack_items SET pack_id = ?, lesson_id = ?, card_id = ? WHERE item_key = ?',
      [input.packId, input.lessonId, input.cardId, input.itemKey]
    );
  } else {
    await database.runAsync(
      `INSERT INTO pack_items (item_key, pack_id, lesson_id, card_id, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [input.itemKey, input.packId, input.lessonId, input.cardId, new Date().toISOString()]
    );
  }
}

function mapLessonSessionRow(row: LessonSessionRow): LessonSession {
  return {
    id: row.id,
    lessonId: row.lesson_id,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    durationMs: row.duration_ms,
    stepsCompleted: row.steps_completed,
    stepsTotal: row.steps_total,
    outcome: row.outcome,
  };
}

export async function getLessonSessions(lessonId?: string): Promise<LessonSession[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<LessonSessionRow>(
    'SELECT * FROM lesson_sessions ORDER BY started_at ASC'
  );
  const sessions = rows.map(mapLessonSessionRow);
  return lessonId ? sessions.filter((session) => session.lessonId === lessonId) : sessions;
}

export async function startLessonSession(input: {
  id: string;
  lessonId: string;
  stepsTotal: number;
  startedAt?: string;
}): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT INTO lesson_sessions
     (id, lesson_id, started_at, completed_at, duration_ms, steps_completed, steps_total, outcome)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.lessonId,
      input.startedAt ?? new Date().toISOString(),
      null,
      null,
      0,
      input.stepsTotal,
      null,
    ]
  );
}

export interface LessonAttemptInput {
  sessionId: string;
  lessonId: string;
  stepId: string;
  itemKey?: string | null;
  capability: string;
  format: string;
  correct: boolean | null;
  usedSupport: boolean;
  response?: string | null;
  feedback?: string | null;
  attemptedAt?: string;
  durationMs?: number | null;
}

export async function recordLessonAttempt(input: LessonAttemptInput): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT INTO lesson_attempts
     (session_id, lesson_id, step_id, item_key, capability, format, correct, score,
      used_support, response, feedback, attempted_at, duration_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.sessionId,
      input.lessonId,
      input.stepId,
      input.itemKey ?? null,
      input.capability,
      input.format,
      input.correct === null ? null : input.correct ? 1 : 0,
      input.correct ? 1 : 0,
      input.usedSupport ? 1 : 0,
      input.response ?? null,
      input.feedback ?? null,
      input.attemptedAt ?? new Date().toISOString(),
      input.durationMs == null ? null : Math.max(0, Math.round(input.durationMs)),
    ]
  );
}

export async function getLessonAttempts(sessionId: string): Promise<LessonAttempt[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<LessonAttemptRow>(
    'SELECT * FROM lesson_attempts WHERE session_id = ? ORDER BY id ASC',
    [sessionId]
  );
  return rows.map((row) => ({
    id: row.id,
    sessionId: row.session_id,
    lessonId: row.lesson_id,
    stepId: row.step_id,
    itemKey: row.item_key,
    capability: row.capability,
    format: row.format,
    correct: row.correct === null ? null : Boolean(row.correct),
    score: row.score,
    usedSupport: Boolean(row.used_support),
    response: row.response,
    feedback: row.feedback,
    attemptedAt: row.attempted_at,
    durationMs: row.duration_ms,
  }));
}

export async function getAllLessonAttempts(): Promise<LessonAttempt[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<LessonAttemptRow>(
    'SELECT * FROM lesson_attempts ORDER BY attempted_at ASC, id ASC'
  );
  return rows.map((row) => ({
    id: row.id,
    sessionId: row.session_id,
    lessonId: row.lesson_id,
    stepId: row.step_id,
    itemKey: row.item_key,
    capability: row.capability,
    format: row.format,
    correct: row.correct === null ? null : Boolean(row.correct),
    score: row.score,
    usedSupport: Boolean(row.used_support),
    response: row.response,
    feedback: row.feedback,
    attemptedAt: row.attempted_at,
    durationMs: row.duration_ms,
  }));
}

export async function completeLessonSession(
  sessionId: string,
  input: {
    stepsCompleted: number;
    stepsTotal: number;
    outcome: string;
    durationMs: number;
    completedAt?: string;
  }
): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `UPDATE lesson_sessions
     SET completed_at = ?, duration_ms = ?, steps_completed = ?, steps_total = ?, outcome = ?
     WHERE id = ?`,
    [
      input.completedAt ?? new Date().toISOString(),
      Math.max(0, Math.round(input.durationMs)),
      input.stepsCompleted,
      input.stepsTotal,
      input.outcome,
      sessionId,
    ]
  );
}

export async function recordCanDoEvidence(input: {
  canDoId: string;
  lessonId: string;
  sessionId: string;
  status: CanDoEvidenceStatus;
  evidence: string;
  createdAt?: string;
}): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT INTO can_do_evidence
     (can_do_id, lesson_id, session_id, status, evidence, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      input.canDoId,
      input.lessonId,
      input.sessionId,
      input.status,
      input.evidence,
      input.createdAt ?? new Date().toISOString(),
    ]
  );
}

export interface LessonCompletionReviewUpdate {
  card: CardWithReview;
  rating: ReviewRating;
  next: SM2Result;
}

export interface LessonCompletionInput {
  sessionId: string;
  lessonId: string;
  stepsCompleted: number;
  stepsTotal: number;
  outcome: string;
  durationMs: number;
  completedAt?: string;
  evidence: {
    canDoId: string;
    status: CanDoEvidenceStatus;
    evidence: string;
  }[];
  reviewUpdates: LessonCompletionReviewUpdate[];
  /**
   * Maximum number of previously unseen cards this completion may introduce.
   * Omit only for migration/tests that deliberately want no cap.
   */
  maxNewCards?: number;
}

/**
 * Completes the session, writes can-do evidence, and schedules every target
 * card in one transaction. A retry with the same session id is a no-op, so a
 * lost response cannot double-advance the learner's schedule.
 */
export function completeLessonTransaction(
  input: LessonCompletionInput
): Promise<{ alreadyCompleted: boolean; scheduledCount: number }> {
  return enqueueReviewWrite(async () => {
    const database = await getDatabase();
    let alreadyCompleted = false;
    let scheduledCount = 0;

    await database.withTransactionAsync(async () => {
    const session = await database.getFirstAsync<{
      id: string;
      completed_at: string | null;
    }>('SELECT id, completed_at FROM lesson_sessions WHERE id = ?', [input.sessionId]);
    if (!session) throw new Error('Lesson session not found');
    if (session.completed_at !== null && session.completed_at !== undefined) {
      alreadyCompleted = true;
      return;
    }

    const completedAt = input.completedAt ?? new Date().toISOString();
    await database.runAsync(
      `UPDATE lesson_sessions
       SET completed_at = ?, duration_ms = ?, steps_completed = ?, steps_total = ?, outcome = ?
       WHERE id = ?`,
      [
        completedAt,
        Math.max(0, Math.round(input.durationMs)),
        input.stepsCompleted,
        input.stepsTotal,
        input.outcome,
        input.sessionId,
      ]
    );

    for (const row of input.evidence) {
      await database.runAsync(
        `INSERT INTO can_do_evidence
         (can_do_id, lesson_id, session_id, status, evidence, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          row.canDoId,
          input.lessonId,
          input.sessionId,
          row.status,
          row.evidence,
          completedAt,
        ]
      );
    }

    let newCardsRemaining = input.maxNewCards ?? Number.POSITIVE_INFINITY;
    for (const update of input.reviewUpdates) {
      const { card, rating, next } = update;
      const introducesNewCard = card.last_review_date === null;
      if (introducesNewCard && newCardsRemaining <= 0) continue;
      if (introducesNewCard) newCardsRemaining -= 1;
      const result = await database.runAsync(
        `UPDATE reviews
         SET ease_factor = ?, interval = ?, repetitions = ?, learning_step = ?, lapses = ?, leeched = ?,
             next_review_date = ?, last_review_date = ?
         WHERE card_id = ?`,
        [
          next.easeFactor,
          next.interval,
          next.repetitions,
          next.learningStep,
          next.lapses,
          next.leeched ? 1 : 0,
          next.nextReviewDate,
          completedAt,
          card.id,
        ]
      );
      if (result.changes === 0) {
        await database.runAsync(
          `INSERT INTO reviews
           (card_id, ease_factor, interval, repetitions, learning_step, lapses, leeched,
            next_review_date, last_review_date)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            card.id,
            next.easeFactor,
            next.interval,
            next.repetitions,
            next.learningStep,
            next.lapses,
            next.leeched ? 1 : 0,
            next.nextReviewDate,
            completedAt,
          ]
        );
      }
      await insertReviewEvent(database, {
        cardId: card.id,
        mode: 'daily',
        rating,
        quality: RATING_QUALITY[rating],
        wasNew: card.last_review_date === null,
        reviewedAt: completedAt,
        reviewedLocalDate: toLocalDateKey(completedAt),
        easeFactorBefore: card.ease_factor,
        intervalBefore: card.interval,
        repetitionsBefore: card.repetitions,
        nextReviewBefore: card.next_review_date,
        easeFactorAfter: next.easeFactor,
        intervalAfter: next.interval,
        repetitionsAfter: next.repetitions,
        learningStepBefore: card.learning_step,
        learningStepAfter: next.learningStep,
        lapsesBefore: card.lapses,
        lapsesAfter: next.lapses,
        leechedBefore: card.leeched,
        leechedAfter: next.leeched,
        nextReviewAfter: next.nextReviewDate,
        sessionId: input.sessionId,
        durationMs: null,
      });
      scheduledCount += 1;
    }
    });

    return { alreadyCompleted, scheduledCount };
  });
}

export async function getCanDoEvidence(sessionId: string): Promise<CanDoEvidence[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<CanDoEvidenceRow>(
    'SELECT * FROM can_do_evidence WHERE session_id = ? ORDER BY id ASC',
    [sessionId]
  );
  return rows.map((row) => ({
    id: row.id,
    canDoId: row.can_do_id,
    lessonId: row.lesson_id,
    sessionId: row.session_id,
    status: row.status as CanDoEvidenceStatus,
    evidence: row.evidence,
    createdAt: row.created_at,
  }));
}

export async function getAllCanDoEvidence(): Promise<CanDoEvidence[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<CanDoEvidenceRow>(
    'SELECT * FROM can_do_evidence ORDER BY created_at ASC, id ASC'
  );
  return rows.map((row) => ({
    id: row.id,
    canDoId: row.can_do_id,
    lessonId: row.lesson_id,
    sessionId: row.session_id,
    status: row.status as CanDoEvidenceStatus,
    evidence: row.evidence,
    createdAt: row.created_at,
  }));
}

// ========== Daily words queries ==========

export async function getAnchorCards(language: string): Promise<AnchorCard[]> {
  const database = await getDatabase();
  return database.getAllAsync<AnchorCard>(
    `SELECT c.front_text, c.back_text
     FROM cards c
     INNER JOIN decks d ON c.deck_id = d.id
     INNER JOIN reviews r ON c.id = r.card_id
     WHERE d.language = ? AND r.last_review_date IS NOT NULL AND r.repetitions >= 1
     ORDER BY r.last_review_date DESC
     LIMIT 3`,
    [language]
  );
}

export async function getAllFrontTextsByLanguage(language: string): Promise<string[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<{ front_text: string }>(
    `SELECT c.front_text
     FROM cards c
     INNER JOIN decks d ON c.deck_id = d.id
     WHERE d.language = ?`,
    [language]
  );
  return rows.map((r) => r.front_text);
}

export async function getAvgIntervalByLanguage(language: string): Promise<number> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ avg: number }>(
    `SELECT COALESCE(AVG(r.interval), 0) as avg
     FROM reviews r
     INNER JOIN cards c ON c.id = r.card_id
     INNER JOIN decks d ON c.deck_id = d.id
     WHERE d.language = ? AND r.last_review_date IS NOT NULL`,
    [language]
  );
  return row?.avg ?? 0;
}
