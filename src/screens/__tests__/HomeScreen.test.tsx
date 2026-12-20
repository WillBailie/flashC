import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { renderWithTheme } from '../../testHelpers/render';
import HomeScreen from '../../screens/HomeScreen';
import { getMandarinTodayPlan, MandarinTodayPlan } from '../../services/mandarinPlan';
import { getGlobalStats, getStreak } from '../../storage/database';

jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(async () => undefined),
  useAudioPlayer: jest.fn(() => ({ play: jest.fn(), pause: jest.fn() })),
  useAudioPlayerStatus: jest.fn(() => ({
    playing: false,
    currentTime: 0,
    duration: 2,
    didJustFinish: false,
    isLoaded: true,
  })),
}));

jest.mock('../../services/mandarinPlan', () => ({
  getMandarinTodayPlan: jest.fn(),
}));

jest.mock('../../storage/database', () => ({
  getGlobalStats: jest.fn(),
  getStreak: jest.fn(),
  getAllDecks: jest.fn().mockResolvedValue([]),
  importCards: jest.fn().mockResolvedValue(0),
  createDeck: jest.fn().mockResolvedValue(1),
  getTemplateFields: jest.fn().mockResolvedValue([]),
  getAllTemplates: jest.fn().mockResolvedValue([]),
}));

jest.mock('../../utils/dailyWords', () => ({
  generateDailyWords: jest.fn().mockResolvedValue([]),
  DAILY_WORD_POOL_SIZE: 10,
  DAILY_WORDS_PER_SET: 5,
}));

jest.mock('../../utils/settings', () => ({
  getThemeMode: jest.fn().mockResolvedValue('light'),
  setThemeMode: jest.fn().mockResolvedValue(undefined),
  getAppLanguage: jest.fn().mockResolvedValue('en'),
  setAppLanguage: jest.fn().mockResolvedValue(undefined),
  getReverseMode: jest.fn().mockResolvedValue(false),
  getDailyLanguage: jest.fn().mockResolvedValue(''),
  getDailyWordsData: jest.fn().mockResolvedValue({ date: '', words: [] }),
  setDailyWordsData: jest.fn().mockResolvedValue(undefined),
  clearDailyWords: jest.fn().mockResolvedValue(undefined),
  getApiKey: jest.fn().mockResolvedValue(''),
  getDailyTemplateId: jest.fn().mockResolvedValue(null),
  setDailyTemplateId: jest.fn().mockResolvedValue(undefined),
  getDailyNewCardLimit: jest.fn().mockResolvedValue(10),
}));

jest.mock('../../i18n/TranslationContext', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string>) => {
      if (!params) return key;
      return `${key}:${Object.values(params).join(',')}`;
    },
    language: 'en',
    setLanguage: jest.fn(),
    availableLanguages: [],
  }),
}));

jest.mock('../../utils/animation', () => ({
  useReduceMotion: () => true,
  SPRING_CONFIG: {},
}));

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    useNavigation: () => ({ navigate: jest.fn(), addListener: jest.fn().mockReturnValue(jest.fn()) }),
    useFocusEffect: (fn: () => unknown) => { require('react').useEffect(fn, []); },
  };
});

const planMock = getMandarinTodayPlan as jest.MockedFunction<typeof getMandarinTodayPlan>;
const statsMock = getGlobalStats as jest.MockedFunction<typeof getGlobalStats>;
const streakMock = getStreak as jest.MockedFunction<typeof getStreak>;

const baseStats = {
  totalCards: 42,
  totalDecks: 3,
  totalTemplates: 2,
  newCards: 5,
  dueCards: 7,
  reviewsToday: 12,
  attemptsToday: 15,
  newCardsIntroducedToday: 4,
  avgEaseFactor: 2.5,
  masteredCards: 10,
  longIntervalReviewCount: 8,
  longIntervalSuccessRate: 0.875,
  plannedNewToday: 5,
  newAdmissionReason: 'available',
  duePressure: 0.23,
  recentReviewCount: 20,
  recentSuccessRate: 0.9,
  leechedCards: 1,
};

const lessonPlan: MandarinTodayPlan = {
  kind: 'lesson',
  lessonId: 'zh-cafe-01',
  title: 'Coffee or tea, please',
  subtitle: 'Order a drink and handle the café follow-up.',
  minutes: 10,
  completedLessons: 0,
  totalLessons: 3,
  goalId: 'first-trip-cafe',
  goalTitle: 'Order at a café',
  fallbackMinutes: 5,
  stretch: {
    goalId: 'first-trip-cafe',
    goalTitle: 'Order at a café',
    lessonId: 'zh-cafe-01',
    phraseKey: 'dialogue_here_or_to_go',
    hanzi: '您在这儿喝还是带走？',
    pinyin: 'Nín zài zhèr hē háishì dài zǒu?',
    english: 'For here or to go?',
    audioKey: 'dialogue_here_or_to_go',
  },
  reason: 'Your chosen goal is Order at a café. Coffee or tea, please is the next mission.',
  alternatives: [],
};

const reviewPlan: MandarinTodayPlan = {
  kind: 'review',
  deckId: 7,
  deckName: 'Mandarin Starter',
  dueCount: 7,
  minutes: 4,
  stretch: null,
  reason: '7 phrases are due today. Review comes from forgetting risk.',
  alternatives: [],
};

const navigation = { navigate: jest.fn() };

function renderHome() {
  return renderWithTheme(
    React.createElement(HomeScreen, { navigation } as never)
  );
}

describe('HomeScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    planMock.mockResolvedValue(lessonPlan);
    statsMock.mockResolvedValue(baseStats);
    streakMock.mockResolvedValue({ streak: 5, activeToday: true });
    navigation.navigate.mockClear();
  });

  it('renders the new three-layer lesson home from real planner and stats data', async () => {
    const screen = await renderHome();

    expect(await screen.findByText('Coffee or tea, please')).toBeTruthy();
    expect(screen.getByText('today.eyebrowLesson:10')).toBeTruthy();
    expect(screen.getByText('today.lessonProgress:0,3')).toBeTruthy();
    expect(screen.getByText('today.startLesson')).toBeTruthy();
    expect(screen.getByLabelText('home.adjustPlan')).toBeTruthy();
    expect(screen.getByText('5 home.days')).toBeTruthy();

    // The old hero, ring, mode cards, stat pills and activity card are gone.
    expect(screen.queryByText('home.greeting')).toBeNull();
    expect(screen.queryByText('Welcome back')).toBeNull();
    expect(screen.queryByText('home.practiceMode')).toBeNull();
    expect(screen.queryByText('home.available')).toBeNull();

    // Optional extras use real stretch and scenario data.
    expect(screen.getByText('today.stretchTitle')).toBeTruthy();
    expect(screen.getByText('您在这儿喝还是带走？')).toBeTruthy();
    expect(screen.getByText('No tea today')).toBeTruthy();
    expect(screen.getByText('today.tryScenario')).toBeTruthy();

    // Your practice keeps library tools and the quiet activity footnote.
    expect(await screen.findByText('home.yourPractice')).toBeTruthy();
    expect(screen.getByText('home.dailyReviewDue:12')).toBeTruthy();
    expect(screen.getByText('practice.freeflow')).toBeTruthy();
    expect(screen.getByText('home.freeflowSub')).toBeTruthy();
    expect(screen.getAllByText('home.cardsAvailable:42')).toHaveLength(2);
    expect(screen.getByText('home.canDoPathTitle')).toBeTruthy();
    expect(screen.getByText('home.cardsReviewedTodayCount:12')).toBeTruthy();
    expect(screen.queryByText('dailyWords.title')).toBeNull();

    await fireEvent.press(screen.getByText('today.startLesson'));
    expect(navigation.navigate).toHaveBeenCalledWith('Lesson', { lessonId: 'zh-cafe-01' });

    navigation.navigate.mockClear();
    await fireEvent.press(screen.getByText('No tea today'));
    expect(navigation.navigate).toHaveBeenCalledWith('Scenario', { scenarioId: 'cafe-no-tea' });

    navigation.navigate.mockClear();
    await fireEvent.press(screen.getByLabelText('a11y.dailyReview:12'));
    expect(navigation.navigate).toHaveBeenCalledWith('Practice', { mode: 'daily', reverse: false });

    navigation.navigate.mockClear();
    await fireEvent.press(screen.getByLabelText('home.canDoPathTitle. today.viewProgress'));
    expect(navigation.navigate).toHaveBeenCalledWith('CanDoPath');
  });

  it('opens the adjust-plan sheet and keeps legacy modals working', async () => {
    const screen = await renderHome();
    await screen.findByText('Coffee or tea, please');

    // The adjust link opens a full sheet with the real fallback and edit rows.
    await fireEvent.press(screen.getByLabelText('home.adjustPlan'));
    expect(await screen.findByText('home.yourPlan')).toBeTruthy();
    expect(screen.getByText('today.shortOnTime:5')).toBeTruthy();
    expect(screen.getByText('home.editGoalTime')).toBeTruthy();

    await fireEvent.press(screen.getByText('home.editGoalTime'));
    expect(navigation.navigate).toHaveBeenCalledWith('MandarinOnboarding', { edit: true });
    await waitFor(() => expect(screen.queryByText('home.yourPlan')).toBeNull());

    // Freeflow still opens its count modal and navigates with the chosen count.
    navigation.navigate.mockClear();
    await fireEvent.press(await screen.findByLabelText('a11y.freeflowAvailable:42'));
    expect(await screen.findByText('home.freeflowPrompt')).toBeTruthy();
    await fireEvent.press(screen.getByText('home.startFreeflow'));
    expect(navigation.navigate).toHaveBeenCalledWith('Practice', {
      mode: 'freeflow',
      cardCount: 10,
      reverse: false,
    });
  });

  it('keeps the setup invitation, practice tools and legacy Daily Words without a Mandarin plan', async () => {
    planMock.mockResolvedValue({ kind: 'setup' });
    const screen = await renderHome();

    expect(await screen.findByText('today.setupTitle')).toBeTruthy();
    expect(screen.getByText('today.setupBody')).toBeTruthy();
    expect(screen.getByText('today.setupCta')).toBeTruthy();
    expect(screen.queryByLabelText('home.adjustPlan')).toBeNull();
    expect(screen.queryByText('today.stretchTitle')).toBeNull();
    expect(screen.queryByText('home.aLittleExtra')).toBeNull();

    // Core library tools remain reachable for non-Mandarin/general learners.
    expect(await screen.findByText('home.yourPractice')).toBeTruthy();
    expect(screen.getByText('practice.dailyReview')).toBeTruthy();
    expect(screen.getByText('practice.freeflow')).toBeTruthy();
    expect(screen.getByText('home.canDoPathTitle')).toBeTruthy();

    // Legacy Daily Words appears only after loading and routes to Settings
    // when no API key is configured.
    expect(await screen.findByText('dailyWords.noApiKey')).toBeTruthy();
    expect(screen.getByText('dailyWords.title')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('dailyWords.title. dailyWords.noApiKey'));
    expect(navigation.navigate).toHaveBeenCalledWith('Settings');
  });

  it('falls back to the library and legacy Daily Words if the planner cannot load', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    planMock.mockRejectedValue(new Error('planner unavailable'));
    const screen = await renderHome();

    expect(await screen.findByText('dailyWords.noApiKey')).toBeTruthy();
    expect(screen.getByText('home.yourPractice')).toBeTruthy();
    expect(screen.getByText('practice.freeflow')).toBeTruthy();
    expect(screen.queryByText('today.setupTitle')).toBeNull();
    expect(screen.queryByText('today.startLesson')).toBeNull();
    expect(warn).toHaveBeenCalledWith('loadMandarinPlan failed:', 'planner unavailable');
    warn.mockRestore();
  });

  it('hides the generic Daily review when a planner review is the only session', async () => {
    planMock.mockResolvedValue(reviewPlan);
    statsMock.mockResolvedValue({
      ...baseStats,
      dueCards: 7,
      newCards: 0,
      plannedNewToday: 0,
      newAdmissionReason: 'no_new_cards',
      newCardsIntroducedToday: 0,
      reviewsToday: 3,
    });
    const screen = await renderHome();

    expect(await screen.findByText('today.reviewTitle')).toBeTruthy();
    expect(screen.getByText('today.reviewBody:7')).toBeTruthy();
    expect(screen.getByText('today.startReview')).toBeTruthy();
    expect(screen.queryByText('practice.dailyReview')).toBeNull();
    expect(screen.queryByText('home.moreInLibrary')).toBeNull();
    expect(await screen.findByText('practice.freeflow')).toBeTruthy();
    expect(screen.getByText('home.canDoPathTitle')).toBeTruthy();

    await fireEvent.press(screen.getByText('today.startReview'));
    expect(navigation.navigate).toHaveBeenCalledWith('Practice', {
      deckId: 7,
      deckName: 'Mandarin Starter',
      mode: 'daily',
    });

  });

  it('keeps an honest library review row when other decks are also due', async () => {
    planMock.mockResolvedValue(reviewPlan);
    statsMock.mockResolvedValue({
      ...baseStats,
      dueCards: 9,
      newCards: 0,
      plannedNewToday: 0,
      newAdmissionReason: 'no_new_cards',
      newCardsIntroducedToday: 0,
    });
    const screen = await renderHome();
    expect(await screen.findByText('today.reviewTitle')).toBeTruthy();
    expect(await screen.findByText('home.moreInLibrary')).toBeTruthy();
    expect(screen.getByText('home.moreInLibrarySub')).toBeTruthy();
    expect(screen.queryByText('practice.dailyReview')).toBeNull();
    await fireEvent.press(
      screen.getByLabelText('home.moreInLibrary. home.moreInLibrarySub. home.dueCount:9')
    );
    expect(navigation.navigate).toHaveBeenCalledWith('Practice', { mode: 'daily', reverse: false });
  });

  it('keeps an honest library review row when new cards are available', async () => {
    planMock.mockResolvedValue(reviewPlan);
    statsMock.mockResolvedValue({
      ...baseStats,
      dueCards: 7,
      newCards: 5,
      newCardsIntroducedToday: 4,
      plannedNewToday: 5,
      newAdmissionReason: 'available',
    });
    const screen = await renderHome();
    expect(await screen.findByText('today.reviewTitle')).toBeTruthy();
    expect(await screen.findByText('home.moreInLibrary')).toBeTruthy();
    expect(screen.getByText('home.moreInLibrarySub')).toBeTruthy();
  });

  it('explains when the admission controller has throttled new words', async () => {
    statsMock.mockResolvedValue({
      ...baseStats,
      plannedNewToday: 0,
      newAdmissionReason: 'backlog_throttled',
      duePressure: 1,
    });
    const screen = await renderHome();

    expect(await screen.findByText('home.newPacingBacklogThrottled')).toBeTruthy();
    expect(screen.getByText('home.dailyReviewDue:7')).toBeTruthy();
  });
});
