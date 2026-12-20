export interface ScenarioEvidenceRef {
  lessonId: string;
  stepId: string;
  /** The phrase actually produced in the encounter, when it differs from the step's item. */
  itemKey?: string;
}

export interface ScenarioProvenance {
  source: 'curated' | 'ai';
  provider?: string;
  model?: string;
  generatedAt?: string;
  validation?: string;
}

export interface ScenarioPartnerLine {
  hanzi: string;
  pinyin: string;
  english: string;
  audioKey?: string;
}

interface ScenarioTurnBase {
  id: string;
  title: string;
  partner: ScenarioPartnerLine;
  prompt: string;
  hint?: string;
  feedback: string;
  /** "Show the model" or a retry still counts, but honestly as support. */
  modelAnswer: string;
  isSurprise?: boolean;
  evidence: ScenarioEvidenceRef;
}

export interface ScenarioTypedTurn extends ScenarioTurnBase {
  kind: 'typed';
  acceptedAnswers: string[];
}

export interface ScenarioChoiceTurn extends ScenarioTurnBase {
  kind: 'choice';
  options: string[];
  correctIndex: number;
}

export interface ScenarioVoiceTurn extends ScenarioTurnBase {
  kind: 'voice';
  targetPhraseKey: string;
  acceptedAnswers: string[];
}

export type ScenarioTurn =
  | ScenarioTypedTurn
  | ScenarioChoiceTurn
  | ScenarioVoiceTurn;

export interface ScenarioMission {
  id: string;
  goalId: string;
  lessonId: string;
  title: string;
  subtitle: string;
  setting: string;
  partnerName: string;
  partnerRole: string;
  minutes: number;
  takeaway: string;
  turns: ScenarioTurn[];
  provenance?: ScenarioProvenance;
}

export const MANDARIN_SCENARIOS: ScenarioMission[] = [
  {
    id: 'cafe-no-tea',
    goalId: 'first-trip-cafe',
    lessonId: 'zh-cafe-01',
    title: 'No tea today',
    subtitle: 'Order at a station café and adapt when your first choice runs out.',
    setting: 'A busy station café. You have three minutes before your train.',
    partnerName: 'Lin',
    partnerRole: 'barista',
    minutes: 4,
    takeaway:
      'You can order a drink, switch to a different one when needed, ask the price, and catch a for-here-or-to-go question.',
    turns: [
      {
        id: 'cafe-order',
        kind: 'typed',
        title: 'First choice',
        partner: {
          hanzi: '您好，您要点什么？',
          pinyin: 'Nín hǎo, nín yào diǎn shénme?',
          english: 'Hello! What would you like to order?',
          audioKey: 'dialogue_what_would_you_like',
        },
        prompt: 'Order a cup of tea.',
        hint: 'Use 我要一杯… to begin.',
        acceptedAnswers: ['我要一杯茶。'],
        modelAnswer: '我要一杯茶。',
        feedback: 'Clear order — 我要一杯茶。 works at any counter.',
        evidence: { lessonId: 'zh-cafe-01', stepId: 'build_tea', itemKey: 'order_tea' },
      },
      {
        id: 'cafe-substitution',
        kind: 'typed',
        title: 'The twist',
        isSurprise: true,
        partner: {
          hanzi: '不好意思，茶没有了。您要咖啡吗？',
          pinyin: 'Bù hǎoyìsi, chá méiyǒu le. Nín yào kāfēi ma?',
          english: 'Sorry — we’re out of tea. Would you like a coffee?',
        },
        prompt: 'Change of plan: order a coffee instead.',
        hint: 'Swap 茶 for 咖啡 and keep the same 我要一杯… pattern.',
        acceptedAnswers: ['我要一杯咖啡。'],
        modelAnswer: '我要一杯咖啡。',
        feedback: 'Nice recovery. Swapping 茶 for 咖啡 keeps the pattern working.',
        evidence: { lessonId: 'zh-cafe-01', stepId: 'build_tea', itemKey: 'order_coffee' },
      },
      {
        id: 'cafe-price',
        kind: 'typed',
        title: 'The price',
        partner: {
          hanzi: '好的，一杯咖啡。',
          pinyin: 'Hǎo de, yì bēi kāfēi.',
          english: 'Of course — one coffee.',
        },
        prompt: 'Ask how much it is.',
        hint: 'Use 多少 (duōshao) to ask “how much.”',
        acceptedAnswers: ['多少钱？'],
        modelAnswer: '多少钱？',
        feedback: 'Perfect — 多少钱？ asks the price directly.',
        evidence: { lessonId: 'zh-cafe-01', stepId: 'build_price', itemKey: 'how_much' },
      },
      {
        id: 'cafe-followup',
        kind: 'choice',
        title: 'Catch the follow-up',
        partner: {
          hanzi: '您在这儿喝还是带走？',
          pinyin: 'Nín zài zhèr hē háishì dài zǒu?',
          english: 'For here or to go?',
          audioKey: 'dialogue_here_or_to_go',
        },
        prompt: 'What is the barista asking?',
        options: [
          'What would you like to drink?',
          'For here or to go?',
          'How much does it cost?',
        ],
        correctIndex: 1,
        modelAnswer: 'For here or to go?',
        feedback: 'You caught the choice. If you are taking it away, say 带走，谢谢。',
        evidence: { lessonId: 'zh-cafe-01', stepId: 'choose_here_or_to_go' },
      },
      {
        id: 'cafe-say-to-go',
        kind: 'voice',
        targetPhraseKey: 'to_go',
        title: 'Say it out loud',
        partner: {
          hanzi: '您在这儿喝还是带走？',
          pinyin: 'Nín zài zhèr hē háishì dài zǒu?',
          english: 'For here or to go?',
          audioKey: 'dialogue_here_or_to_go',
        },
        prompt: 'Answer out loud: you want it to go.',
        hint: 'Start with 带走 (dài zǒu).',
        acceptedAnswers: ['带走，谢谢。'],
        modelAnswer: '带走，谢谢。',
        feedback: 'You answered the follow-up aloud. 带走，谢谢。 is clear and polite.',
        evidence: { lessonId: 'zh-cafe-01', stepId: 'speak_to_go', itemKey: 'to_go' },
      },
    ],
  },
  {
    id: 'intro-new-neighbour',
    goalId: 'introductions',
    lessonId: 'zh-intro-01',
    title: 'The new neighbour',
    subtitle: 'Open a conversation, be friendly, then follow a question back to you.',
    setting: 'Your building’s lift stops on a new floor. A neighbour smiles as you step in.',
    partnerName: 'Xiaoyu',
    partnerRole: 'new neighbour',
    minutes: 4,
    takeaway:
      'You can open a conversation by asking a name, make the other person feel welcome, and recognise where-from questions.',
    turns: [
      {
        id: 'intro-greet',
        kind: 'typed',
        title: 'Start the conversation',
        partner: {
          hanzi: '你好！',
          pinyin: 'Nǐ hǎo!',
          english: 'Hello!',
          audioKey: 'hello',
        },
        prompt: 'Introduce yourself by asking her name.',
        hint: 'Use 你叫什么名字？',
        acceptedAnswers: ['你叫什么名字？'],
        modelAnswer: '你叫什么名字？',
        feedback: 'Good start — you opened the conversation.',
        evidence: { lessonId: 'zh-intro-01', stepId: 'build_name', itemKey: 'whats_your_name' },
      },
      {
        id: 'intro-friendly',
        kind: 'typed',
        title: 'Make her welcome',
        partner: {
          hanzi: '我叫小雨。很高兴认识你。',
          pinyin: 'Wǒ jiào Xiǎoyǔ. Hěn gāoxìng rènshi nǐ.',
          english: 'I’m Xiaoyu. Nice to meet you.',
        },
        prompt: 'Tell her it’s nice to meet her.',
        hint: 'Start with 很高兴 (hěn gāoxìng).',
        acceptedAnswers: ['很高兴认识你。'],
        modelAnswer: '很高兴认识你。',
        feedback: 'Warm and natural. 很高兴认识你。 is a friendly reply.',
        evidence: { lessonId: 'zh-intro-01', stepId: 'build_nice', itemKey: 'nice_to_meet' },
      },
      {
        id: 'intro-surprise',
        kind: 'choice',
        title: 'A question comes back',
        isSurprise: true,
        partner: {
          hanzi: '我叫小雨。你是哪国人？',
          pinyin: 'Wǒ jiào Xiǎoyǔ. Nǐ shì nǎ guó rén?',
          english: 'I’m Xiaoyu. Where are you from?',
          audioKey: 'dialogue_intro_where_from',
        },
        prompt: 'What is Xiaoyu asking now?',
        options: ['Your name', 'Where you’re from', 'What you want to drink'],
        correctIndex: 1,
        modelAnswer: 'Where you’re from',
        feedback: 'You caught the return question. Answer 我是英国人。 if that fits you.',
        evidence: { lessonId: 'zh-intro-01', stepId: 'choose_where_from' },
      },
      {
        id: 'intro-roommate',
        kind: 'typed',
        title: 'Meet the roommate',
        partner: {
          hanzi: '那边是我的室友。',
          pinyin: 'Nàbiān shì wǒ de shìyǒu.',
          english: 'My roommate is over there.',
        },
        prompt: 'Ask where the roommate is from.',
        hint: 'Use 你是哪国人？',
        acceptedAnswers: ['你是哪国人？'],
        modelAnswer: '你是哪国人？',
        feedback: 'You used the question yourself. That is a new conversation open.',
        evidence: { lessonId: 'zh-intro-01', stepId: 'build_where_from', itemKey: 'where_from' },
      },
      {
        id: 'intro-say-practice',
        kind: 'voice',
        targetPhraseKey: 'practice_chinese',
        title: 'Say why you are here',
        partner: {
          hanzi: '你为什么要学中文？',
          pinyin: 'Nǐ wèishénme yào xué Zhōngwén?',
          english: 'Why are you learning Chinese?',
        },
        prompt: 'Say: “I want to practise Mandarin.”',
        hint: 'Start with 我想 (wǒ xiǎng).',
        acceptedAnswers: ['我想练习中文。'],
        modelAnswer: '我想练习中文。',
        feedback: 'You answered the surprise question aloud. That keeps the conversation going.',
        evidence: { lessonId: 'zh-intro-01', stepId: 'speak_practice', itemKey: 'practice_chinese' },
      },
    ],
  },
  {
    id: 'transit-roadworks',
    goalId: 'getting-around',
    lessonId: 'zh-transit-01',
    title: 'The road is closed',
    subtitle: 'Find the subway, follow directions, then adapt when the route changes.',
    setting: 'Outside a small shop. You are late and the subway entrance is nowhere in sight.',
    partnerName: 'Chen',
    partnerRole: 'shopkeeper',
    minutes: 4,
    takeaway:
      'You can ask for the subway and follow a route — then hear a changed route and adjust.',
    turns: [
      {
        id: 'transit-ask',
        kind: 'typed',
        title: 'Ask for the subway',
        partner: {
          hanzi: '你好，需要帮忙吗？',
          pinyin: 'Nǐ hǎo, xūyào bāngmáng ma?',
          english: 'Hello — do you need help?',
        },
        prompt: 'Politely ask where the subway station is.',
        hint: 'Start politely with 打扰一下 (dǎrǎo yíxià).',
        acceptedAnswers: ['打扰一下，地铁站在哪里？'],
        modelAnswer: '打扰一下，地铁站在哪里？',
        feedback: 'Polite and clear — you asked exactly what you needed.',
        evidence: {
          lessonId: 'zh-transit-01',
          stepId: 'build_where_subway',
          itemKey: 'excuse_where_subway',
        },
      },
      {
        id: 'transit-directions',
        kind: 'choice',
        title: 'Follow the route',
        partner: {
          hanzi: '一直往前走，到路口左转。',
          pinyin: 'Yìzhí wǎng qián zǒu, dào lùkǒu zuǒ zhuǎn.',
          english: 'Go straight ahead, then turn left at the intersection.',
          audioKey: 'dialogue_transit_straight_left',
        },
        prompt: 'Which way did Chen tell you to go?',
        options: [
          'Go straight, then turn left.',
          'Go straight, then turn right.',
          'Turn left, then go back.',
        ],
        correctIndex: 0,
        modelAnswer: 'Go straight, then turn left.',
        feedback: 'You caught both moves: go straight, then left at the intersection.',
        evidence: { lessonId: 'zh-transit-01', stepId: 'choose_turn' },
      },
      {
        id: 'transit-surprise',
        kind: 'choice',
        title: 'The roadworks',
        isSurprise: true,
        partner: {
          hanzi: '前面在修路。到路口右转。',
          pinyin: 'Qiánmiàn zài xiūlù. Dào lùkǒu yòu zhuǎn.',
          english: 'The road ahead is being repaired. Turn right at the intersection.',
        },
        prompt: 'Chen just changed the route. What should you do now?',
        options: [
          'Go straight, then turn left.',
          'Go straight, then turn right.',
          'Turn around and go back.',
        ],
        correctIndex: 1,
        modelAnswer: 'Go straight, then turn right.',
        feedback: 'You adapted. 右 (yòu) is right; the route is now straight, then right.',
        evidence: { lessonId: 'zh-transit-01', stepId: 'choose_turn' },
      },
      {
        id: 'transit-say-thanks',
        kind: 'voice',
        targetPhraseKey: 'got_it_thanks',
        title: 'Thank Chen',
        partner: {
          hanzi: '你明白了吗？',
          pinyin: 'Nǐ míngbai le ma?',
          english: 'Did you understand?',
        },
        prompt: 'Show you understood and thank Chen.',
        hint: 'Start with 明白了 (míngbai le).',
        acceptedAnswers: ['明白了，谢谢！'],
        modelAnswer: '明白了，谢谢！',
        feedback: 'You closed the exchange naturally and politely.',
        evidence: { lessonId: 'zh-transit-01', stepId: 'speak_got_it', itemKey: 'got_it_thanks' },
      },
    ],
  },
];

export function getMandarinScenario(id: string): ScenarioMission | null {
  return MANDARIN_SCENARIOS.find((scenario) => scenario.id === id) ?? null;
}

export function getMandarinScenarioForGoal(goalId: string): ScenarioMission | null {
  return MANDARIN_SCENARIOS.find((scenario) => scenario.goalId === goalId) ?? null;
}
