export type LessonStepAvailability = 'core' | 'standard-plus' | 'long-bonus';

export interface LessonPhrase {
  key: string;
  hanzi: string;
  pinyin: string;
  english: string;
  audioKey: string;
  note?: string;
}

export interface DialogueLine {
  role: 'them' | 'you';
  phraseKey: string;
}

interface BaseStep {
  id: string;
  title: string;
  availability?: LessonStepAvailability;
}

export interface MissionStep extends BaseStep {
  kind: 'mission';
  body: string;
  bullets: string[];
}

export interface DialogueStep extends BaseStep {
  kind: 'dialogue';
  scene: string;
  instruction?: string;
  lines: DialogueLine[];
  shadow?: boolean;
}

export interface NoticeStep extends BaseStep {
  kind: 'notice';
  intro: string;
  phraseKeys: string[];
  pattern?: {
    formula: string;
    meaning: string;
    examples: string[];
  };
  note?: string;
}

export interface ChoiceStep extends BaseStep {
  kind: 'choice';
  prompt: string;
  audioKey: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  capability: 'listening' | 'transfer';
  canDoIds: string[];
  transcriptKey?: string;
}

export interface BuildStep extends BaseStep {
  kind: 'build';
  prompt: string;
  tokens: string[];
  answer: string;
  /** Optional fill-in-the-blank variant. before + answer + after = answer. */
  cloze?: { before: string; after: string; answer: string };
  explanation: string;
  audioKey?: string;
  capability: 'recall';
  canDoIds: string[];
  itemKey: string;
}

export interface SpeakStep extends BaseStep {
  kind: 'speak';
  scenario: string;
  prompt: string;
  targetPhraseKey: string;
  tip?: string;
  speechTip?: string;
  capability: 'speaking';
  canDoIds: string[];
  itemKey: string;
}

export type LessonStep =
  | MissionStep
  | DialogueStep
  | NoticeStep
  | ChoiceStep
  | BuildStep
  | SpeakStep;

export interface LessonCanDo {
  id: string;
  title: string;
  statement: string;
  /** Target phrases whose review-card success supports recognition. */
  recognitionPhraseKeys?: string[];
}

export interface LessonDefinition {
  id: string;
  goalId: string;
  title: string;
  subtitle: string;
  mission: string;
  level: string;
  /** Translation key for the other speaker in dialogue, e.g. lesson.cafeWorker. */
  roles?: { themKey: string };
  phrases: Record<string, LessonPhrase>;
  targetPhraseKeys: string[];
  steps: LessonStep[];
  canDos: LessonCanDo[];
}

export interface LessonStepResult {
  correct: boolean;
  usedSupport: boolean;
  evidence: string;
  response?: string;
  feedback?: string;
}

export type CanDoStatus = 'independent' | 'with_support' | 'not_yet';

export interface CanDoOutcome {
  canDoId: string;
  title: string;
  statement: string;
  status: CanDoStatus;
  evidence: string;
}

export function getLessonSteps(
  lesson: LessonDefinition,
  dailyMinutes: number
): LessonStep[] {
  return lesson.steps.filter((step) => {
    const availability = step.availability ?? 'core';
    if (availability === 'standard-plus') return dailyMinutes >= 10;
    if (availability === 'long-bonus') return dailyMinutes >= 15;
    return true;
  });
}

export function evaluateCanDos(
  lesson: LessonDefinition,
  includedSteps: LessonStep[],
  results: Record<string, LessonStepResult>
): CanDoOutcome[] {
  const outcomes: CanDoOutcome[] = [];

  for (const canDo of lesson.canDos) {
    const evidenceSteps = includedSteps.filter(
      (step) => step.kind !== 'mission' && step.kind !== 'dialogue' && step.kind !== 'notice' && step.canDoIds.includes(canDo.id)
    );
    if (evidenceSteps.length === 0) continue;

    const stepResults = evidenceSteps.map((step) => results[step.id]);
    const complete = stepResults.length === evidenceSteps.length &&
      stepResults.every((result) => Boolean(result));
    const independent =
      complete && stepResults.every((result) => result.correct && !result.usedSupport);
    const producedWithSupport =
      complete && stepResults.every((result) => result.correct);
    const status: CanDoStatus = independent
      ? 'independent'
      : producedWithSupport
        ? 'with_support'
        : 'not_yet';
    const evidence = stepResults
      .filter((result): result is LessonStepResult => Boolean(result))
      .map((result) => result.evidence)
      .join(' · ');

    outcomes.push({
      canDoId: canDo.id,
      title: canDo.title,
      statement: canDo.statement,
      status,
      evidence: evidence || 'Needs another attempt.',
    });
  }

  return outcomes;
}
