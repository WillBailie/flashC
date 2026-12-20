import {
  MANDARIN_GOALS,
  MANDARIN_SCENARIOS,
  getMandarinLesson,
  getMandarinScenario,
  getMandarinScenarioForGoal,
} from '../../content/mandarin';
import * as database from '../../storage/database';
import { getCapabilityPath } from '../capabilityEngine';
import {
  buildScenarioAttemptDraft,
  gradeScenarioTypedReply,
  gradeScenarioVoiceTranscript,
  isScenarioChoiceReplyCorrect,
  isScenarioTypedReplyCorrect,
  isScenarioVoiceTranscriptMatch,
  recordScenarioTurnAttempt,
} from '../scenarioEngine';

jest.mock('expo-sqlite');

describe('curated Mandarin scenario content', () => {
  test('one scenario per goal, each with a surprise turn and valid evidence references', () => {
    expect(MANDARIN_SCENARIOS.map((scenario) => scenario.goalId).sort()).toEqual(
      MANDARIN_GOALS.map((goal) => goal.id).sort()
    );
    for (const goal of MANDARIN_GOALS) {
      expect(getMandarinScenarioForGoal(goal.id)).not.toBeNull();
    }

    for (const scenario of MANDARIN_SCENARIOS) {
      expect(getMandarinScenario(scenario.id)).toBe(scenario);
      expect(scenario.turns.filter((turn) => turn.isSurprise)).toHaveLength(1);
      expect(scenario.turns.filter((turn) => turn.kind === 'voice')).toHaveLength(1);
      expect(scenario.turns.length).toBeGreaterThanOrEqual(3);
      expect(scenario.minutes).toBeLessThanOrEqual(5);
      for (const turn of scenario.turns) {
        const lesson = getMandarinLesson(turn.evidence.lessonId);
        const step = lesson?.steps.find((item) => item.id === turn.evidence.stepId);
        expect(step).toBeDefined();
        expect(step && 'capability' in step).toBe(true);
        expect(turn.evidence.lessonId).toBe(scenario.lessonId);
        expect(turn.modelAnswer.length).toBeGreaterThan(0);
        expect(turn.feedback.length).toBeGreaterThan(10);
        if (turn.kind === 'typed' || turn.kind === 'voice') {
          expect(turn.acceptedAnswers).toContain(turn.modelAnswer);
          expect(turn.acceptedAnswers.length).toBeGreaterThan(0);
          if (turn.kind === 'voice') {
            expect(lesson!.phrases[turn.targetPhraseKey]).toBeDefined();
            expect(step?.kind).toBe('speak');
          }
        } else {
          expect(turn.options[turn.correctIndex]).toBe(turn.modelAnswer);
        }
      }
    }
  });
});

describe('scenario reply grading', () => {
  const cafe = getMandarinScenario('cafe-no-tea')!;
  const typedTurn = cafe.turns[0];
  if (typedTurn.kind !== 'typed') throw new Error('expected typed turn');
  const surpriseTurn = cafe.turns[1];
  if (surpriseTurn.kind !== 'typed') throw new Error('expected typed surprise');
  const choiceTurn = cafe.turns[3];
  if (choiceTurn.kind !== 'choice') throw new Error('expected choice turn');
  const voiceTurn = cafe.turns.find((turn) => turn.id === 'cafe-say-to-go');
  if (!voiceTurn || voiceTurn.kind !== 'voice') throw new Error('expected voice turn');

  test('a typed reply is correct without keyboard punctuation and accepts a changed target', () => {
    expect(isScenarioTypedReplyCorrect(typedTurn, ' 我要一杯茶 ')).toBe(true);
    expect(isScenarioTypedReplyCorrect(typedTurn, '我要一杯茶.')).toBe(true);
    expect(isScenarioTypedReplyCorrect(surpriseTurn, '我要一杯咖啡。')).toBe(true);
    expect(isScenarioTypedReplyCorrect(surpriseTurn, '我要一杯茶。')).toBe(false);
  });

  test('a wrong typed reply returns a targeted production tag', () => {
    expect(gradeScenarioTypedReply(typedTurn, '我要一杯咖啡。')).toEqual({
      correct: false,
      errorTag: 'word_choice',
    });
    expect(gradeScenarioTypedReply(typedTurn, '我要茶。').errorTag).toBe('missing_piece');
    expect(gradeScenarioTypedReply(typedTurn, '我要一杯茶。')).toEqual({
      correct: true,
      errorTag: null,
    });
  });

  test('choice grading is exact', () => {
    expect(isScenarioChoiceReplyCorrect(choiceTurn, 1)).toBe(true);
    expect(isScenarioChoiceReplyCorrect(choiceTurn, 0)).toBe(false);
  });

  test('a voice transcript reports intelligibility without needing punctuation', () => {
    expect(isScenarioVoiceTranscriptMatch(voiceTurn, '带走谢谢')).toBe(true);
    expect(isScenarioVoiceTranscriptMatch(voiceTurn, '带我走，谢谢')).toBe(false);
    expect(gradeScenarioVoiceTranscript(voiceTurn, '带走，谢谢！')).toEqual({
      correct: true,
      errorTag: null,
    });
    expect(gradeScenarioVoiceTranscript(voiceTurn, '谢谢').correct).toBe(false);
  });
});

describe('scenario evidence bridge', () => {
  test('a scenario reply becomes a provenance-tagged draft on the lesson step', () => {
    const cafe = getMandarinScenario('cafe-no-tea')!;
    const surprise = cafe.turns[1];
    const draft = buildScenarioAttemptDraft(cafe, surprise, {
      correct: true,
      usedSupport: false,
      response: '我要一杯咖啡。',
    });
    expect(draft).toMatchObject({
      lessonId: 'zh-cafe-01',
      stepId: 'build_tea',
      itemKey: 'order_coffee',
      capability: 'recall',
      format: 'scenario_typed',
      correct: true,
      usedSupport: false,
      response: '我要一杯咖啡。',
    });
    expect(draft.feedback).toContain(
      '[scenario:cafe-no-tea:cafe-substitution:curated]'
    );

    const directions = getMandarinScenario('transit-roadworks')!;
    const choice = buildScenarioAttemptDraft(directions, directions.turns[2], {
      correct: true,
      usedSupport: true,
      response: directions.turns[2].modelAnswer,
    });
    expect(choice).toMatchObject({
      lessonId: 'zh-transit-01',
      stepId: 'choose_turn',
      itemKey: null,
      capability: 'listening',
      format: 'scenario_choice',
      usedSupport: true,
    });

    const cafeVoiceTurn = cafe.turns.find((turn) => turn.id === 'cafe-say-to-go');
    if (!cafeVoiceTurn || cafeVoiceTurn.kind !== 'voice') {
      throw new Error('expected voice turn');
    }
    const voiceDraft = buildScenarioAttemptDraft(cafe, cafeVoiceTurn, {
      correct: true,
      usedSupport: false,
      response: '带走，谢谢',
      speech: { provider: 'deepseek-asr', requestId: 'req-1', outcome: 'matched' },
    });
    expect(voiceDraft).toMatchObject({
      lessonId: 'zh-cafe-01',
      stepId: 'speak_to_go',
      itemKey: 'to_go',
      capability: 'speaking',
      format: 'scenario_voice',
      correct: true,
      usedSupport: false,
      response: '带走，谢谢',
    });
    expect(voiceDraft.feedback).toContain('[speech:deepseek-asr:req-1:matched]');
    const selfDraft = buildScenarioAttemptDraft(cafe, cafeVoiceTurn, {
      correct: false,
      usedSupport: true,
      response: 'self:not_yet',
      speech: { provider: 'self-check', outcome: 'not_yet' },
    });
    expect(selfDraft.feedback).toContain('[speech:self-check:not_yet]');
  });

  test('recording a scenario turn updates the same capability state through lesson attempts', async () => {
    await database.getDatabase();
    const cafe = getMandarinScenario('cafe-no-tea')!;
    const surprise = cafe.turns[1];
    await recordScenarioTurnAttempt(cafe, surprise, {
      sessionId: 'scenario-test-session',
      correct: true,
      usedSupport: false,
      response: '我要一杯咖啡。',
    });

    const attempts = await database.getAllLessonAttempts();
    expect(attempts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sessionId: 'scenario-test-session',
          stepId: 'build_tea',
          format: 'scenario_typed',
          itemKey: 'order_coffee',
          correct: true,
        }),
      ])
    );

    const path = await getCapabilityPath();
    const orderDrink = path.goals
      .flatMap((goal) => goal.canDos)
      .find((canDo) => canDo.canDoId === 'order_drink');
    const writing = orderDrink?.modalities.find((item) => item.modality === 'writing');
    expect(writing?.level).toBe('independent');
    expect(writing?.evidenceCount).toBe(1);
  });
});
