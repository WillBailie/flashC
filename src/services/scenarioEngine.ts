import {
  ScenarioChoiceTurn,
  ScenarioMission,
  ScenarioTurn,
  ScenarioTypedTurn,
  ScenarioVoiceTurn,
  getMandarinLesson,
} from '../content/mandarin';
import { recordLessonAttempt } from '../storage/database';
import {
  BuildErrorTag,
  diagnoseTypedAnswer,
  normalizeTypedAnswer,
} from '../utils/productionFeedback';
import type {
  CapabilityModality,
  CapabilityPath,
  MasteryLevel,
} from './capabilityEngine';

const ANY_PUNCTUATION = /[，。？！、,.?!;；:：]/g;

/** Roleplay replies ignore spacing and punctuation; the words are what matter. */
export function normalizeScenarioReply(value: string): string {
  return normalizeTypedAnswer(value).replace(ANY_PUNCTUATION, '');
}

export function isScenarioTypedReplyCorrect(
  turn: ScenarioTypedTurn,
  typed: string
): boolean {
  const normalized = normalizeScenarioReply(typed);
  return (
    normalized.length > 0 &&
    turn.acceptedAnswers.some(
      (answer) => normalizeScenarioReply(answer) === normalized
    )
  );
}

export interface ScenarioTypedGrade {
  correct: boolean;
  errorTag: BuildErrorTag | null;
}

/**
 * Grade a typed scenario reply. The first accepted answer is the model the
 * targeted hint compares against; any accepted variant still counts.
 */
export function gradeScenarioTypedReply(
  turn: ScenarioTypedTurn,
  typed: string
): ScenarioTypedGrade {
  if (isScenarioTypedReplyCorrect(turn, typed)) return { correct: true, errorTag: null };
  return {
    correct: false,
    errorTag: diagnoseTypedAnswer(typed, turn.acceptedAnswers[0]) ?? 'word_choice',
  };
}

export function isScenarioVoiceTranscriptMatch(
  turn: ScenarioVoiceTurn,
  transcript: string
): boolean {
  const normalized = normalizeScenarioReply(transcript);
  return (
    normalized.length > 0 &&
    turn.acceptedAnswers.some(
      (answer) => normalizeScenarioReply(answer) === normalized
    )
  );
}

export function gradeScenarioVoiceTranscript(
  turn: ScenarioVoiceTurn,
  transcript: string
): ScenarioTypedGrade {
  if (isScenarioVoiceTranscriptMatch(turn, transcript)) {
    return { correct: true, errorTag: null };
  }
  return {
    correct: false,
    errorTag: diagnoseTypedAnswer(transcript, turn.acceptedAnswers[0]) ?? 'word_choice',
  };
}

export function isScenarioChoiceReplyCorrect(
  turn: ScenarioChoiceTurn,
  optionIndex: number
): boolean {
  return optionIndex === turn.correctIndex;
}

export function createScenarioSessionId(scenarioId: string): string {
  return `scenario-${scenarioId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface ScenarioAttemptDraft {
  lessonId: string;
  stepId: string;
  itemKey: string | null;
  capability: string;
  format: 'scenario_typed' | 'scenario_choice' | 'scenario_voice';
  correct: boolean;
  usedSupport: boolean;
  response: string | null;
  feedback: string;
}

export interface ScenarioSpeechProvenance {
  provider: 'deepseek-asr' | 'self-check';
  requestId?: string;
  outcome: 'matched' | 'independent' | 'support' | 'not_yet';
}

function evidenceStep(turn: ScenarioTurn) {
  const lesson = getMandarinLesson(turn.evidence.lessonId);
  const step = lesson?.steps.find((item) => item.id === turn.evidence.stepId);
  if (!step || !('capability' in step)) {
    throw new Error(
      `Scenario turn "${turn.id}" points at missing or unscored step "${turn.evidence.stepId}".`
    );
  }
  return { lesson, step };
}

/**
 * Scenario evidence feeds the same lesson_attempts stream the capability
 * engine already reads. The format and feedback tag keep provenance visible.
 */
export function buildScenarioAttemptDraft(
  scenario: ScenarioMission,
  turn: ScenarioTurn,
  input: {
    correct: boolean;
    usedSupport: boolean;
    response: string | null;
    speech?: ScenarioSpeechProvenance;
  }
): ScenarioAttemptDraft {
  const { step } = evidenceStep(turn);
  const source = scenario.provenance?.source ?? 'curated';
  const modelTag =
    source === 'ai' ? `:${scenario.provenance?.model ?? 'unknown'}` : '';
  let feedback = `${turn.feedback}\n[scenario:${scenario.id}:${turn.id}:${source}${modelTag}]`;
  if (turn.kind === 'voice' && input.speech) {
    const requestTag = input.speech.requestId ? `:${input.speech.requestId}` : '';
    feedback += `\n[speech:${input.speech.provider}${requestTag}:${input.speech.outcome}]`;
  }
  return {
    lessonId: turn.evidence.lessonId,
    stepId: turn.evidence.stepId,
    itemKey:
      turn.evidence.itemKey ??
      ('itemKey' in step ? step.itemKey ?? null : null),
    capability: step.capability,
    format:
      turn.kind === 'typed'
        ? 'scenario_typed'
        : turn.kind === 'choice'
          ? 'scenario_choice'
          : 'scenario_voice',
    correct: input.correct,
    usedSupport: input.usedSupport,
    response: input.response,
    feedback,
  };
}

export async function recordScenarioTurnAttempt(
  scenario: ScenarioMission,
  turn: ScenarioTurn,
  input: {
    sessionId: string;
    correct: boolean;
    usedSupport: boolean;
    response: string | null;
    speech?: ScenarioSpeechProvenance;
  }
): Promise<void> {
  const draft = buildScenarioAttemptDraft(scenario, turn, input);
  await recordLessonAttempt({
    sessionId: input.sessionId,
    ...draft,
    attemptedAt: new Date().toISOString(),
  });
}

function stepModality(
  step: ReturnType<typeof evidenceStep>['step']
): CapabilityModality | null {
  if (step.kind === 'build') return 'writing';
  if (step.kind === 'choice') return 'listening';
  if (step.kind === 'speak') return 'speaking';
  return null;
}

export interface ScenarioEvidenceChange {
  canDoId: string;
  title: string;
  modality: CapabilityModality;
  before: MasteryLevel;
  after: MasteryLevel;
}

function levelInPath(
  path: CapabilityPath | null,
  canDoId: string,
  modality: CapabilityModality
): MasteryLevel {
  return (
    path?.goals
      .flatMap((goal) => goal.canDos)
      .find((canDo) => canDo.canDoId === canDoId)
      ?.modalities.find((item) => item.modality === modality)?.level ?? 'not_started'
  );
}

/**
 * The completion proof names only the can-do/modalities that this scenario
 * actually wrote evidence for, with before/after levels for a readable delta.
 */
export function summarizeScenarioEvidence(
  before: CapabilityPath | null,
  after: CapabilityPath,
  scenario: ScenarioMission,
  turns: ScenarioTurn[] = scenario.turns
): ScenarioEvidenceChange[] {
  const targets = new Map<string, { canDoId: string; modality: CapabilityModality }>();
  for (const turn of turns) {
    const { step } = evidenceStep(turn);
    const modality = stepModality(step);
    if (!modality) continue;
    for (const canDoId of step.canDoIds) {
      targets.set(`${canDoId}:${modality}`, { canDoId, modality });
    }
  }
  return [...targets.values()].flatMap(({ canDoId, modality }) => {
    const title =
      after.goals
        .flatMap((goal) => goal.canDos)
        .find((canDo) => canDo.canDoId === canDoId)?.title ?? canDoId;
    return [
      {
        canDoId,
        title,
        modality,
        before: levelInPath(before, canDoId, modality),
        after: levelInPath(after, canDoId, modality),
      },
    ];
  });
}
