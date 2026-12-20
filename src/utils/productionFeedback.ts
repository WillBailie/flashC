export type BuildErrorTag =
  | 'missing_piece'
  | 'extra_piece'
  | 'word_order'
  | 'punctuation'
  | 'word_choice';

const PUNCTUATION = /[\s，。？！、,.?!;；:：]/g;

function characterCounts(value: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const char of value) counts.set(char, (counts.get(char) ?? 0) + 1);
  return counts;
}

/**
 * Turn a wrong tile build into one high-leverage correction. The caller still
 * allows a retry and keeps "used support" honest when the retry succeeds.
 */
export function diagnoseBuildAnswer(
  built: string,
  answer: string
): BuildErrorTag | null {
  if (built === answer) return null;
  const builtWords = built.replace(PUNCTUATION, '');
  const answerWords = answer.replace(PUNCTUATION, '');
  if (builtWords === answerWords) return 'punctuation';

  const builtCounts = characterCounts(builtWords);
  const answerCounts = characterCounts(answerWords);
  let missing = 0;
  let extra = 0;
  for (const [char, count] of answerCounts) {
    missing += Math.max(0, count - (builtCounts.get(char) ?? 0));
  }
  for (const [char, count] of builtCounts) {
    extra += Math.max(0, count - (answerCounts.get(char) ?? 0));
  }
  if (missing > 0 && extra === 0) return 'missing_piece';
  if (missing === 0 && extra > 0) return 'extra_piece';
  if (missing === 0 && extra === 0) return 'word_order';
  return 'word_choice';
}

const ASCII_PUNCTUATION: Record<string, string> = {
  ',': '，',
  '?': '？',
  '!': '！',
  '.': '。',
  ':': '：',
  ';': '；',
};

/** Typed answers ignore spacing and accept ASCII or full-width punctuation. */
export function normalizeTypedAnswer(value: string): string {
  return value
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, '')
    .replace(/[,?!.:;]/g, (mark) => ASCII_PUNCTUATION[mark] ?? mark);
}

/**
 * Typed/cloze input is judged by meaning-bearing characters and punctuation,
 * not by keyboard spacing. The returned tag drives the same targeted hint UI.
 */
export function diagnoseTypedAnswer(
  typed: string,
  answer: string
): BuildErrorTag | null {
  const normalized = normalizeTypedAnswer(typed);
  const expected = normalizeTypedAnswer(answer);
  if (normalized === expected) return null;
  return diagnoseBuildAnswer(normalized, expected);
}
