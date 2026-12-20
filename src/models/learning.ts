export type ComfortLevel = 'new' | 'some' | 'confident';

export interface LearnerProfile {
  id: number;
  language: string;
  goalId: string;
  comfortLevel: ComfortLevel;
  dailyMinutes: number;
  onboardedAt: string;
  updatedAt: string;
}

export interface PackDeck {
  packId: string;
  deckId: number;
  createdAt: string;
}

export interface PackItem {
  itemKey: string;
  packId: string;
  lessonId: string;
  cardId: number;
  createdAt: string;
}

export interface LessonSession {
  id: string;
  lessonId: string;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
  stepsCompleted: number;
  stepsTotal: number;
  outcome: string | null;
}

export interface LessonAttempt {
  id: number;
  sessionId: string;
  lessonId: string;
  stepId: string;
  itemKey: string | null;
  capability: string;
  format: string;
  correct: boolean | null;
  score: number;
  usedSupport: boolean;
  response: string | null;
  feedback: string | null;
  attemptedAt: string;
  durationMs: number | null;
}

export type CanDoEvidenceStatus = 'independent' | 'with_support' | 'not_yet';

export interface CanDoEvidence {
  id: number;
  canDoId: string;
  lessonId: string;
  sessionId: string;
  status: CanDoEvidenceStatus;
  evidence: string;
  createdAt: string;
}
