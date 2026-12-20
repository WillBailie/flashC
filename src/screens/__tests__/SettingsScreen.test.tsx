import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { renderWithTheme } from '../../testHelpers/render';
import SettingsScreen from '../../screens/SettingsScreen';
import {
  getAiEnabled,
  getSpeechUploadsEnabled,
  setSpeechUploadsEnabled,
} from '../../utils/settings';

jest.mock('../../utils/settings', () => ({
  getThemeMode: jest.fn().mockResolvedValue('system'),
  setThemeMode: jest.fn().mockResolvedValue(undefined),
  getAiEnabled: jest.fn().mockResolvedValue(false),
  setAiEnabled: jest.fn().mockResolvedValue(undefined),
  getSpeechUploadsEnabled: jest.fn().mockResolvedValue(false),
  setSpeechUploadsEnabled: jest.fn().mockResolvedValue(undefined),
  getApiKey: jest.fn().mockResolvedValue(''),
  setApiKey: jest.fn().mockResolvedValue(undefined),
  getDailyLanguage: jest.fn().mockResolvedValue('en'),
  setDailyLanguage: jest.fn().mockResolvedValue(undefined),
  getNotificationsEnabled: jest.fn().mockResolvedValue(false),
  setNotificationsEnabled: jest.fn().mockResolvedValue(undefined),
  getNotificationHour: jest.fn().mockResolvedValue(9),
  setNotificationHour: jest.fn().mockResolvedValue(undefined),
  getNotificationMinute: jest.fn().mockResolvedValue(0),
  setNotificationMinute: jest.fn().mockResolvedValue(undefined),
  getDailyNewCardLimit: jest.fn().mockResolvedValue(10),
  setDailyNewCardLimit: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../utils/notifications', () => ({
  initializeNotificationHandler: jest.fn(),
  requestNotificationPermissions: jest.fn().mockResolvedValue(true),
  scheduleDailyReminder: jest.fn().mockResolvedValue(undefined),
  cancelDailyReminder: jest.fn().mockResolvedValue(undefined),
  NOTIFICATION_ID: 'daily-review-reminder',
}));

jest.mock('../../i18n/TranslationContext', () => ({
  useTranslation: () => ({ t: (key: string) => key, language: 'en', setLanguage: jest.fn(), availableLanguages: ['en', 'zh', 'es'] }),
}));

jest.mock('../../utils/animation', () => ({
  useReduceMotion: () => false,
  SPRING_CONFIG: {},
}));

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    useNavigation: () => ({ navigate: jest.fn() }),
  };
});

describe('SettingsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders without crashing', async () => {
    const { toJSON } = await renderWithTheme(
      React.createElement(SettingsScreen, {})
    );
    await new Promise(r => setTimeout(r, 50));
    expect(toJSON()).toBeTruthy();
  });

  it('keeps voice-upload consent separate from generic AI and off by default', async () => {
    jest.mocked(getAiEnabled).mockResolvedValueOnce(true);
    jest.mocked(getSpeechUploadsEnabled).mockResolvedValueOnce(false);
    const { getByText, getByLabelText } = await renderWithTheme(
      React.createElement(SettingsScreen, {})
    );
    expect(await waitFor(() => getByText('settings.speechUploadsTitle'))).toBeTruthy();
    fireEvent(getByLabelText('settings.speechUploadsTitle'), 'valueChange', true);
    expect(setSpeechUploadsEnabled).toHaveBeenCalledWith(true);
    expect(getSpeechUploadsEnabled).toHaveBeenCalled();
  });
});
