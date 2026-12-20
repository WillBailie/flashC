import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { renderWithTheme } from '../../testHelpers/render';
import { MandarinTodayCard } from '../MandarinTodayCard';
import { MandarinTodayPlan } from '../../services/mandarinPlan';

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
  onStartReturnCheck: jest.fn(),
  onStartFallback: jest.fn(),
  onSetup: jest.fn(),
  onEditPlan: jest.fn(),
  onOpenProgress: jest.fn(),
  onOpenScenario: jest.fn(),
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

describe('MandarinTodayCard', () => {
  beforeEach(() => Object.values(callbacks).forEach((fn) => fn.mockClear()));

  it('shows the lesson and routes its primary and edit actions', async () => {
    const screen = await renderWithTheme(
      <MandarinTodayCard plan={lessonPlan} {...callbacks} />
    );
    expect(screen.getByText('Coffee or tea, please')).toBeTruthy();
    expect(screen.getByText('today.eyebrowLesson:10')).toBeTruthy();
    expect(screen.getByText(/today\.lessonProgress:0,3/)).toBeTruthy();
    expect(screen.getAllByText(/Order at a café/).length).toBeGreaterThan(0);

    await fireEvent.press(screen.getByText('today.startLesson'));
    expect(callbacks.onStartLesson).toHaveBeenCalledWith('zh-cafe-01');

    await fireEvent.press(screen.getByText('today.editPlan'));
    expect(callbacks.onEditPlan).toHaveBeenCalled();

    await fireEvent.press(screen.getByText('today.shortOnTime:5'));
    expect(callbacks.onStartFallback).toHaveBeenCalledWith('zh-cafe-01');

    await fireEvent.press(screen.getByText('today.viewProgress'));
    expect(callbacks.onOpenProgress).toHaveBeenCalled();

    expect(screen.getByText('today.otherOptions')).toBeTruthy();
    await fireEvent.press(screen.getByText('Review 2 due phrases'));
    expect(callbacks.onStartReview).toHaveBeenCalledWith(7, 'Mandarin Starter');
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
      reason: 'All three goals are complete and no reviews are due today.',
      alternatives: [],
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
    };
    const screen = await renderWithTheme(
      <MandarinTodayCard plan={donePlan} {...callbacks} />
    );
    expect(screen.getByText('today.doneTitle')).toBeTruthy();
    expect(screen.getByText('Order a drink')).toBeTruthy();
    expect(screen.getByText('Ask the price')).toBeTruthy();
    expect(screen.getByText('today.doneNextReview:today.whenTomorrow,6')).toBeTruthy();
    expect(screen.getByText('today.stretchTitle')).toBeTruthy();
    expect(screen.getByText('您在这儿喝还是带走？')).toBeTruthy();
  });

  it('offers the active goal’s real-world scenario from Today', async () => {
    const withStretch: MandarinTodayPlan = {
      ...lessonPlan,
      stretch: {
        goalId: 'first-trip-cafe',
        goalTitle: 'Order at a café',
        lessonId: 'zh-cafe-01',
        phraseKey: 'hello',
        hanzi: '你好。',
        pinyin: 'Nǐ hǎo.',
        english: 'Hello.',
        audioKey: 'hello',
      },
    };
    const screen = await renderWithTheme(
      <MandarinTodayCard plan={withStretch} {...callbacks} />
    );
    expect(screen.getByText('today.tryScenario')).toBeTruthy();
    await fireEvent.press(screen.getByText('today.tryScenario'));
    expect(callbacks.onOpenScenario).toHaveBeenCalledWith('cafe-no-tea');
  });

  it('opens a return check in its new scenario instead of replaying the lesson', async () => {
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
      reason: 'It has been 4 days since your last clean proof. A return check protects an independent skill before it fades.',
      alternatives: [],
    };
    const screen = await renderWithTheme(
      <MandarinTodayCard plan={returnPlan} {...callbacks} />
    );
    expect(screen.getByText('today.startReturn')).toBeTruthy();
    await fireEvent.press(screen.getByText('today.startReturn'));
    expect(callbacks.onStartReturnCheck).toHaveBeenCalledWith(
      'zh-cafe-01',
      'build_tea',
      'order_drink',
      'writing'
    );
    expect(callbacks.onStartLesson).not.toHaveBeenCalled();
  });
});
