import {
  BuildStep,
  ChoiceStep,
  LessonDefinition,
  LessonStep,
  SpeakStep,
} from '../content/lessonTypes';
import { MANDARIN_GOALS, MANDARIN_LESSONS, MANDARIN_PACK } from '../content/mandarin';
import { LessonCanDo } from '../content/lessonTypes';
import { LessonAttempt, PackItem } from '../models/learning';
import { ReviewEvent } from '../models/types';
import {
  getAllLessonAttempts,
  getAllReviewEvents,
  getPackItems,
} from '../storage/database';

export type CapabilityModality = 'recognition' | 'listening' | 'writing' | 'speaking';

export type MasteryLevel =
  | 'not_started'
  | 'seen'
  | 'recognised'
  | 'with_support'
  | 'independent'
  | 'maintained';

export const MODALITIES: CapabilityModality[] = [
  'recognition',
  'listening',
  'writing',
  'speaking',
];

const MODALITY_ORDER: Record<CapabilityModality, number> = {
  recognition: 0,
  listening: 1,
  writing: 2,
  speaking: 3,
};

const LEVEL_ORDER: Record<MasteryLevel, number> = {
  not_started: 0,
  seen: 1,
  recognised: 2,
  with_support: 3,
  independent: 4,
  maintained: 5,
};

/** A delayed independent success needs at least this gap from an earlier one. */
export const MEANINGFUL_DELAY_MS = 3 * 24 * 60 * 60 * 1000;

type ScoredStep = ChoiceStep | BuildStep | SpeakStep;

export interface ModalityProgress {
  modality: CapabilityModality;
  level: MasteryLevel;
  evidenceCount: number;
  lastAttemptAt: string | null;
  lastSessionId: string | null;
  /** The lesson step whose attempts feed this modality (null for recognition). */
  stepId: string | null;
  receipt: string;
}

export interface CanDoProgress {
  canDoId: string;
  title: string;
  statement: string;
  lessonId: string;
  lessonTitle: string;
  goalId: string;
  goalTitle: string;
  modalities: ModalityProgress[];
}

export interface CapabilityGoalProgress {
  goalId: string;
  goalTitle: string;
  canDos: CanDoProgress[];
}

export interface CapabilityPath {
  goals: CapabilityGoalProgress[];
  totals: {
    canDos: number;
    independentModalities: number;
    maintainedModalities: number;
    evidencedModalities: number;
    totalModalities: number;
  };
}

function isScoredStep(step: LessonStep): step is ScoredStep {
  return step.kind === 'choice' || step.kind === 'build' || step.kind === 'speak';
}

function modalityForStep(step: ScoredStep): CapabilityModality {
  if (step.kind === 'choice') return 'listening';
  if (step.kind === 'build') return 'writing';
  return 'speaking';
}

function highest(...levels: MasteryLevel[]): MasteryLevel {
  return levels.reduce((best, level) =>
    LEVEL_ORDER[level] > LEVEL_ORDER[best] ? level : best
  );
}

function isIndependent(attempt: LessonAttempt): boolean {
  return attempt.correct === true && !attempt.usedSupport;
}

/**
 * One step's mastery comes from its latest attempt. "Maintained" requires a
 * later independent success separated from an earlier independent success by
 * at least three days; a familiar listening check tops out at "recognised."
 */
function deriveStepLevel(
  modality: CapabilityModality,
  step: ScoredStep,
  attempts: LessonAttempt[]
): { level: MasteryLevel; latest: LessonAttempt | null; evidenceCount: number } {
  if (attempts.length === 0) {
    return { level: 'not_started', latest: null, evidenceCount: 0 };
  }
  const latest = attempts[attempts.length - 1];
  let level: MasteryLevel;
  if (latest.correct !== true) {
    level = 'seen';
  } else if (latest.usedSupport) {
    level = 'with_support';
  } else {
    const latestTime = new Date(latest.attemptedAt).getTime();
    const hasDelayedIndependentSuccess = attempts.some((attempt) => {
      if (!isIndependent(attempt)) return false;
      if (attempt.id === latest.id) return false;
      const earlier = new Date(attempt.attemptedAt).getTime();
      return latestTime - earlier >= MEANINGFUL_DELAY_MS;
    });
    if (hasDelayedIndependentSuccess) level = 'maintained';
    else if (modality === 'listening') level = 'recognised';
    else level = 'independent';
  }
  return { level, latest, evidenceCount: attempts.length };
}

function receiptForStep(
  step: ScoredStep,
  modality: CapabilityModality,
  level: MasteryLevel,
  latest: LessonAttempt | null
): string {
  if (!latest) return 'Not practised yet.';
  if (level === 'seen') return `${step.title}: needs another try.`;
  if (level === 'with_support') return `${step.title}: completed with support.`;
  if (level === 'maintained') return `${step.title}: proved again after a delayed return.`;
  if (modality === 'listening') return `${step.title}: correct on the first listen.`;
  return `${step.title}: completed without support.`;
}

function modalityProgressForCanDo(
  lesson: LessonDefinition,
  canDoId: string,
  modality: CapabilityModality,
  attempts: LessonAttempt[]
): ModalityProgress {
  const steps = lesson.steps.filter(
    (step): step is ScoredStep =>
      isScoredStep(step) &&
      modalityForStep(step) === modality &&
      step.canDoIds.includes(canDoId)
  );
  const perStep = steps.map((step) =>
    deriveStepLevel(
      modality,
      step,
      attempts
        .filter((attempt) => attempt.lessonId === lesson.id && attempt.stepId === step.id)
        .sort((a, b) =>
          a.attemptedAt === b.attemptedAt ? a.id - b.id : a.attemptedAt.localeCompare(b.attemptedAt)
        )
    )
  );

  // Current curated lessons have one step per can-do/modality. If a future
  // lesson adds more, report the least advanced step rather than overstating.
  const ordered = [...perStep].sort(
    (a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]
  );
  const weakest = ordered[0] ?? { level: 'not_started' as const, latest: null, evidenceCount: 0 };
  const latest = perStep
    .map((item) => item.latest)
    .filter((item): item is LessonAttempt => item !== null)
    .sort((a, b) => b.attemptedAt.localeCompare(a.attemptedAt))[0] ?? null;
  const step = steps[0];
  return {
    modality,
    level: weakest.level,
    evidenceCount: perStep.reduce((sum, item) => sum + item.evidenceCount, 0),
    lastAttemptAt: latest?.attemptedAt ?? null,
    lastSessionId: latest?.sessionId ?? null,
    stepId: step?.id ?? null,
    receipt: step
      ? receiptForStep(step, modality, weakest.level, weakest.latest)
      : 'Not practised yet.',
  };
}

function recognitionLevelForPhrase(events: ReviewEvent[]): MasteryLevel {
  if (events.length === 0) return 'not_started';
  const latest = events[events.length - 1];
  if (latest.quality === null || latest.quality < 3) return 'seen';
  return latest.intervalBefore >= 3 ? 'maintained' : 'recognised';
}

/**
 * Recognition comes from successful Daily review cards, not lesson attempts.
 * Every mapped phrase must be at least recognised before the can-do is
 * recognised; if only some have been reviewed, the group can only be "seen".
 */
function recognitionProgressForCanDo(
  lesson: LessonDefinition,
  canDo: LessonCanDo,
  packItems: PackItem[],
  reviewEvents: ReviewEvent[]
): ModalityProgress {
  const keys = canDo.recognitionPhraseKeys ?? [];
  const itemByKey = new Map(
    packItems
      .filter((item) => item.lessonId === lesson.id)
      .map((item) => [item.itemKey, item])
  );
  const eventsByCard = new Map<number, ReviewEvent[]>();
  for (const event of reviewEvents) {
    if (event.mode !== 'daily' || event.quality === null) continue;
    const list = eventsByCard.get(event.cardId) ?? [];
    list.push(event);
    eventsByCard.set(event.cardId, list);
  }
  for (const list of eventsByCard.values()) {
    list.sort((a, b) =>
      a.reviewedAt === b.reviewedAt ? a.id - b.id : a.reviewedAt.localeCompare(b.reviewedAt)
    );
  }

  const levels: MasteryLevel[] = [];
  const allEvents: ReviewEvent[] = [];
  for (const key of keys) {
    const item = itemByKey.get(key);
    const events = item ? eventsByCard.get(item.cardId) ?? [] : [];
    allEvents.push(...events);
    levels.push(recognitionLevelForPhrase(events));
  }
  allEvents.sort((a, b) =>
    a.reviewedAt === b.reviewedAt ? a.id - b.id : a.reviewedAt.localeCompare(b.reviewedAt)
  );
  const latest = allEvents[allEvents.length - 1] ?? null;
  const anyEvidence = levels.some((level) => level !== 'not_started');
  const weakest = [...levels].sort((a, b) => LEVEL_ORDER[a] - LEVEL_ORDER[b])[0] ?? 'not_started';
  const level: MasteryLevel =
    weakest === 'not_started' && anyEvidence ? 'seen' : weakest;
  let receipt = 'No review-card evidence yet.';
  if (anyEvidence) {
    if (level === 'seen') receipt = 'Daily review cards need another pass.';
    else if (level === 'maintained') receipt = 'All mapped phrases recalled after a spaced gap.';
    else receipt = 'All mapped phrases recognised in Daily review.';
  }
  return {
    modality: 'recognition',
    level,
    evidenceCount: allEvents.length,
    lastAttemptAt: latest?.reviewedAt ?? null,
    lastSessionId: latest?.sessionId ?? null,
    stepId: null,
    receipt,
  };
}

/** Pure derivation: no stored aggregate can hide the evidence underneath. */
export function deriveCapabilityPath(
  attempts: LessonAttempt[],
  reviewEvents: ReviewEvent[] = [],
  packItems: PackItem[] = []
): CapabilityPath {
  const goals: CapabilityGoalProgress[] = [];
  let evidencedModalities = 0;
  let independentModalities = 0;
  let maintainedModalities = 0;
  let totalModalities = 0;
  let totalCanDos = 0;

  for (const goal of MANDARIN_GOALS) {
    const goalLesson =
      MANDARIN_LESSONS.find((lesson) => lesson.id === goal.lessonId) ?? null;
    const canDos: CanDoProgress[] = [];
    if (goalLesson) {
      for (const canDo of goalLesson.canDos) {
        const relevantSteps = goalLesson.steps.filter(
          (step): step is ScoredStep => isScoredStep(step) && step.canDoIds.includes(canDo.id)
        );
        const modalities = [...new Set(relevantSteps.map(modalityForStep))].sort(
          (a, b) => MODALITY_ORDER[a] - MODALITY_ORDER[b]
        );
        let modalityProgress = modalities.map((modality) =>
          modalityProgressForCanDo(goalLesson, canDo.id, modality, attempts)
        );
        if ((canDo.recognitionPhraseKeys ?? []).length > 0) {
          modalityProgress = [
            recognitionProgressForCanDo(goalLesson, canDo, packItems, reviewEvents),
            ...modalityProgress,
          ].sort((a, b) => MODALITY_ORDER[a.modality] - MODALITY_ORDER[b.modality]);
        }
        canDos.push({
          canDoId: canDo.id,
          title: canDo.title,
          statement: canDo.statement,
          lessonId: goalLesson.id,
          lessonTitle: goalLesson.title,
          goalId: goal.id,
          goalTitle: goal.title,
          modalities: modalityProgress,
        });
        totalCanDos += 1;
        totalModalities += modalityProgress.length;
        for (const item of modalityProgress) {
          if (item.level !== 'not_started') evidencedModalities += 1;
          if (item.level === 'independent' || item.level === 'maintained') {
            independentModalities += 1;
          }
          if (item.level === 'maintained') maintainedModalities += 1;
        }
      }
    }
    goals.push({ goalId: goal.id, goalTitle: goal.title, canDos });
  }

  return {
    goals,
    totals: {
      canDos: totalCanDos,
      independentModalities,
      maintainedModalities,
      evidencedModalities,
      totalModalities,
    },
  };
}

export async function getCapabilityPath(): Promise<CapabilityPath> {
  const [attempts, reviewEvents, packItems] = await Promise.all([
    getAllLessonAttempts(),
    getAllReviewEvents(),
    getPackItems(MANDARIN_PACK.id),
  ]);
  return deriveCapabilityPath(attempts, reviewEvents, packItems);
}

export function highestModalityLevel(progress: CanDoProgress): MasteryLevel {
  return progress.modalities.reduce<MasteryLevel>(
    (best, item) => highest(best, item.level),
    'not_started'
  );
}

/** Modal evidence that is not yet independent (a useful planner/coach cue). */
export function weakestModalities(
  progress: CanDoProgress
): ModalityProgress[] {
  const notIndependent = progress.modalities.filter(
    (item) => item.level !== 'independent' && item.level !== 'maintained'
  );
  return notIndependent.sort(
    (a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]
  );
}
