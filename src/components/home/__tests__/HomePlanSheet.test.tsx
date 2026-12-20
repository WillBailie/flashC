import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { renderWithTheme } from '../../../testHelpers/render';
import { HomePlanSheet } from '../HomePlanSheet';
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
  onClose: jest.fn(),
  onEditPlan: jest.fn(),
  onStartLesson: jest.fn(),
  onStartReview: jest.fn(),
  onStartReturnCheck: jest.fn(),
  onStartFallback: jest.fn(),
};

const lessonSheetPlan: MandarinTodayPlan = {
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
  reason: 'This is the next mission.',
  alternatives: [
    {
      kind: 'review',
      title: 'Review 3 due phrases',
      minutes: 3,
      reason: '3 phrases are due today.',
      score: 0.7,
      deckId: 7,
      deckName: 'Mandarin Starter',
      dueCount: 3,
    },
    {
      kind: 'return',
      title: 'Return check: Order a drink',
      minutes: 4,
      reason: 'You proved this 4 days ago.',
      score: 0.65,
      lessonId: 'zh-cafe-02',
      stepId: 'step-review',
      canDoId: 'order-drink',
      modality: 'speaking',
    },
    {
      kind: 'lesson',
      title: 'Meet someone new',
      minutes: 10,
      reason: 'Continue your path instead.',
      score: 0.5,
      lessonId: 'zh-intro-01',
    },
  ],
};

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

function sheet(plan: MandarinTodayPlan, visible = true) {
  return renderWithTheme(
    <HomePlanSheet plan={plan} visible={visible} {...callbacks} />
  );
}

describe('HomePlanSheet', () => {
  beforeEach(() => Object.values(callbacks).forEach((fn) => fn.mockClear()));

  it('renders every real alternative with its title, reason and minutes', async () => {
    const screen = await sheet(lessonSheetPlan);

    await screen.findByText('home.adjustPlan');
    expect(screen.getByText('home.yourPlan')).toBeTruthy();
    expect(screen.getByText('today.otherOptions')).toBeTruthy();
    expect(screen.getByText('Review 3 due phrases')).toBeTruthy();
    expect(screen.getByText('3 phrases are due today.')).toBeTruthy();
    expect(screen.getByText('Return check: Order a drink')).toBeTruthy();
    expect(screen.getByText('You proved this 4 days ago.')).toBeTruthy();
    expect(screen.getByText('Meet someone new')).toBeTruthy();
    expect(screen.getByText('Continue your path instead.')).toBeTruthy();
    expect(screen.getAllByText('home.minutesShort:3')).toHaveLength(1);
    expect(screen.getAllByText('home.minutesShort:4')).toHaveLength(1);
    expect(screen.getAllByText('home.minutesShort:10')).toHaveLength(1);
  });

  it('routes each alternative kind exactly like the planner helper', async () => {
    const screen = await sheet(lessonSheetPlan);
    await screen.findByText('today.otherOptions');

    await fireEvent.press(screen.getByText('Review 3 due phrases'));
    expect(callbacks.onStartReview).toHaveBeenCalledWith(7, 'Mandarin Starter');

    await fireEvent.press(screen.getByText('Return check: Order a drink'));
    expect(callbacks.onStartReturnCheck).toHaveBeenCalledWith(
      'zh-cafe-02',
      'step-review',
      'order-drink',
      'speaking'
    );

    await fireEvent.press(screen.getByText('Meet someone new'));
    expect(callbacks.onStartLesson).toHaveBeenCalledWith('zh-intro-01');

    expect(callbacks.onClose).toHaveBeenCalledTimes(3);
  });

  it('guards an incomplete return alternative instead of inventing missing ids', async () => {
    const guardedPlan: MandarinTodayPlan = {
      ...lessonSheetPlan,
      fallbackMinutes: null,
      alternatives: [
        {
          kind: 'return',
          title: 'Incomplete return',
          minutes: 4,
          reason: 'Missing the step id.',
          score: 0.5,
          lessonId: 'zh-cafe-02',
          canDoId: 'order-drink',
          modality: 'writing',
        },
      ],
    };
    const screen = await sheet(guardedPlan);
    await screen.findByText('Incomplete return');

    await fireEvent.press(screen.getByText('Incomplete return'));
    expect(callbacks.onStartReturnCheck).not.toHaveBeenCalled();
    expect(callbacks.onClose).toHaveBeenCalledTimes(1);
  });

  it('shows the short-lesson row only when the planner supplies fallback minutes', async () => {
    const screen = await sheet(lessonSheetPlan);
    await screen.findByText('today.shortOnTime:5');
    await fireEvent.press(screen.getByText('today.shortOnTime:5'));
    expect(callbacks.onStartFallback).toHaveBeenCalledWith('zh-cafe-01');
    expect(callbacks.onClose).toHaveBeenCalledTimes(1);
  });

  it('omits the short-lesson row when fallback minutes are null', async () => {
    const screen = await sheet({ ...lessonSheetPlan, fallbackMinutes: null });
    await screen.findByText('today.otherOptions');
    expect(screen.queryByText(/today\.shortOnTime/)).toBeNull();
  });

  it('routes the edit row to goal and daily-time editing and closes the sheet', async () => {
    const screen = await sheet(lessonSheetPlan);
    await screen.findByText('home.editGoalTime');

    expect(screen.getByText('home.editGoalTimeSub')).toBeTruthy();
    await fireEvent.press(screen.getByText('home.editGoalTime'));

    expect(callbacks.onEditPlan).toHaveBeenCalledTimes(1);
    expect(callbacks.onClose).toHaveBeenCalledTimes(1);
  });

  it('shows a calm empty note on Done and no other-options heading', async () => {
    const screen = await sheet(donePlan);
    await screen.findByText('home.noOtherOptions');

    expect(screen.queryByText('today.otherOptions')).toBeNull();
    expect(screen.queryByText(/today\.shortOnTime/)).toBeNull();
    expect(screen.getByText('home.editGoalTime')).toBeTruthy();
  });

  it('closes from the labelled close button and the backdrop', async () => {
    const screen = await sheet(lessonSheetPlan);
    await screen.findByText('home.adjustPlan');

    await fireEvent.press(screen.getByLabelText('home.closePlan'));
    expect(callbacks.onClose).toHaveBeenCalledTimes(1);

    await fireEvent.press(
      screen.getByTestId('home-plan-sheet-backdrop', { includeHiddenElements: true })
    );
    expect(callbacks.onClose).toHaveBeenCalledTimes(2);
  });

  it('renders nothing while closed', async () => {
    const screen = await sheet(lessonSheetPlan, false);
    expect(screen.queryByTestId('home-plan-sheet')).toBeNull();
    expect(screen.queryByText('home.adjustPlan')).toBeNull();
  });
});
