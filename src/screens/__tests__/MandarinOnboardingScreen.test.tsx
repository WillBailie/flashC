import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { renderWithTheme } from '../../testHelpers/render';
import MandarinOnboardingScreen from '../../screens/MandarinOnboardingScreen';
import { getLearnerProfile, saveLearnerProfile } from '../../storage/database';

jest.mock('../../storage/database', () => ({
  getLearnerProfile: jest.fn(),
  saveLearnerProfile: jest.fn(),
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

const mockedGetProfile = jest.mocked(getLearnerProfile);
const mockedSaveProfile = jest.mocked(saveLearnerProfile);

function makeNavigation() {
  return {
    setOptions: jest.fn(),
    goBack: jest.fn(),
    canGoBack: jest.fn(() => true),
    replace: jest.fn(),
  };
}

describe('MandarinOnboardingScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetProfile.mockResolvedValue(null);
    mockedSaveProfile.mockResolvedValue({
      id: 1,
      language: 'zh-CN',
      goalId: 'first-trip-cafe',
      comfortLevel: 'some',
      dailyMinutes: 15,
      onboardedAt: '2026-12-20T10:00:00.000Z',
      updatedAt: '2026-12-20T10:00:00.000Z',
    });
  });

  it('walks through the plan choices and saves the learner profile', async () => {
    const navigation = makeNavigation();
    const screen = await renderWithTheme(
      React.createElement(MandarinOnboardingScreen, {
        navigation: navigation as never,
        route: { key: 'MandarinOnboarding', name: 'MandarinOnboarding', params: {} } as never,
      })
    );

    await screen.findByText('onboarding.welcomeTitle');
    await fireEvent.press(screen.getByText('onboarding.welcomeCta'));
    await screen.findByText('onboarding.goalTitle');
    await fireEvent.press(screen.getByText('Meet someone new'));
    await fireEvent.press(screen.getByText('onboarding.continue'));
    await screen.findByText('onboarding.comfortTitle');
    await fireEvent.press(screen.getByText('onboarding.comfortSomeTitle'));
    await fireEvent.press(screen.getByText('onboarding.continue'));

    await screen.findByText('onboarding.timeTitle');
    await fireEvent.press(screen.getByText('onboarding.time15Title'));
    await fireEvent.press(screen.getByText('onboarding.continue'));

    await screen.findByText('onboarding.readyTitle');
    expect(screen.getByText('onboarding.comfortSomeTitle')).toBeTruthy();
    expect(screen.getByText('Meet someone new')).toBeTruthy();
    await fireEvent.press(screen.getByText('onboarding.startCta'));

    await waitFor(() => {
      expect(mockedSaveProfile).toHaveBeenCalledWith({
        language: 'zh-CN',
        goalId: 'introductions',
        comfortLevel: 'some',
        dailyMinutes: 15,
      });
      expect(navigation.goBack).toHaveBeenCalled();
    });
  });

  it('prefills an existing plan and offers the update label', async () => {
    mockedGetProfile.mockResolvedValue({
      id: 1,
      language: 'zh-CN',
      goalId: 'first-trip-cafe',
      comfortLevel: 'confident',
      dailyMinutes: 10,
      onboardedAt: '2026-12-19T10:00:00.000Z',
      updatedAt: '2026-12-19T10:00:00.000Z',
    });
    const navigation = makeNavigation();
    const screen = await renderWithTheme(
      React.createElement(MandarinOnboardingScreen, {
        navigation: navigation as never,
        route: { key: 'MandarinOnboarding', name: 'MandarinOnboarding', params: { edit: true } } as never,
      })
    );

    await screen.findByText('onboarding.welcomeTitle');
    await fireEvent.press(screen.getByText('onboarding.welcomeCta'));
    expect(screen.getByText('onboarding.goalTitle')).toBeTruthy();
    await fireEvent.press(screen.getByText('onboarding.continue'));
    expect(screen.getByText('onboarding.comfortTitle')).toBeTruthy();
    expect(screen.getByText('onboarding.comfortConfidentTitle')).toBeTruthy();
    expect(screen.getByText('onboarding.editHeader')).toBeTruthy();
  });
});
