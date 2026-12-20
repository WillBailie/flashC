import {
  diagnoseBuildAnswer,
  diagnoseTypedAnswer,
  normalizeTypedAnswer,
} from '../productionFeedback';

describe('diagnoseBuildAnswer', () => {
  test('returns null for the correct answer', () => {
    expect(diagnoseBuildAnswer('我要一杯茶。', '我要一杯茶。')).toBeNull();
  });

  test('identifies missing punctuation separately from missing words', () => {
    expect(diagnoseBuildAnswer('多少钱', '多少钱？')).toBe('punctuation');
    expect(diagnoseBuildAnswer('我要茶。', '我要一杯茶。')).toBe('missing_piece');
  });

  test('identifies extra and swapped pieces', () => {
    expect(diagnoseBuildAnswer('我要一杯茶啊。', '我要一杯茶。')).toBe('extra_piece');
    expect(diagnoseBuildAnswer('茶我要一杯。', '我要一杯茶。')).toBe('word_order');
  });

  test('falls back to a word-choice hint when pieces are replaced', () => {
    expect(diagnoseBuildAnswer('我要一杯咖啡。', '我要一杯茶。')).toBe('word_choice');
  });
});

describe('typed production feedback', () => {
  test('accepts keyboard spacing and full-width or ASCII punctuation', () => {
    expect(normalizeTypedAnswer(' 我要一杯茶. ')).toBe('我要一杯茶。');
    expect(diagnoseTypedAnswer(' 我要一杯茶. ', '我要一杯茶。')).toBeNull();
    expect(diagnoseTypedAnswer('多少钱?', '多少钱？')).toBeNull();
  });

  test('keeps punctuation as a separate, retryable production error', () => {
    expect(diagnoseTypedAnswer('我要一杯茶', '我要一杯茶。')).toBe('punctuation');
    expect(diagnoseTypedAnswer('我要茶。', '我要一杯茶。')).toBe('missing_piece');
    expect(diagnoseTypedAnswer('我要一杯咖啡。', '我要一杯茶。')).toBe('word_choice');
  });

  test('a cloze blank is judged against its missing piece only', () => {
    expect(diagnoseTypedAnswer('茶', '茶')).toBeNull();
    expect(diagnoseTypedAnswer('荼', '茶')).toBe('word_choice');
  });
});
