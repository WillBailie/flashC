import {
  MANDARIN_LESSONS,
  MANDARIN_PACK,
  getMandarinGoal,
  getMandarinLesson,
  getOrderedMandarinLessons,
} from '../content/mandarin';
import {
  getCanDoEvidence,
  getCardWithReviewById,
  getCardsDueForReview,
  getDeckById,
  getLearnerProfile,
  getLessonSessions,
  getPackDeck,
  getPackItems,
} from '../storage/database';
import { LessonSession } from '../models/learning';
import { toLocalDateKey } from '../utils/dates';
import {
  CapabilityModality,
  CapabilityPath,
  MEANINGFUL_DELAY_MS,
  getCapabilityPath,
} from './capabilityEngine';

export interface MandarinStretch {
  goalId: string;
  goalTitle: string;
  lessonId: string;
  phraseKey: string;
  hanzi: string;
  pinyin: string;
  english: string;
  audioKey: string;
}

export interface MandarinPlanAlternative {
  kind: 'review' | 'lesson' | 'return';
  title: string;
  minutes: number;
  reason: string;
  score: number;
  lessonId?: string;
  deckId?: number;
  deckName?: string;
  dueCount?: number;
  canDoId?: string;
  stepId?: string;
  modality?: CapabilityModality;
}

export interface PlannerScoreInput {
  goalValue: number;
  gap: number;
  forgettingRisk: number;
  minutes: number;
  budgetMinutes: number;
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const DAY_MS = 24 * 60 * 60 * 1000;
/** First retention horizon after an independent skill is first maintained. */
export const MAINTENANCE_INTERVAL_DAYS = 14;

/**
 * A small, visible utility function, not a pretend "AI" score. Weights:
 * forgetting risk 50%, skill gap 30%, goal value 20%. The time-fit multiplier
 * reduces a candidate that would overrun the learner's stated budget.
 */
export function scorePlannerCandidate(input: PlannerScoreInput): number {
  const fit =
    input.minutes <= 0
      ? 1
      : Math.min(1, Math.max(0, input.budgetMinutes) / input.minutes);
  const raw =
    0.5 * clamp01(input.forgettingRisk) +
    0.3 * clamp01(input.gap) +
    0.2 * clamp01(input.goalValue);
  return Math.round(raw * fit * 1000) / 1000;
}

const GAP_BY_LEVEL: Record<string, number> = {
  not_started: 1,
  seen: 0.85,
  recognised: 0.65,
  with_support: 0.65,
  independent: 0.3,
  maintained: 0.2,
};

function lessonGapScore(capability: CapabilityPath, lessonId: string): number {
  const modalities = capability.goals
    .flatMap((goal) => goal.canDos)
    .filter((canDo) => canDo.lessonId === lessonId)
    .flatMap((canDo) => canDo.modalities);
  if (modalities.length === 0) return 1;
  return (
    modalities.reduce((sum, item) => sum + (GAP_BY_LEVEL[item.level] ?? 0.8), 0) /
    modalities.length
  );
}

type PlannerChoice =
  | {
      kind: 'review';
      score: number;
      title: string;
      minutes: number;
      reason: string;
      deckId: number;
      deckName: string;
      dueCount: number;
    }
  | {
      kind: 'lesson';
      score: number;
      title: string;
      subtitle: string;
      minutes: number;
      reason: string;
      lessonId: string;
      goalId: string;
      goalTitle: string;
      fallbackMinutes: number | null;
    }
  | {
      kind: 'return';
      score: number;
      title: string;
      subtitle: string;
      minutes: number;
      reason: string;
      lessonId: string;
      goalId: string;
      goalTitle: string;
      daysSince: number;
      canDoId: string;
      canDoTitle: string;
      modality: CapabilityModality;
      stepId: string;
    };

function toPlanAlternative(choice: PlannerChoice): MandarinPlanAlternative {
  const common: MandarinPlanAlternative = {
    kind: choice.kind,
    title: choice.title,
    minutes: choice.minutes,
    reason: choice.reason,
    score: choice.score,
  };
  if (choice.kind === 'review') {
    return {
      ...common,
      deckId: choice.deckId,
      deckName: choice.deckName,
      dueCount: choice.dueCount,
    };
  }
  if (choice.kind === 'return') {
    return {
      ...common,
      lessonId: choice.lessonId,
      canDoId: choice.canDoId,
      stepId: choice.stepId,
      modality: choice.modality,
    };
  }
  return { ...common, lessonId: choice.lessonId };
}

export type MandarinTodayPlan =
  | { kind: 'setup' }
  | {
      kind: 'lesson';
      lessonId: string;
      title: string;
      subtitle: string;
      minutes: number;
      completedLessons: number;
      totalLessons: number;
      goalId: string;
      goalTitle: string;
      fallbackMinutes: number | null;
      stretch: MandarinStretch | null;
      reason: string;
      alternatives: MandarinPlanAlternative[];
    }
  | {
      kind: 'return';
      lessonId: string;
      title: string;
      subtitle: string;
      minutes: number;
      goalId: string;
      goalTitle: string;
      daysSince: number;
      canDoId: string;
      canDoTitle: string;
      modality: CapabilityModality;
      stepId: string;
      stretch: MandarinStretch | null;
      reason: string;
      alternatives: MandarinPlanAlternative[];
    }
  | {
      kind: 'review';
      deckId: number;
      deckName: string;
      dueCount: number;
      minutes: number;
      stretch: MandarinStretch | null;
      reason: string;
      alternatives: MandarinPlanAlternative[];
    }
  | {
      kind: 'done';
      lessonId: string;
      lessonTitle: string;
      completedAt: string;
      independentCanDos: string[];
      supportedCanDos: string[];
      needsPracticeCanDos: string[];
      nextReviewDate: string | null;
      nextReviewCount: number;
      stretch: MandarinStretch | null;
      reason: string;
      alternatives: MandarinPlanAlternative[];
    };

function latestCompleted(sessions: LessonSession[]): LessonSession | null {
  return sessions
    .filter((session) => session.completedAt !== null)
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))[0] ?? null;
}

/** One goal-relevant dialogue line per day; deterministic, no extra storage. */
export function getMandarinStretch(
  goalId: string,
  now: Date = new Date()
): MandarinStretch | null {
  const goal = getMandarinGoal(goalId);
  const lesson = getMandarinLesson(goal.lessonId);
  if (!lesson) return null;
  const keys = goal.stretchPhraseKeys.filter((key) => Boolean(lesson.phrases[key]));
  if (keys.length === 0) return null;

  const day = toLocalDateKey(now);
  let hash = 0;
  for (let index = 0; index < day.length; index += 1) {
    hash = (hash * 31 + day.charCodeAt(index)) >>> 0;
  }
  const phrase = lesson.phrases[keys[hash % keys.length]];
  if (!phrase) return null;

  return {
    goalId: goal.id,
    goalTitle: goal.title,
    lessonId: lesson.id,
    phraseKey: phrase.key,
    hanzi: phrase.hanzi,
    pinyin: phrase.pinyin,
    english: phrase.english,
    audioKey: phrase.audioKey,
  };
}

interface ReturnCandidate {
  lessonId: string;
  title: string;
  subtitle: string;
  goalId: string;
  goalTitle: string;
  daysSince: number;
  maintenance: boolean;
  canDoId: string;
  canDoTitle: string;
  modality: CapabilityModality;
  stepId: string;
}

/**
 * A can-do whose latest independent evidence is at least three days old and
 * has not yet been maintained is worth a delayed return check.
 */
export function findReturnCandidate(
  capability: CapabilityPath,
  now: Date
): ReturnCandidate | null {
  let best: (ReturnCandidate & { elapsedMs: number }) | null = null;
  for (const goal of capability.goals) {
    for (const canDo of goal.canDos) {
      const lesson = getMandarinLesson(canDo.lessonId);
      if (!lesson) continue;
      for (const modality of canDo.modalities) {
        const isIndependent = modality.level === 'independent';
        const isMaintained = modality.level === 'maintained';
        if (
          (!isIndependent && !isMaintained) ||
          !modality.lastAttemptAt ||
          !modality.stepId
        ) {
          continue;
        }
        const elapsedMs = now.getTime() - new Date(modality.lastAttemptAt).getTime();
        const delayMs = isMaintained
          ? MAINTENANCE_INTERVAL_DAYS * DAY_MS
          : MEANINGFUL_DELAY_MS;
        if (elapsedMs < delayMs) continue;
        if (!best || elapsedMs > best.elapsedMs) {
          best = {
            lessonId: lesson.id,
            title: lesson.title,
            subtitle: lesson.subtitle,
            goalId: goal.goalId,
            goalTitle: goal.goalTitle,
            daysSince: Math.floor(elapsedMs / (24 * 60 * 60 * 1000)),
            maintenance: isMaintained,
            canDoId: canDo.canDoId,
            canDoTitle: canDo.title,
            modality: modality.modality,
            stepId: modality.stepId,
            elapsedMs,
          };
        }
      }
    }
  }
  if (!best) return null;
  return best;
}

export async function getMandarinTodayPlan(
  now: Date = new Date()
): Promise<MandarinTodayPlan> {
  const profile = await getLearnerProfile();
  if (!profile) return { kind: 'setup' };

  const selectedGoal = getMandarinGoal(profile.goalId);
  const lessonIds = new Set(MANDARIN_LESSONS.map((lesson) => lesson.id));
  const sessions = await getLessonSessions();
  const validCompleted = sessions.filter(
    (session) => session.completedAt !== null && lessonIds.has(session.lessonId)
  );
  const completedLessonIds = new Set(validCompleted.map((session) => session.lessonId));
  const nextLesson = getOrderedMandarinLessons(selectedGoal.id).find(
    (lesson) => !completedLessonIds.has(lesson.id)
  );
  const capability = await getCapabilityPath();

  const packDeck = await getPackDeck(MANDARIN_PACK.id);
  const deck = packDeck ? await getDeckById(packDeck.deckId) : null;
  const due = deck
    ? await getCardsDueForReview(deck.id, { includeNew: false, now })
    : [];
  const candidates: PlannerChoice[] = [];

  if (deck && due.length > 0) {
    const minutes = Math.min(
      profile.dailyMinutes,
      Math.max(3, Math.ceil(due.length * 0.5))
    );
    const oldestDueMs = Math.min(
      ...due.map((card) => new Date(card.next_review_date).getTime())
    );
    const overdueDays = Math.max(0, (now.getTime() - oldestDueMs) / DAY_MS);
    const forgettingRisk = clamp01(
      0.58 + due.length * 0.04 + overdueDays * 0.03
    );
    const score = scorePlannerCandidate({
      goalValue: 0.8,
      gap: 0.5,
      forgettingRisk,
      minutes,
      budgetMinutes: profile.dailyMinutes,
    });
    candidates.push({
      kind: 'review',
      score,
      title: `Review ${due.length} due phrase${due.length === 1 ? '' : 's'}`,
      minutes,
      reason: `${due.length} ${due.length === 1 ? 'phrase is' : 'phrases are'} due today. Review comes from forgetting risk: clearing due cards protects what you already learned.`,
      deckId: deck.id,
      deckName: deck.name,
      dueCount: due.length,
    });
  }

  if (nextLesson) {
    const lessonGoal = getMandarinGoal(nextLesson.goalId);
    const gap = lessonGapScore(capability, nextLesson.id);
    const goalValue = nextLesson.goalId === selectedGoal.id ? 0.95 : 0.7;
    const score = scorePlannerCandidate({
      goalValue,
      gap,
      forgettingRisk: 0.25,
      minutes: profile.dailyMinutes,
      budgetMinutes: profile.dailyMinutes,
    });
    candidates.push({
      kind: 'lesson',
      score,
      title: nextLesson.title,
      subtitle: nextLesson.subtitle,
      minutes: profile.dailyMinutes,
      reason:
        nextLesson.goalId === selectedGoal.id
          ? `Your chosen goal is “${lessonGoal.title}.” ${nextLesson.title} is the next mission and its skills still have a large gap.`
          : `You finished “${selectedGoal.title}.” Next up: ${lessonGoal.title}, the next skill gap in your path.`,
      lessonId: nextLesson.id,
      goalId: lessonGoal.id,
      goalTitle: lessonGoal.title,
      fallbackMinutes: profile.dailyMinutes > 5 ? 5 : null,
    });
  }

  const returnCandidate = findReturnCandidate(capability, now);
  if (returnCandidate) {
    const goalValue = returnCandidate.goalId === selectedGoal.id ? 0.9 : 0.65;
    const forgettingRisk = clamp01(0.48 + returnCandidate.daysSince * 0.06);
    const score = scorePlannerCandidate({
      goalValue,
      gap: 0.55,
      forgettingRisk,
      minutes: profile.dailyMinutes,
      budgetMinutes: profile.dailyMinutes,
    });
    candidates.push({
      kind: 'return',
      score,
      title: returnCandidate.title,
      subtitle: returnCandidate.subtitle,
      minutes: profile.dailyMinutes,
      reason: returnCandidate.maintenance
        ? `It has been ${returnCandidate.daysSince} days since you last used this. A quick refresh in a new situation keeps it ready.`
        : `It has been ${returnCandidate.daysSince} days since your last clean proof. A return check protects an independent skill before it fades.`,
      lessonId: returnCandidate.lessonId,
      goalId: returnCandidate.goalId,
      goalTitle: returnCandidate.goalTitle,
      daysSince: returnCandidate.daysSince,
      canDoId: returnCandidate.canDoId,
      canDoTitle: returnCandidate.canDoTitle,
      modality: returnCandidate.modality,
      stepId: returnCandidate.stepId,
    });
  }

  const priority: Record<PlannerChoice['kind'], number> = {
    review: 0,
    return: 1,
    lesson: 2,
  };
  candidates.sort(
    (a, b) => b.score - a.score || priority[a.kind] - priority[b.kind]
  );
  const [top, ...rest] = candidates;
  const alternatives = rest.map(toPlanAlternative);
  // The stretch follows the goal of whichever activity the planner chose.
  const stretchGoalId =
    top && (top.kind === 'lesson' || top.kind === 'return')
      ? top.goalId
      : selectedGoal.id;
  const stretch = getMandarinStretch(stretchGoalId, now);

  if (top?.kind === 'review') {
    return {
      kind: 'review',
      deckId: top.deckId,
      deckName: top.deckName,
      dueCount: top.dueCount,
      minutes: top.minutes,
      stretch,
      reason: top.reason,
      alternatives,
    };
  }
  if (top?.kind === 'lesson') {
    return {
      kind: 'lesson',
      lessonId: top.lessonId,
      title: top.title,
      subtitle: top.subtitle,
      minutes: top.minutes,
      completedLessons: completedLessonIds.size,
      totalLessons: MANDARIN_LESSONS.length,
      goalId: top.goalId,
      goalTitle: top.goalTitle,
      fallbackMinutes: top.fallbackMinutes,
      stretch,
      reason: top.reason,
      alternatives,
    };
  }
  if (top?.kind === 'return') {
    return {
      kind: 'return',
      lessonId: top.lessonId,
      title: top.title,
      subtitle: top.subtitle,
      minutes: top.minutes,
      goalId: top.goalId,
      goalTitle: top.goalTitle,
      daysSince: top.daysSince,
      canDoId: top.canDoId,
      canDoTitle: top.canDoTitle,
      modality: top.modality,
      stepId: top.stepId,
      stretch,
      reason: top.reason,
      alternatives,
    };
  }

  const last = latestCompleted(validCompleted);
  if (!last) return { kind: 'setup' };
  const lesson = getMandarinLesson(last.lessonId);
  const evidence = await getCanDoEvidence(last.id);
  const evidenceByCanDo = new Map(evidence.map((item) => [item.canDoId, item]));
  const independentCanDos: string[] = [];
  const supportedCanDos: string[] = [];
  const needsPracticeCanDos: string[] = [];
  for (const canDo of lesson?.canDos ?? []) {
    const outcome = evidenceByCanDo.get(canDo.id);
    if (!outcome) continue;
    if (outcome.status === 'independent') independentCanDos.push(canDo.title);
    else if (outcome.status === 'with_support') supportedCanDos.push(canDo.title);
    else needsPracticeCanDos.push(canDo.title);
  }

  const items = await getPackItems(MANDARIN_PACK.id);
  const cardStates = deck
    ? await Promise.all(items.map((item) => getCardWithReviewById(item.cardId)))
    : [];
  const scheduled = cardStates.filter(
    (card): card is NonNullable<typeof card> =>
      card !== null && card.last_review_date !== null
  );
  let nextReviewDate: string | null = null;
  let nextReviewCount = 0;
  if (scheduled.length > 0) {
    const earliest = Math.min(
      ...scheduled.map((card) => new Date(card.next_review_date).getTime())
    );
    nextReviewDate = new Date(earliest).toISOString();
    const earliestKey = toLocalDateKey(nextReviewDate);
    nextReviewCount = scheduled.filter(
      (card) => toLocalDateKey(card.next_review_date) === earliestKey
    ).length;
  }

  return {
    kind: 'done',
    lessonId: last.lessonId,
    lessonTitle: lesson?.title ?? 'Mandarin lesson',
    completedAt: last.completedAt ?? now.toISOString(),
    independentCanDos,
    supportedCanDos,
    needsPracticeCanDos,
    nextReviewDate,
    nextReviewCount,
    stretch,
    reason:
      'You have completed today’s plan. Your Mandarin is steady — use it in a scenario or come back when a refresh is due.',
    alternatives: [],
  };
}
