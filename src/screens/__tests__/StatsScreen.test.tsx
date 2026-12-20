import React from 'react';
import { renderWithTheme } from '../../testHelpers/render';
import StatsScreen from '../../screens/StatsScreen';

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
  getDeckStats: jest.fn().mockResolvedValue([]),
  getWorkloadForecast: jest.fn().mockResolvedValue({
    newAvailable: 5,
    newCardsIntroducedToday: 4,
    newCardLimit: 10,
    plannedNewToday: 5,
    days: [
      { date: '2026-12-20', dueReviews: 7, plannedNew: 5, total: 12 },
      { date: '2026-12-21', dueReviews: 4, plannedNew: 0, total: 4 },
      { date: '2026-12-22', dueReviews: 2, plannedNew: 0, total: 2 },
      { date: '2026-12-23', dueReviews: 0, plannedNew: 0, total: 0 },
      { date: '2026-12-24', dueReviews: 1, plannedNew: 0, total: 1 },
      { date: '2026-12-25', dueReviews: 0, plannedNew: 0, total: 0 },
      { date: '2026-12-26', dueReviews: 0, plannedNew: 0, total: 0 },
    ],
  }),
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
    useNavigation: () => ({ navigate: jest.fn(), setOptions: jest.fn() }),
    useFocusEffect: (fn: () => unknown) => { require('react').useEffect(fn, []); },
  };
});

describe('StatsScreen', () => {
  it('renders without crashing', async () => {
    const { toJSON } = await renderWithTheme(
      React.createElement(StatsScreen, {})
    );
    expect(toJSON()).toBeTruthy();
  });
});
