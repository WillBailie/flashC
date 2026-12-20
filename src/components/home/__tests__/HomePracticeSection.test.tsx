import React from 'react';
import { Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { renderWithTheme } from '../../../testHelpers/render';
import { HomePracticeSection, HomePracticeSectionProps } from '../HomePracticeSection';

jest.mock('../../../i18n/TranslationContext', () => ({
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

const callbacks = {
  onDailyReview: jest.fn(),
  onFreeflow: jest.fn(),
  onOpenDecks: jest.fn(),
  onOpenProgress: jest.fn(),
};

function props(overrides: Partial<HomePracticeSectionProps> = {}): HomePracticeSectionProps {
  return {
    plannedToday: 7,
    totalCards: 42,
    reviewsToday: 12,
    dailyReviewMode: 'default',
    ...callbacks,
    ...overrides,
  };
}

describe('HomePracticeSection', () => {
  beforeEach(() => Object.values(callbacks).forEach((fn) => fn.mockClear()));

  it('shows Daily review, Freeflow and the can-do path with real counts', async () => {
    const screen = await renderWithTheme(<HomePracticeSection {...props()} />);

    expect(screen.getByText('home.yourPractice')).toBeTruthy();
    expect(screen.getAllByText('home.cardsAvailable:42')).toHaveLength(2);
    expect(screen.getByText('practice.dailyReview')).toBeTruthy();
    expect(screen.getByText('home.dailyReviewDue:7')).toBeTruthy();
    expect(screen.getByText('home.dueCount:7')).toBeTruthy();
    expect(screen.getByText('practice.freeflow')).toBeTruthy();
    expect(screen.getByText('home.freeflowSub')).toBeTruthy();
    expect(screen.getAllByText('home.cardsAvailable:42')).toHaveLength(2);
    expect(screen.getByText('home.canDoPathTitle')).toBeTruthy();
    expect(screen.getByText('today.viewProgress')).toBeTruthy();
    expect(screen.getByText('home.cardsReviewedTodayCount:12')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('a11y.dailyReview:7'));
    expect(callbacks.onDailyReview).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByLabelText('a11y.freeflowAvailable:42'));
    expect(callbacks.onFreeflow).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByLabelText('home.canDoPathTitle. today.viewProgress'));
    expect(callbacks.onOpenProgress).toHaveBeenCalledTimes(1);
  });

  it('reads calmly when nothing is due and hides the footnote without reviews', async () => {
    const screen = await renderWithTheme(
      <HomePracticeSection {...props({ plannedToday: 0, reviewsToday: 0 })} />
    );

    expect(screen.getByText('home.dailyReviewAllClear')).toBeTruthy();
    expect(screen.getByText('home.allClear')).toBeTruthy();
    expect(screen.queryByText(/home\.cardsReviewedTodayCount/)).toBeNull();
  });

  it('never navigates to an empty Freeflow session and points to Decks instead', async () => {
    const screen = await renderWithTheme(
      <HomePracticeSection {...props({ totalCards: 0 })} />
    );

    expect(screen.getByText('home.freeflowNoCards')).toBeTruthy();
    expect(screen.getByText('home.openDecks')).toBeTruthy();
    await fireEvent.press(
      screen.getByLabelText('practice.freeflow. home.freeflowNoCards. home.openDecks')
    );
    expect(callbacks.onOpenDecks).toHaveBeenCalledTimes(1);
    expect(callbacks.onFreeflow).not.toHaveBeenCalled();
  });

  it('can hide a duplicate Daily review row while keeping the other practice tools', async () => {
    const screen = await renderWithTheme(
      <HomePracticeSection {...props({ dailyReviewMode: 'hidden' })} />
    );

    expect(screen.queryByText('practice.dailyReview')).toBeNull();
    expect(screen.getByText('practice.freeflow')).toBeTruthy();
    expect(screen.getByText('home.canDoPathTitle')).toBeTruthy();
    expect(screen.queryByLabelText(/a11y\.dailyReview/)).toBeNull();
  });

  it('labels the extra library review honestly when it is not a duplicate', async () => {
    const screen = await renderWithTheme(
      <HomePracticeSection {...props({ dailyReviewMode: 'library', plannedToday: 9 })} />
    );

    expect(screen.getByText('home.moreInLibrary')).toBeTruthy();
    expect(screen.getByText('home.moreInLibrarySub')).toBeTruthy();
    expect(screen.queryByText('practice.dailyReview')).toBeNull();

    await fireEvent.press(
      screen.getByLabelText('home.moreInLibrary. home.moreInLibrarySub. home.dueCount:9')
    );
    expect(callbacks.onDailyReview).toHaveBeenCalledTimes(1);
  });

  it('renders the legacy Daily Words accessory inside the practice card', async () => {
    const screen = await renderWithTheme(
      <HomePracticeSection
        {...props()}
        legacyAccessory={<Text>legacy-daily-words-row</Text>}
      />
    );

    expect(screen.getByText('legacy-daily-words-row')).toBeTruthy();
  });

  it('shows an admission notice when new-word pacing is reduced', async () => {
    const screen = await renderWithTheme(
      <HomePracticeSection
        {...props({ plannedToday: 7, admissionNotice: 'home.newPacingBacklogThrottled' })}
      />
    );

    expect(screen.getByText('home.newPacingBacklogThrottled')).toBeTruthy();
  });
});
