import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { renderWithTheme } from '../../testHelpers/render';
import { MandarinTodayCard } from '../MandarinTodayCard';
import { MandarinTodayPlan } from '../../services/mandarinPlan';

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

const callbacks = {
  onStartLesson: jest.fn(),
  onStartReview: jest.fn(),
  onSetup: jest.fn(),
  onEditPlan: jest.fn(),
};

const lessonPlan: MandarinTodayPlan = {
  kind: 'lesson',
  lessonId: 'zh-cafe-01',
  title: 'Coffee or tea, please',
  subtitle: 'Order a drink and handle the café follow-up.',
  minutes: 10,
  completedLessons: 0,
  totalLessons: 1,
};

describe('MandarinTodayCard', () => {
  beforeEach(() => Object.values(callbacks).forEach((fn) => fn.mockClear()));

  it('shows the lesson and routes its primary and edit actions', async () => {
    const screen = await renderWithTheme(
      <MandarinTodayCard plan={lessonPlan} {...callbacks} />
    );
    expect(screen.getByText('Coffee or tea, please')).toBeTruthy();
    expect(screen.getByText('today.eyebrowLesson:10')).toBeTruthy();
    expect(screen.getByText('today.lessonProgress:0,1')).toBeTruthy();

    await fireEvent.press(screen.getByText('today.startLesson'));
    expect(callbacks.onStartLesson).toHaveBeenCalledWith('zh-cafe-01');

    await fireEvent.press(screen.getByText('today.editPlan'));
    expect(callbacks.onEditPlan).toHaveBeenCalled();
  });

  it('shows a done state with honest can-do evidence', async () => {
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
      needsPracticeCanDos: [],
      nextReviewDate: nextReview.toISOString(),
      nextReviewCount: 6,
    };
    const screen = await renderWithTheme(
      <MandarinTodayCard plan={donePlan} {...callbacks} />
    );
    expect(screen.getByText('today.doneTitle')).toBeTruthy();
    expect(screen.getByText('Order a drink')).toBeTruthy();
    expect(screen.getByText('Ask the price')).toBeTruthy();
    expect(screen.getByText('today.doneNextReview:today.whenTomorrow,6')).toBeTruthy();
  });
});
