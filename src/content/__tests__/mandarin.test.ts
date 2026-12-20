import { evaluateCanDos, getLessonSteps, LessonStepResult } from '../lessonTypes';
import {
  MANDARIN_AUDIO,
  MANDARIN_CAFE_LESSON,
  MANDARIN_GOALS,
  MANDARIN_LESSONS,
  MANDARIN_PACK,
  MANDARIN_RETURN_CHALLENGES,
  getMandarinGoal,
  getMandarinLesson,
  getOrderedMandarinLessons,
} from '../mandarin';

const lesson = MANDARIN_CAFE_LESSON;

describe('Mandarin flagship content', () => {
  test('pack is fixed to Mandarin Chinese with stable lesson lookup', () => {
    expect(MANDARIN_PACK.language).toBe('zh-CN');
    expect(MANDARIN_PACK.displayName).toBe('Mandarin Chinese');
    expect(getMandarinLesson(lesson.id)).toBe(lesson);
    expect(getMandarinLesson('missing')).toBeNull();
  });

  test('every phrase is complete and every referenced audio key exists', () => {
    for (const [key, phrase] of Object.entries(lesson.phrases)) {
      expect(phrase.key).toBe(key);
      expect(phrase.hanzi.trim().length).toBeGreaterThan(0);
      expect(phrase.pinyin.trim().length).toBeGreaterThan(0);
      expect(phrase.english.trim().length).toBeGreaterThan(0);
      expect(MANDARIN_AUDIO[phrase.audioKey]).toBeDefined();
    }
    for (const step of lesson.steps) {
      if (step.kind === 'dialogue') {
        for (const line of step.lines) {
          expect(lesson.phrases[line.phraseKey]).toBeDefined();
        }
      }
      if (step.kind === 'choice') {
        expect(MANDARIN_AUDIO[step.audioKey]).toBeDefined();
        if (step.transcriptKey) expect(lesson.phrases[step.transcriptKey]).toBeDefined();
      }
      if (step.kind === 'build' && step.audioKey) {
        expect(MANDARIN_AUDIO[step.audioKey]).toBeDefined();
      }
      if (step.kind === 'speak') {
        expect(lesson.phrases[step.targetPhraseKey]).toBeDefined();
      }
    }
  });

  test('the cafe lesson has real audio for all six target phrases and all exercises', () => {
    expect(lesson.targetPhraseKeys).toHaveLength(6);
    for (const key of lesson.targetPhraseKeys) {
      const phrase = lesson.phrases[key];
      expect(phrase).toBeDefined();
      expect(MANDARIN_AUDIO[phrase.audioKey]).toBeDefined();
    }
    expect(Object.keys(MANDARIN_AUDIO)).toEqual(
      expect.arrayContaining([
        'hello',
        'order_coffee',
        'order_tea',
        'how_much',
        'for_here',
        'to_go',
        'dialogue_what_would_you_like',
        'dialogue_order_coffee',
        'dialogue_here_or_to_go',
        'dialogue_to_go_price',
      ])
    );
  });

  test('build steps can form their answer but are not pre-sorted', () => {
    const builds = lesson.steps.filter((step) => step.kind === 'build');
    expect(builds.length).toBeGreaterThanOrEqual(2);
    for (const step of builds) {
      if (step.kind !== 'build') throw new Error('narrowing');
      expect([...step.tokens.join('')].sort()).toEqual([...step.answer].sort());
      expect(step.tokens.join('')).not.toBe(step.answer);
      expect(step.tokens.length).toBeGreaterThan(1);
    }
  });

  test('five, ten, and fifteen minute paths differ as designed', () => {
    const quick = getLessonSteps(lesson, 5).map((step) => step.id);
    const standard = getLessonSteps(lesson, 10).map((step) => step.id);
    const deep = getLessonSteps(lesson, 15).map((step) => step.id);

    expect(quick).not.toContain('build_price');
    expect(quick).not.toContain('shadow_dialogue');
    expect(standard).toContain('build_price');
    expect(standard).not.toContain('shadow_dialogue');
    expect(deep).toContain('build_price');
    expect(deep).toContain('shadow_dialogue');
    expect(quick).toContain('build_tea');
    expect(quick).toContain('choose_here_or_to_go');
    expect(quick).toContain('speak_to_go');
  });

  test('every can-do has evidence steps and optional steps gate the price can-do', () => {
    const scorable = lesson.steps.filter(
      (step) => step.kind === 'choice' || step.kind === 'build' || step.kind === 'speak'
    );
    for (const canDo of lesson.canDos) {
      expect(scorable.some((step) => step.canDoIds.includes(canDo.id))).toBe(true);
    }
    const quickCanDos = new Set(
      scorable
        .filter((step) => !getLessonSteps(lesson, 5).every((item) => item.id !== step.id))
        .flatMap((step) => ('canDoIds' in step ? step.canDoIds : []))
    );
    expect(quickCanDos.has('ask_price')).toBe(false);
  });
});

describe('evaluateCanDos', () => {
  const result = (overrides: Partial<LessonStepResult> = {}): LessonStepResult => ({
    correct: true,
    usedSupport: false,
    evidence: 'did it',
    ...overrides,
  });

  test('all first-try evidence earns independent outcomes', () => {
    const steps = getLessonSteps(lesson, 10);
    const results: Record<string, LessonStepResult> = {};
    for (const step of steps) {
      if (step.kind === 'choice' || step.kind === 'build' || step.kind === 'speak') {
        results[step.id] = result();
      }
    }
    const outcomes = evaluateCanDos(lesson, steps, results);
    expect(outcomes.map((item) => item.canDoId)).toEqual([
      'order_drink',
      'ask_price',
      'handle_followup',
    ]);
    expect(outcomes.every((item) => item.status === 'independent')).toBe(true);
  });

  test('a supported step makes only its can-do supported', () => {
    const steps = getLessonSteps(lesson, 10);
    const results: Record<string, LessonStepResult> = {};
    for (const step of steps) {
      if (step.kind === 'choice' || step.kind === 'build' || step.kind === 'speak') {
        results[step.id] = result({
          usedSupport: step.id === 'choose_here_or_to_go',
        });
      }
    }
    const outcomes = evaluateCanDos(lesson, steps, results);
    expect(outcomes.find((item) => item.canDoId === 'order_drink')?.status).toBe('independent');
    expect(outcomes.find((item) => item.canDoId === 'handle_followup')?.status).toBe('with_support');
  });

  test('a "not yet" speaking check is reported as not yet, not as supported', () => {
    const steps = getLessonSteps(lesson, 10);
    const results: Record<string, LessonStepResult> = {};
    for (const step of steps) {
      if (step.kind === 'choice' || step.kind === 'build' || step.kind === 'speak') {
        results[step.id] = result(
          step.id === 'speak_to_go'
            ? { correct: false, usedSupport: true, evidence: 'Not yet.' }
            : {}
        );
      }
    }
    const outcomes = evaluateCanDos(lesson, steps, results);
    expect(outcomes.find((item) => item.canDoId === 'order_drink')?.status).toBe('independent');
    expect(outcomes.find((item) => item.canDoId === 'handle_followup')?.status).toBe('not_yet');
  });

  test('a five-minute path never claims the skipped price can-do', () => {
    const steps = getLessonSteps(lesson, 5);
    const results: Record<string, LessonStepResult> = {};
    for (const step of steps) {
      if (step.kind === 'choice' || step.kind === 'build' || step.kind === 'speak') {
        results[step.id] = result();
      }
    }
    const outcomes = evaluateCanDos(lesson, steps, results);
    expect(outcomes.map((item) => item.canDoId)).toEqual([
      'order_drink',
      'handle_followup',
    ]);
  });
});

describe('the three-goal Mandarin starter curriculum', () => {
  test('goals and lessons cover café, introductions, and getting around', () => {
    expect(MANDARIN_LESSONS.map((item) => item.id)).toEqual([
      'zh-cafe-01',
      'zh-intro-01',
      'zh-transit-01',
    ]);
    expect(MANDARIN_GOALS.map((goal) => goal.id)).toEqual([
      'first-trip-cafe',
      'introductions',
      'getting-around',
    ]);
    for (const goal of MANDARIN_GOALS) {
      const goalLesson = getMandarinLesson(goal.lessonId);
      expect(goalLesson).not.toBeNull();
      expect(goalLesson!.goalId).toBe(goal.id);
      expect(getMandarinGoal(goal.id).title).toBe(goal.title);
    }
    expect(getMandarinGoal('not-a-goal').id).toBe('first-trip-cafe');
  });

  test('every lesson phrase has a real bundled audio clip', () => {
    const referencedAudioKeys = new Set<string>();
    for (const lesson of MANDARIN_LESSONS) {
      for (const phrase of Object.values(lesson.phrases)) {
        expect(phrase.hanzi.trim().length).toBeGreaterThan(0);
        expect(phrase.pinyin.trim().length).toBeGreaterThan(0);
        expect(phrase.english.trim().length).toBeGreaterThan(0);
        expect(MANDARIN_AUDIO[phrase.audioKey]).toBeDefined();
        referencedAudioKeys.add(phrase.audioKey);
      }
      for (const step of lesson.steps) {
        if (step.kind === 'choice' || step.kind === 'build') {
          if (step.kind === 'build' && !step.audioKey) continue;
          expect(MANDARIN_AUDIO[step.audioKey]).toBeDefined();
        }
        if (step.kind === 'dialogue') {
          for (const line of step.lines) {
            expect(lesson.phrases[line.phraseKey]).toBeDefined();
          }
        }
      }
      for (const key of lesson.targetPhraseKeys) {
        expect(lesson.phrases[key]).toBeDefined();
      }
    }
    expect(Object.keys(MANDARIN_AUDIO).sort()).toEqual([...referencedAudioKeys].sort());
  });

  test('target cards are unique across lessons and every can-do has scored evidence', () => {
    const targetKeys = MANDARIN_LESSONS.flatMap((lesson) => lesson.targetPhraseKeys);
    expect(new Set(targetKeys).size).toBe(targetKeys.length);
    for (const lesson of MANDARIN_LESSONS) {
      const scorable = lesson.steps.filter(
        (step) => step.kind === 'choice' || step.kind === 'build' || step.kind === 'speak'
      );
      for (const canDo of lesson.canDos) {
        expect(scorable.some((step) => step.canDoIds.includes(canDo.id))).toBe(true);
      }
      for (const step of scorable) {
        const included = getLessonSteps(lesson, 10).some((item) => item.id === step.id);
        expect(included).toBe(true);
      }
      for (const step of lesson.steps.filter((item) => item.kind === 'build')) {
        if (step.kind !== 'build') throw new Error('narrowing');
        expect([...step.tokens.join('')].sort()).toEqual([...step.answer].sort());
        expect(step.tokens.join('')).not.toBe(step.answer);
      }
    }
  });

  test('each lesson has a quick, standard, and deep path without overstating skipped can-dos', () => {
    const expectedCanDoCounts = {
      'zh-cafe-01': [2, 3],
      'zh-intro-01': [3, 4],
      'zh-transit-01': [3, 4],
    } as const;
    for (const lesson of MANDARIN_LESSONS) {
      const quick = getLessonSteps(lesson, 5);
      const standard = getLessonSteps(lesson, 10);
      const deep = getLessonSteps(lesson, 15);
      expect(quick.length).toBeLessThan(standard.length);
      expect(deep.length).toBeGreaterThan(standard.length);
      expect(standard.some((step) => step.kind === 'choice')).toBe(true);
      expect(standard.some((step) => step.kind === 'build')).toBe(true);
      expect(standard.some((step) => step.kind === 'speak')).toBe(true);

      const results: Record<string, LessonStepResult> = {};
      for (const step of standard) {
        if (step.kind === 'choice' || step.kind === 'build' || step.kind === 'speak') {
          results[step.id] = { correct: true, usedSupport: false, evidence: 'ok' };
        }
      }
      const standardOutcomes = evaluateCanDos(lesson, standard, results);
      const [quickCount, standardCount] =
        expectedCanDoCounts[lesson.id as keyof typeof expectedCanDoCounts];
      expect(standardOutcomes).toHaveLength(standardCount);

      const quickResults: Record<string, LessonStepResult> = {};
      for (const step of quick) {
        if (step.kind === 'choice' || step.kind === 'build' || step.kind === 'speak') {
          quickResults[step.id] = { correct: true, usedSupport: false, evidence: 'ok' };
        }
      }
      expect(evaluateCanDos(lesson, quick, quickResults)).toHaveLength(quickCount);
    }
  });

  test('the chosen goal lesson comes first, then the rest of the starter path', () => {
    expect(getOrderedMandarinLessons('first-trip-cafe').map((item) => item.id)).toEqual([
      'zh-cafe-01',
      'zh-intro-01',
      'zh-transit-01',
    ]);
    expect(getOrderedMandarinLessons('introductions').map((item) => item.id)).toEqual([
      'zh-intro-01',
      'zh-cafe-01',
      'zh-transit-01',
    ]);
    expect(getOrderedMandarinLessons('getting-around').map((item) => item.id)).toEqual([
      'zh-transit-01',
      'zh-cafe-01',
      'zh-intro-01',
    ]);
  });

  test('every can-do has a changed-context return challenge on its own movable step', () => {
    const allCanDoIds = MANDARIN_LESSONS.flatMap((lesson) =>
      lesson.canDos.map((canDo) => canDo.id)
    );
    expect(MANDARIN_RETURN_CHALLENGES.map((challenge) => challenge.canDoId).sort()).toEqual(
      [...allCanDoIds].sort()
    );
    for (const challenge of MANDARIN_RETURN_CHALLENGES) {
      const lesson = MANDARIN_LESSONS.find((item) => item.id === challenge.lessonId);
      expect(lesson).toBeDefined();
      expect(lesson!.phrases[challenge.targetPhraseKey]).toBeDefined();
      expect(lesson!.canDos.some((canDo) => canDo.id === challenge.canDoId)).toBe(true);
      const workingStep = lesson!.steps.find(
        (step) =>
          (step.kind === 'build' || step.kind === 'speak') &&
          step.itemKey === challenge.targetPhraseKey &&
          step.canDoIds.includes(challenge.canDoId)
      );
      expect(workingStep).toBeDefined();
      if (workingStep?.kind === 'speak') {
        expect(challenge.scenario).not.toBe(workingStep.scenario);
      }
      expect(challenge.scenario.length).toBeGreaterThan(10);
      expect(challenge.prompt.length).toBeGreaterThan(4);
      expect(challenge.tip.length).toBeGreaterThan(4);
    }
  });

  test('every build step has a valid cloze variant and every speaking step has a speech focus', () => {
    const buildSteps = MANDARIN_LESSONS.flatMap((item) => item.steps).filter(
      (step) => step.kind === 'build'
    );
    expect(buildSteps.length).toBeGreaterThan(0);
    for (const step of buildSteps) {
      expect(step.cloze).toBeDefined();
      expect(`${step.cloze!.before}${step.cloze!.answer}${step.cloze!.after}`).toBe(step.answer);
      expect(step.cloze!.answer.length).toBeGreaterThan(0);
    }
    const speakSteps = MANDARIN_LESSONS.flatMap((item) => item.steps).filter(
      (step) => step.kind === 'speak'
    );
    for (const step of speakSteps) {
      expect(step.speechTip?.length ?? 0).toBeGreaterThan(20);
      expect(
        MANDARIN_LESSONS.some((item) => Boolean(item.phrases[step.targetPhraseKey]))
      ).toBe(true);
    }
  });
});
