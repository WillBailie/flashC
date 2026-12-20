import { evaluateCanDos, getLessonSteps, LessonStepResult } from '../lessonTypes';
import {
  MANDARIN_AUDIO,
  MANDARIN_CAFE_LESSON,
  MANDARIN_PACK,
  getMandarinLesson,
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
