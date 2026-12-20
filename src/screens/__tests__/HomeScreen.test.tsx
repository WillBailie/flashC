import React from 'react';
import { renderWithTheme } from '../../testHelpers/render';
import HomeScreen from '../../screens/HomeScreen';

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
  getMandarinTodayPlan: jest.fn().mockResolvedValue({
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
    stretch: null,
    reason: 'Your chosen goal is Order at a café. Coffee or tea, please is the next mission.',
    alternatives: [],
  }),
}));

jest.mock('../../storage/database', () => ({
  getGlobalStats: jest.fn().mockResolvedValue({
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
  }),
  getStreak: jest.fn().mockResolvedValue({ streak: 5, activeToday: true }),
  getAllDecks: jest.fn().mockResolvedValue([]),
  importCards: jest.fn().mockResolvedValue(0),
  createDeck: jest.fn().mockResolvedValue(1),
}));

jest.mock('../../utils/dailyWords', () => ({
  generateDailyWords: jest.fn().mockResolvedValue([]),
  DAILY_WORD_POOL_SIZE: 10,
  DAILY_WORDS_PER_SET: 5,
}));

jest.mock('../../i18n/TranslationContext', () => ({
  useTranslation: () => ({ t: (key: string) => key, language: 'en', setLanguage: jest.fn(), availableLanguages: [] }),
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

describe('HomeScreen', () => {
  it('renders without crashing', async () => {
    const { toJSON, findByText, findByLabelText, queryByText } = await renderWithTheme(
      React.createElement(HomeScreen, {})
    );
    await findByText('Coffee or tea, please');
    // The Mandarin Today card is additive: the existing flashcard modes and
    // controls must remain reachable on the same Home screen.
    expect((await findByText('home.practiceMode'))).toBeTruthy();
    expect((await findByText('home.available'))).toBeTruthy();
    expect((await findByLabelText('a11y.dailyReview'))).toBeTruthy();
    expect((await findByLabelText('a11y.freeflowAvailable'))).toBeTruthy();
    // The legacy AI Daily Words card is replaced by the goal-aware stretch
    // inside Today's plan for learners on the Mandarin path.
    expect(queryByText('dailyWords.title')).toBeNull();
    expect(toJSON()).toBeTruthy();
  });
});
