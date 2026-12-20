export interface Deck {
  id: number;
  name: string;
  description: string;
  language: string;
  created_at: string;
}

export interface Template {
  id: number;
  name: string;
  created_at: string;
}

export interface TemplateField {
  id: number;
  template_id: number;
  name: string;
  side: 'front' | 'back';
  position: number;
}

export interface Card {
  id: number;
  deck_id: number;
  template_id: number | null;
  front_text: string;
  back_text: string;
  field_values: string | null;
  created_at: string;
  modified_at: string;
}

export interface Review {
  id: number;
  card_id: number;
  ease_factor: number;
  interval: number;
  repetitions: number;
  learning_step: number;
  lapses: number;
  leeched: number;
  next_review_date: string;
  last_review_date: string | null;
}

export type Quality = 0 | 1 | 2 | 3 | 4 | 5;

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export type ReviewMode = 'daily' | 'freeflow';

export interface ReviewEvent {
  id: number;
  cardId: number;
  mode: ReviewMode;
  /** `legacy` marks a backfilled row reconstructed from the old reviews table. */
  rating: ReviewRating | 'legacy' | null;
  quality: Quality | null;
  wasNew: boolean;
  reviewedAt: string;
  reviewedLocalDate: string;
  easeFactorBefore: number;
  intervalBefore: number;
  repetitionsBefore: number;
  nextReviewBefore: string;
  easeFactorAfter: number | null;
  intervalAfter: number | null;
  repetitionsAfter: number | null;
  learningStepBefore: number;
  learningStepAfter: number | null;
  lapsesBefore: number;
  lapsesAfter: number | null;
  leechedBefore: boolean;
  leechedAfter: boolean | null;
  nextReviewAfter: string | null;
  sessionId: string | null;
  durationMs: number | null;
}

export interface ReviewResult {
  cardId: number;
  quality: Quality;
}

export interface DailyWord {
  fields: Record<string, string>;
  front: string;
  back: string;
  complexity: number;
}

export interface AnchorCard {
  front_text: string;
  back_text: string;
}
