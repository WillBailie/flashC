import { CanDoEvidence, LessonAttempt, LessonSession } from '../models/learning';
import {
  getAllCanDoEvidence,
  getAllLessonAttempts,
  getLessonSessions,
} from '../storage/database';
import { addLocalDays, toLocalDateKey } from '../utils/dates';
import {
  CapabilityModality,
  MasteryLevel,
  deriveCapabilityPath,
} from './capabilityEngine';
import { MandarinTodayPlan, getMandarinTodayPlan } from './mandarinPlan';

export interface CoachAttention {
  canDoId: string;
  title: string;
  modality: CapabilityModality;
  level: MasteryLevel;
  lastAttemptAt: string | null;
}

export interface WeeklyCoachReport {
  startDate: string;
  endDate: string;
  completedSessions: number;
  lessonAttempts: number;
  newIndependentCanDos: string[];
  independentCanDosThisWeek: string[];
  needsAttention: CoachAttention[];
  dueReviewCount: number;
  nextAction: { kind: MandarinTodayPlan['kind']; title: string; reason: string };
}

function nextActionFromPlan(plan: MandarinTodayPlan): WeeklyCoachReport['nextAction'] {
  if (plan.kind === 'setup') {
    return {
      kind: 'setup',
      title: 'Set up your Mandarin plan',
      reason: 'Choose a goal and a time budget to start.',
    };
  }
  if (plan.kind === 'lesson' || plan.kind === 'return') {
    return { kind: plan.kind, title: plan.title, reason: plan.reason };
  }
  if (plan.kind === 'review') {
    return {
      kind: 'review',
      title: `Review ${plan.dueCount} due phrases`,
      reason: plan.reason,
    };
  }
  return { kind: 'done', title: 'You’re caught up for today', reason: plan.reason };
}

/** Pure builder so the coach's claims can be tested against real inputs. */
export function buildWeeklyCoachReport(input: {
  attempts: LessonAttempt[];
  evidence: CanDoEvidence[];
  sessions: LessonSession[];
  plan: MandarinTodayPlan;
  now: Date;
}): WeeklyCoachReport {
  const { attempts, evidence, sessions, plan, now } = input;
  const start = addLocalDays(now, -6);
  const startIso = start.toISOString();
  const endIso = now.toISOString();
  const capability = deriveCapabilityPath(attempts);
  const titles = new Map<string, string>();
  for (const goal of capability.goals) {
    for (const canDo of goal.canDos) titles.set(canDo.canDoId, canDo.title);
  }

  const firstIndependent = new Set<number>();
  const seenIndependent = new Set<string>();
  for (const row of [...evidence].sort((a, b) => a.id - b.id)) {
    if (row.status !== 'independent' || seenIndependent.has(row.canDoId)) continue;
    seenIndependent.add(row.canDoId);
    firstIndependent.add(row.id);
  }

  const newIndependent = new Set<string>();
  const independentThisWeek = new Set<string>();
  for (const row of evidence) {
    if (row.status !== 'independent') continue;
    if (row.createdAt < startIso || row.createdAt > endIso) continue;
    independentThisWeek.add(row.canDoId);
    if (firstIndependent.has(row.id)) newIndependent.add(row.canDoId);
  }

  const needsAttention: CoachAttention[] = [];
  for (const goal of capability.goals) {
    for (const canDo of goal.canDos) {
      for (const item of canDo.modalities) {
        if (item.level === 'seen' || item.level === 'with_support') {
          needsAttention.push({
            canDoId: canDo.canDoId,
            title: canDo.title,
            modality: item.modality,
            level: item.level,
            lastAttemptAt: item.lastAttemptAt,
          });
        }
      }
    }
  }
  needsAttention.sort((a, b) => {
    const aTime = a.lastAttemptAt ? new Date(a.lastAttemptAt).getTime() : 0;
    const bTime = b.lastAttemptAt ? new Date(b.lastAttemptAt).getTime() : 0;
    return aTime - bTime;
  });

  return {
    startDate: toLocalDateKey(start),
    endDate: toLocalDateKey(now),
    completedSessions: sessions.filter(
      (session) =>
        session.completedAt !== null &&
        session.completedAt >= startIso &&
        session.completedAt <= endIso
    ).length,
    lessonAttempts: attempts.filter(
      (attempt) => attempt.attemptedAt >= startIso && attempt.attemptedAt <= endIso
    ).length,
    newIndependentCanDos: [...newIndependent]
      .map((id) => titles.get(id))
      .filter((title): title is string => Boolean(title)),
    independentCanDosThisWeek: [...independentThisWeek]
      .map((id) => titles.get(id))
      .filter((title): title is string => Boolean(title)),
    needsAttention: needsAttention.slice(0, 5),
    dueReviewCount: plan.kind === 'review' ? plan.dueCount : 0,
    nextAction: nextActionFromPlan(plan),
  };
}

export async function getWeeklyCoachReport(
  now: Date = new Date()
): Promise<WeeklyCoachReport> {
  const [attempts, evidence, sessions, plan] = await Promise.all([
    getAllLessonAttempts(),
    getAllCanDoEvidence(),
    getLessonSessions(),
    getMandarinTodayPlan(now),
  ]);
  return buildWeeklyCoachReport({ attempts, evidence, sessions, plan, now });
}
