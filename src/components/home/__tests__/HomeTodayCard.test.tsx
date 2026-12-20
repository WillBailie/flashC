import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { renderWithTheme } from '../../../testHelpers/render';
import { HomeTodayCard } from '../HomeTodayCard';
import { MandarinTodayPlan } from '../../../services/mandarinPlan';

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

jest.mock('../../../utils/animation', () => ({
  useReduceMotion: () => true,
  SPRING_CONFIG: {},
}));

const callbacks = {
  onSetup: jest.fn(),
  onStartLesson: jest.fn(),
  onStartReview: jest.fn(),
  onStartReturnCheck: jest.fn(),
  onOpenProgress: jest.fn(),
  onOpenPlan: jest.fn(),
};

const lessonPlan: MandarinTodayPlan = {
  kind: 'lesson',
  lessonId: 'zh-cafe-01',
  title: 'Coffee or tea, please',
  subtitle: 'Order a drink and handle the café follow-up.',
  minutes: 10,
  completedLessons: 1,
  totalLessons: 3,
  goalId: 'first-trip-cafe',
  goalTitle: 'Order at a café',
  fallbackMinutes: 5,
  stretch: null,
  reason: 'Your chosen goal is Order at a café. This is the next mission.',
  alternatives: [
    {
      kind: 'review',
      title: 'Review 2 due phrases',
      minutes: 3,
      reason: '2 phrases are due today. Review comes from forgetting risk.',
      score: 0.63,
      deckId: 7,
      deckName: 'Mandarin Starter',
      dueCount: 2,
    },
  ],
};

const returnPlan: MandarinTodayPlan = {
  kind: 'return',
  lessonId: 'zh-cafe-01',
  title: 'Coffee or tea, please',
  subtitle: 'Order a drink and handle the café follow-up.',
  minutes: 10,
  goalId: 'first-trip-cafe',
  goalTitle: 'Order at a café',
  daysSince: 4,
  canDoId: 'order_drink',
  canDoTitle: 'Order a drink',
  modality: 'writing',
  stepId: 'build_tea',
  stretch: null,
  reason: 'It has been 4 days since your last clean proof.',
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

describe('HomeTodayCard', () => {
  beforeEach(() => Object.values(callbacks).forEach((fn) => fn.mockClear()));

  it('shows a lesson with real goal progress and one primary action', async () => {
    const screen = await renderWithTheme(
      <HomeTodayCard plan={lessonPlan} {...callbacks} />
    );

    expect(screen.getByText('Coffee or tea, please')).toBeTruthy();
    expect(screen.getByText('today.eyebrowLesson:10')).toBeTruthy();
    expect(screen.getByText('Your chosen goal is Order at a café. This is the next mission.')).toBeTruthy();
    expect(screen.getByText('Order at a café')).toBeTruthy();
    expect(screen.getByText('today.lessonProgress:1,3')).toBeTruthy();
    expect(screen.getByText('today.chipListen')).toBeTruthy();
    expect(screen.getByText('today.chipBuild')).toBeTruthy();
    expect(screen.getByText('today.chipSpeak')).toBeTruthy();
    expect(screen.getByTestId('today-goal-progress').props.accessibilityValue).toEqual({
      min: 0,
      max: 3,
      now: 1,
    });

    await fireEvent.press(screen.getByText('today.startLesson'));
    expect(callbacks.onStartLesson).toHaveBeenCalledWith('zh-cafe-01');

    await fireEvent.press(screen.getByLabelText('home.adjustPlan'));
    expect(callbacks.onOpenPlan).toHaveBeenCalledTimes(1);

    // Edit, alternatives and the short-lesson fallback live in the plan sheet.
    expect(screen.queryByText('today.editPlan')).toBeNull();
    expect(screen.queryByText('today.otherOptions')).toBeNull();
    expect(screen.queryByText('today.shortOnTime:5')).toBeNull();
  });

  it('renders a return check with its modality chip and no fabricated goal bar', async () => {
    const screen = await renderWithTheme(
      <HomeTodayCard plan={returnPlan} {...callbacks} />
    );

    expect(screen.getByText('today.eyebrowReturn')).toBeTruthy();
    expect(screen.getByText('home.newSituation')).toBeTruthy();
    expect(screen.getByText('progress.modality.writing')).toBeTruthy();
    expect(screen.queryByText(/today\.lessonProgress/)).toBeNull();
    expect(screen.queryByTestId('today-goal-progress')).toBeNull();

    await fireEvent.press(screen.getByText('today.startReturn'));
    expect(callbacks.onStartReturnCheck).toHaveBeenCalledWith(
      'zh-cafe-01',
      'build_tea',
      'order_drink',
      'writing'
    );
    expect(callbacks.onStartLesson).not.toHaveBeenCalled();
  });

  it('routes a speaking return check with the speaking modality', async () => {
    const speakingPlan: MandarinTodayPlan = { ...returnPlan, modality: 'speaking' };
    const screen = await renderWithTheme(
      <HomeTodayCard plan={speakingPlan} {...callbacks} />
    );

    expect(screen.getByText('progress.modality.speaking')).toBeTruthy();
    await fireEvent.press(screen.getByText('today.startReturn'));
    expect(callbacks.onStartReturnCheck).toHaveBeenCalledWith(
      'zh-cafe-01',
      'build_tea',
      'order_drink',
      'speaking'
    );
  });

  it('shows the review state from real due counts without a goal bar', async () => {
    const screen = await renderWithTheme(
      <HomeTodayCard plan={reviewPlan} {...callbacks} />
    );

    expect(screen.getByText('today.eyebrowReview:4')).toBeTruthy();
    expect(screen.getByText('today.reviewTitle')).toBeTruthy();
    expect(screen.getByText('today.reviewBody:7')).toBeTruthy();
    expect(screen.getByText('today.chipSpaced')).toBeTruthy();
    expect(screen.getByText('onboarding.minutesValue:4')).toBeTruthy();
    expect(screen.queryByText(/today\.lessonProgress/)).toBeNull();
    expect(screen.queryByTestId('today-goal-progress')).toBeNull();

    await fireEvent.press(screen.getByText('today.startReview'));
    expect(callbacks.onStartReview).toHaveBeenCalledWith(7, 'Mandarin Starter');
  });

  it('shows done proofs, the reason and the next return without hardcoded data', async () => {
    const nextReview = new Date();
    nextReview.setDate(nextReview.getDate() + 1);
    nextReview.setHours(12, 0, 0, 0);
    const donePlan: MandarinTodayPlan = {
      kind: 'done',
      lessonId: 'zh-cafe-01',
      lessonTitle: 'Coffee or tea, please',
      completedAt: '2026-12-20T10:00:00.000Z',
      independentCanDos: ['Order a drink', 'Handle “for here or to go?”'],
      supportedCanDos: ['Ask the price'],
      needsPracticeCanDos: ['Change the order'],
      nextReviewDate: nextReview.toISOString(),
      nextReviewCount: 6,
      reason: 'You have completed today’s plan. Your Mandarin is steady.',
      alternatives: [],
      stretch: null,
    };
    const screen = await renderWithTheme(
      <HomeTodayCard plan={donePlan} {...callbacks} />
    );

    expect(screen.getByText('today.eyebrowDone')).toBeTruthy();
    expect(screen.getByText('today.doneTitle')).toBeTruthy();
    expect(screen.getByText('You have completed today’s plan. Your Mandarin is steady.')).toBeTruthy();
    expect(screen.getByText('Order a drink')).toBeTruthy();
    expect(screen.getByText('Handle “for here or to go?”')).toBeTruthy();
    expect(screen.getByText('Ask the price')).toBeTruthy();
    expect(screen.getByText('Change the order')).toBeTruthy();
    expect(screen.getAllByText('progress.level.independent')).toHaveLength(2);
    expect(screen.getByText('progress.level.with_support')).toBeTruthy();
    expect(screen.getByText('home.proofNeedsPractice')).toBeTruthy();
    expect(screen.getByText('today.doneNextReview:today.whenTomorrow,6')).toBeTruthy();
    expect(screen.queryByText('today.startLesson')).toBeNull();
    expect(screen.queryByText('today.startReturn')).toBeNull();
    expect(screen.queryByText('today.startReview')).toBeNull();

    await fireEvent.press(screen.getByText('today.viewProgress'));
    expect(callbacks.onOpenProgress).toHaveBeenCalledTimes(1);
    expect(callbacks.onStartLesson).not.toHaveBeenCalled();
  });

  it('shows the calm no-review note when Done has no scheduled return', async () => {
    const donePlan: MandarinTodayPlan = {
      kind: 'done',
      lessonId: 'zh-cafe-01',
      lessonTitle: 'Coffee or tea, please',
      completedAt: '2026-12-20T10:00:00.000Z',
      independentCanDos: [],
      supportedCanDos: [],
      needsPracticeCanDos: [],
      nextReviewDate: null,
      nextReviewCount: 0,
      reason: 'You have completed today’s plan.',
      alternatives: [],
      stretch: null,
    };
    const screen = await renderWithTheme(
      <HomeTodayCard plan={donePlan} {...callbacks} />
    );

    expect(screen.getByText('today.doneNoScheduled')).toBeTruthy();
    expect(screen.queryByText('today.doneNextReview:today.whenTomorrow,6')).toBeNull();
  });

  it('renders the setup invitation as a single shell with no adjust link', async () => {
    const screen = await renderWithTheme(
      <HomeTodayCard plan={{ kind: 'setup' }} {...callbacks} />
    );

    expect(screen.getByText('today.eyebrowSetup')).toBeTruthy();
    expect(screen.getByText('today.setupTitle')).toBeTruthy();
    expect(screen.getByText('today.setupBody')).toBeTruthy();
    expect(screen.getByText('today.setupHint')).toBeTruthy();
    expect(screen.queryByLabelText('home.adjustPlan')).toBeNull();
    expect(screen.queryByTestId('today-goal-progress')).toBeNull();

    await fireEvent.press(screen.getByText('today.setupCta'));
    expect(callbacks.onSetup).toHaveBeenCalledTimes(1);
  });
});
