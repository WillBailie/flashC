import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { renderWithTheme } from '../../testHelpers/render';
import CanDoPathScreen from '../../screens/CanDoPathScreen';
import { getCapabilityPath } from '../../services/capabilityEngine';
import { getWeeklyCoachReport } from '../../services/weeklyCoach';

let mockPath: Awaited<ReturnType<typeof getCapabilityPath>>;
let mockReport: Awaited<ReturnType<typeof getWeeklyCoachReport>>;

jest.mock('../../services/capabilityEngine', () => ({
  getCapabilityPath: jest.fn(async () => mockPath),
}));

jest.mock('../../services/weeklyCoach', () => ({
  getWeeklyCoachReport: jest.fn(async () => mockReport),
}));

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    useFocusEffect: (fn: () => unknown) => {
      require('react').useEffect(fn, []);
    },
  };
});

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

describe('CanDoPathScreen', () => {
  beforeEach(() => {
    mockPath = {
      goals: [
        {
          goalId: 'first-trip-cafe',
          goalTitle: 'Order at a café',
          canDos: [
            {
              canDoId: 'handle_followup',
              title: 'Handle “for here or to go?”',
              statement: 'I can understand the question and answer.',
              lessonId: 'zh-cafe-01',
              lessonTitle: 'Coffee or tea, please',
              goalId: 'first-trip-cafe',
              goalTitle: 'Order at a café',
              modalities: [
                {
                  modality: 'listening',
                  level: 'recognised',
                  evidenceCount: 1,
                  lastAttemptAt: '2026-12-20T10:00:00.000Z',
                  lastSessionId: 's1',
                  receipt: 'Catch the follow-up: correct on the first listen.',
                },
                {
                  modality: 'speaking',
                  level: 'with_support',
                  evidenceCount: 1,
                  lastAttemptAt: '2026-12-20T10:01:00.000Z',
                  lastSessionId: 's1',
                  receipt: 'Say it: to go: completed with support.',
                },
              ],
            },
          ],
        },
      ],
      totals: {
        canDos: 11,
        evidencedModalities: 2,
        independentModalities: 0,
        maintainedModalities: 0,
        totalModalities: 14,
      },
    };
    mockReport = {
      startDate: '2026-12-14',
      endDate: '2026-12-20',
      completedSessions: 1,
      lessonAttempts: 4,
      newIndependentCanDos: [],
      independentCanDosThisWeek: [],
      needsAttention: [
        {
          canDoId: 'handle_followup',
          title: 'Handle “for here or to go?”',
          modality: 'speaking',
          level: 'with_support',
          lastAttemptAt: '2026-12-20T10:01:00.000Z',
        },
      ],
      dueReviewCount: 0,
      nextAction: {
        kind: 'lesson',
        title: 'Next mission',
        reason: 'Your chosen goal is next.',
      },
    };
  });

  it('shows modality-separated mastery, evidence receipts, and the weekly coach', async () => {
    const navigation = { goBack: jest.fn(), navigate: jest.fn() };
    const screen = await renderWithTheme(
      React.createElement(CanDoPathScreen, {
        navigation: navigation as never,
        route: { key: 'CanDoPath', name: 'CanDoPath', params: undefined } as never,
      })
    );

    await screen.findByText('progress.title');
    expect(screen.getByText('progress.subtitle')).toBeTruthy();
    expect(screen.getByText('2/14')).toBeTruthy();
    expect(screen.getByText('Handle “for here or to go?”')).toBeTruthy();
    expect(screen.getByText('progress.modality.listening')).toBeTruthy();
    expect(screen.getByText('progress.modality.speaking')).toBeTruthy();
    expect(screen.getByText('progress.level.recognised')).toBeTruthy();
    expect(screen.getByText('progress.level.with_support')).toBeTruthy();
    expect(screen.getByText('Catch the follow-up: correct on the first listen.')).toBeTruthy();
    expect(screen.getByText('coach.eyebrow')).toBeTruthy();
    expect(screen.getByText('coach.activity:1,4')).toBeTruthy();
    expect(screen.getByText('coach.noNewIndependent')).toBeTruthy();
    expect(screen.getByText('coach.needsAttention')).toBeTruthy();
    expect(screen.getByText('Next mission')).toBeTruthy();
    expect(getCapabilityPath).toHaveBeenCalled();
    expect(getWeeklyCoachReport).toHaveBeenCalled();

    await fireEvent.press(screen.getByText('progress.scenarioCta'));
    expect(navigation.navigate).toHaveBeenCalledWith('Scenario', {
      scenarioId: 'cafe-no-tea',
    });
  });
});
