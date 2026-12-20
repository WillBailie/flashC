import { LessonDefinition, LessonPhrase } from '../lessonTypes';

const PHRASES: Record<string, LessonPhrase> = {
  hello: {
    key: 'hello',
    hanzi: '你好。',
    pinyin: 'Nǐ hǎo.',
    english: 'Hello.',
    audioKey: 'hello',
    note: '你好 works at any time of day. Add 您 (nín) instead of 你 to sound more polite.',
  },
  order_coffee: {
    key: 'order_coffee',
    hanzi: '我要一杯咖啡。',
    pinyin: 'Wǒ yào yì bēi kāfēi.',
    english: "I'd like a cup of coffee.",
    audioKey: 'order_coffee',
    note: '我要 = I want / I’d like. 一杯 = one cup; 杯 is the measure word for cups and glasses.',
  },
  order_tea: {
    key: 'order_tea',
    hanzi: '我要一杯茶。',
    pinyin: 'Wǒ yào yì bēi chá.',
    english: "I'd like a cup of tea.",
    audioKey: 'order_tea',
    note: 'Swap 咖啡 (coffee) for 茶 (tea) and the same pattern still works.',
  },
  how_much: {
    key: 'how_much',
    hanzi: '多少钱？',
    pinyin: 'Duōshao qián?',
    english: 'How much is it?',
    audioKey: 'how_much',
    note: '多少钱 literally asks “how much money?”',
  },
  for_here: {
    key: 'for_here',
    hanzi: '在这儿喝。',
    pinyin: 'Zài zhèr hē.',
    english: 'For here.',
    audioKey: 'for_here',
    note: '在这儿 = here / in this place. 喝 = drink.',
  },
  to_go: {
    key: 'to_go',
    hanzi: '带走，谢谢。',
    pinyin: 'Dài zǒu, xièxie.',
    english: 'To go, thank you.',
    audioKey: 'to_go',
    note: '带走 literally means “take away.”',
  },
  dialogue_what_would_you_like: {
    key: 'dialogue_what_would_you_like',
    hanzi: '您好，您要点什么？',
    pinyin: 'Nín hǎo, nín yào diǎn shénme?',
    english: 'Hello! What would you like to order?',
    audioKey: 'dialogue_what_would_you_like',
  },
  dialogue_order_coffee: {
    key: 'dialogue_order_coffee',
    hanzi: '您好。我要一杯咖啡。',
    pinyin: 'Nín hǎo. Wǒ yào yì bēi kāfēi.',
    english: "Hello. I'd like a cup of coffee.",
    audioKey: 'dialogue_order_coffee',
  },
  dialogue_here_or_to_go: {
    key: 'dialogue_here_or_to_go',
    hanzi: '您在这儿喝还是带走？',
    pinyin: 'Nín zài zhèr hē háishì dài zǒu?',
    english: 'For here or to go?',
    audioKey: 'dialogue_here_or_to_go',
  },
  dialogue_to_go_price: {
    key: 'dialogue_to_go_price',
    hanzi: '带走，谢谢。多少钱？',
    pinyin: 'Dài zǒu, xièxie. Duōshao qián?',
    english: 'To go, thank you. How much is it?',
    audioKey: 'dialogue_to_go_price',
  },
};

const DIALOGUE_LINES = [
  { role: 'them' as const, phraseKey: 'dialogue_what_would_you_like' },
  { role: 'you' as const, phraseKey: 'dialogue_order_coffee' },
  { role: 'them' as const, phraseKey: 'dialogue_here_or_to_go' },
  { role: 'you' as const, phraseKey: 'dialogue_to_go_price' },
];

export const MANDARIN_CAFE_LESSON: LessonDefinition = {
  id: 'zh-cafe-01',
  title: 'Coffee or tea, please',
  subtitle: 'Order a drink and handle the café follow-up.',
  mission:
    'At a café counter, order a coffee or tea, ask the price, and answer: “For here or to go?”',
  level: 'A0 · First words',
  phrases: PHRASES,
  targetPhraseKeys: ['hello', 'order_coffee', 'order_tea', 'how_much', 'for_here', 'to_go'],
  canDos: [
    {
      id: 'order_drink',
      title: 'Order a drink',
      statement: 'I can use 我要一杯… to order a drink.',
    },
    {
      id: 'ask_price',
      title: 'Ask the price',
      statement: 'I can ask 多少钱？ when I need the price.',
    },
    {
      id: 'handle_followup',
      title: 'Handle “for here or to go?”',
      statement: 'I can understand the question and answer 带走，谢谢。',
    },
  ],
  steps: [
    {
      id: 'mission',
      kind: 'mission',
      title: 'Your first café mission',
      body: 'You are at a small café. Order a drink, ask the price, and answer one follow-up question.',
      bullets: [
        'Listen to a short café exchange.',
        'Build one order from word tiles.',
        'Say “To go, thank you” in Mandarin.',
      ],
    },
    {
      id: 'meet_dialogue',
      kind: 'dialogue',
      title: 'A café exchange',
      scene: 'You walk up to the counter. The café worker greets you.',
      instruction: 'Listen once for the gist. Replay any line. Reveal the text if you need it.',
      lines: DIALOGUE_LINES,
    },
    {
      id: 'notice_order_pattern',
      kind: 'notice',
      title: 'One pattern, two drinks',
      intro:
        'To order, say 我要一杯… (wǒ yào yì bēi…) — “I’d like one cup of…”',
      phraseKeys: [
        'hello',
        'order_coffee',
        'order_tea',
        'how_much',
        'for_here',
        'to_go',
      ],
      pattern: {
        formula: '我要一杯 + 咖啡 / 茶',
        meaning: 'I’d like one cup of coffee / tea.',
        examples: ['我要一杯咖啡。', '我要一杯茶。'],
      },
      note: '一 yī is pronounced yì before a first-tone syllable such as 杯 bēi. That tone change is normal Mandarin, not a different word.',
    },
    {
      id: 'build_tea',
      kind: 'build',
      title: 'Build the order',
      prompt: 'Make this sentence: “I’d like a cup of tea.”',
      tokens: ['茶', '我', '。', '杯', '要', '一'],
      answer: '我要一杯茶。',
      explanation:
        '我要一杯茶。 — Wǒ yào yì bēi chá. 我 (I) + 要 (want) + 一杯 (one cup) + 茶 (tea).',
      audioKey: 'order_tea',
      capability: 'recall',
      canDoIds: ['order_drink'],
      itemKey: 'order_tea',
    },
    {
      id: 'build_price',
      kind: 'build',
      title: 'Ask the price',
      prompt: 'Make this sentence: “How much is it?”',
      tokens: ['钱', '？', '多少'],
      answer: '多少钱？',
      explanation:
        '多少钱？ — Duōshao qián? 多少 (how much / how many) + 钱 (money).',
      audioKey: 'how_much',
      availability: 'standard-plus',
      capability: 'recall',
      canDoIds: ['ask_price'],
      itemKey: 'how_much',
    },
    {
      id: 'choose_here_or_to_go',
      kind: 'choice',
      title: 'Catch the follow-up',
      prompt: 'Listen. What is the café worker asking?',
      audioKey: 'dialogue_here_or_to_go',
      options: [
        'What would you like to drink?',
        'For here or to go?',
        'How much does it cost?',
      ],
      correctIndex: 1,
      explanation:
        '在这儿喝 = drink here (for here). 带走 = take away (to go). 还是 = “or” in a question.',
      transcriptKey: 'dialogue_here_or_to_go',
      capability: 'listening',
      canDoIds: ['handle_followup'],
    },
    {
      id: 'speak_to_go',
      kind: 'speak',
      title: 'Say it: to go',
      scenario:
        'You have ordered a coffee. The café worker asks: 您在这儿喝还是带走？',
      prompt: 'You want it to go. Say your answer in Mandarin.',
      targetPhraseKey: 'to_go',
      tip: 'Start with 带走 (dài zǒu) — “take away.”',
      capability: 'speaking',
      canDoIds: ['handle_followup'],
      itemKey: 'to_go',
    },
    {
      id: 'shadow_dialogue',
      kind: 'dialogue',
      title: 'Shadow the exchange',
      scene:
        'Play each line once, then say it back right away. Copy the rhythm and the tones.',
      instruction: 'You do not need to be perfect. The goal is to keep up.',
      lines: DIALOGUE_LINES,
      shadow: true,
      availability: 'long-bonus',
    },
  ],
};

export const MANDARIN_LESSONS: LessonDefinition[] = [MANDARIN_CAFE_LESSON];

export const MANDARIN_PACK = {
  id: 'mandarin-first-trip',
  language: 'zh-CN',
  displayName: 'Mandarin Chinese',
  deckName: 'Mandarin Starter',
  deckDescription: 'First-trip Mandarin phrases from Linguivity.',
  lessons: MANDARIN_LESSONS,
} as const;

export function getMandarinLesson(lessonId: string): LessonDefinition | null {
  return MANDARIN_LESSONS.find((lesson) => lesson.id === lessonId) ?? null;
}
