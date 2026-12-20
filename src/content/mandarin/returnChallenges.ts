export interface MandarinReturnChallenge {
  canDoId: string;
  lessonId: string;
  targetPhraseKey: string;
  scenario: string;
  prompt: string;
  tip: string;
}

/**
 * Delayed return proofs use a new situation than the original lesson.
 * The tile-build or model phrase stays the same so the mastery claim is
 * about using it again, not about learning a new expression under pressure.
 */
export const MANDARIN_RETURN_CHALLENGES: MandarinReturnChallenge[] = [
  {
    canDoId: 'order_drink',
    lessonId: 'zh-cafe-01',
    targetPhraseKey: 'order_tea',
    scenario: 'You are at a station kiosk before a train. You would like a cup of tea.',
    prompt: 'Order a cup of tea.',
    tip: 'Use 我要一杯… to begin.',
  },
  {
    canDoId: 'ask_price',
    lessonId: 'zh-cafe-01',
    targetPhraseKey: 'how_much',
    scenario: 'You are at a market stall and want to know what a scarf costs.',
    prompt: 'Ask how much it is.',
    tip: 'Use 多少 (duōshao) to ask “how much.”',
  },
  {
    canDoId: 'handle_followup',
    lessonId: 'zh-cafe-01',
    targetPhraseKey: 'to_go',
    scenario: 'At another café, the worker asks: 您在这儿喝还是带走？ You want your drink to go.',
    prompt: 'Answer: you want it to go.',
    tip: 'Start with 带走 (dài zǒu).',
  },
  {
    canDoId: 'exchange_names',
    lessonId: 'zh-intro-01',
    targetPhraseKey: 'whats_your_name',
    scenario: 'A new neighbour says hello in the hallway.',
    prompt: 'Ask their name.',
    tip: 'Use 你叫什么名字？',
  },
  {
    canDoId: 'ask_background',
    lessonId: 'zh-intro-01',
    targetPhraseKey: 'where_from',
    scenario: 'A new classmate has just told you their name.',
    prompt: 'Ask where they are from.',
    tip: 'Use 哪国人 (nǎ guó rén) in your question.',
  },
  {
    canDoId: 'be_friendly',
    lessonId: 'zh-intro-01',
    targetPhraseKey: 'nice_to_meet',
    scenario: 'You have just met a friend of a friend.',
    prompt: 'Tell them it is nice to meet them.',
    tip: 'Start with 很高兴 (hěn gāoxìng).',
  },
  {
    canDoId: 'make_friends',
    lessonId: 'zh-intro-01',
    targetPhraseKey: 'practice_chinese',
    scenario: 'At a weekend language exchange, someone asks why you are learning Mandarin.',
    prompt: 'Say: “I want to practise Mandarin.”',
    tip: 'Start with 我想 (wǒ xiǎng).',
  },
  {
    canDoId: 'ask_route',
    lessonId: 'zh-transit-01',
    targetPhraseKey: 'excuse_where_subway',
    scenario: 'You are outside a museum and need the subway.',
    prompt: 'Stop someone and ask where the subway station is.',
    tip: 'Start politely with 打扰一下 (dǎrǎo yíxià).',
  },
  {
    canDoId: 'follow_directions',
    lessonId: 'zh-transit-01',
    targetPhraseKey: 'go_straight',
    scenario: 'A visitor asks how to reach the subway. You point straight ahead.',
    prompt: 'Tell them to go straight ahead.',
    tip: 'Use 一直往前走 (yìzhí wǎng qián zǒu).',
  },
  {
    canDoId: 'check_distance',
    lessonId: 'zh-transit-01',
    targetPhraseKey: 'how_far',
    scenario: 'You are walking to a museum and want to know how long it takes.',
    prompt: 'Ask whether it is far.',
    tip: 'Add 吗 (ma) to make a question.',
  },
  {
    canDoId: 'confirm_and_thank',
    lessonId: 'zh-transit-01',
    targetPhraseKey: 'got_it_thanks',
    scenario: 'A stranger has just explained how to reach the station, and you understood.',
    prompt: 'Show you understood and thank them.',
    tip: 'Start with 明白了 (míngbai le).',
  },
];

export function getMandarinReturnChallenge(
  canDoId: string
): MandarinReturnChallenge | null {
  return (
    MANDARIN_RETURN_CHALLENGES.find((challenge) => challenge.canDoId === canDoId) ??
    null
  );
}
