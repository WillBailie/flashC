import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { renderWithTheme } from '../../testHelpers/render';
import ReturnCheckScreen from '../../screens/ReturnCheckScreen';
import { recordLessonAttempt } from '../../storage/database';
import { getCapabilityPath } from '../../services/capabilityEngine';

jest.mock('expo-audio', () => ({
  RecordingPresets: { HIGH_QUALITY: {} },
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setAudioModeAsync: jest.fn(async () => undefined),
  useAudioPlayer: jest.fn(() => ({
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(async () => undefined),
  })),
  useAudioPlayerStatus: jest.fn(() => ({
    playing: false,
    currentTime: 0,
    duration: 2,
    didJustFinish: false,
    isLoaded: true,
  })),
  useAudioRecorder: jest.fn(() => ({
    prepareToRecordAsync: jest.fn(async () => undefined),
    record: jest.fn(),
    stop: jest.fn(async () => undefined),
    uri: null,
  })),
}));

jest.mock('../../storage/database', () => ({ recordLessonAttempt: jest.fn() }));
jest.mock('../../services/capabilityEngine', () => ({
  getCapabilityPath: jest.fn(),
}));

jest.mock('../../i18n/TranslationContext', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    language: 'en',
    setLanguage: jest.fn(),
    availableLanguages: [],
  }),
}));

jest.mock('../../utils/animation', () => ({
  useReduceMotion: () => true,
  SPRING_CONFIG: {},
}));

const mockedRecordAttempt = jest.mocked(recordLessonAttempt);
const mockedGetCapabilityPath = jest.mocked(getCapabilityPath);

function capabilityResult(canDoId: string, modality: 'writing' | 'speaking') {
  return {
    goals: [
      {
        canDos: [
          {
            canDoId,
            modalities: [{ modality, level: 'maintained' }],
          },
        ],
      },
    ],
  };
}

function renderReturn(params: {
  lessonId: string;
  stepId: string;
  canDoId: string;
  modality: 'writing' | 'speaking';
}) {
  const navigation = { goBack: jest.fn() };
  return renderWithTheme(
    React.createElement(ReturnCheckScreen, {
      navigation: navigation as never,
      route: { key: 'ReturnCheck', name: 'ReturnCheck', params } as never,
    })
  );
}

describe('ReturnCheckScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedRecordAttempt.mockResolvedValue(undefined);
  });

  it('builds the phrase again in a new scenario and records independent evidence', async () => {
    mockedGetCapabilityPath.mockResolvedValue(
      capabilityResult('order_drink', 'writing') as never
    );
    const screen = await renderReturn({
      lessonId: 'zh-cafe-01',
      stepId: 'build_tea',
      canDoId: 'order_drink',
      modality: 'writing',
    });

    await screen.findByText('returnCheck.eyebrow');
    expect(screen.getByText('Order a drink')).toBeTruthy();
    expect(screen.getByText('You are at a station kiosk before a train. You would like a cup of tea.')).toBeTruthy();
    for (const token of ['我', '要', '一', '杯', '茶', '。']) {
      await fireEvent.press(screen.getByText(token));
    }
    await fireEvent.press(screen.getByText('lesson.check'));
    expect(screen.getByText('lesson.buildCorrectTitle')).toBeTruthy();
    await fireEvent.press(screen.getByText('returnCheck.complete'));

    await waitFor(() => {
      expect(mockedRecordAttempt).toHaveBeenCalledWith(
        expect.objectContaining({
          lessonId: 'zh-cafe-01',
          stepId: 'build_tea',
          correct: true,
          usedSupport: false,
          itemKey: 'order_tea',
        })
      );
    });
    expect(await screen.findByText('returnCheck.doneTitle')).toBeTruthy();
    expect(screen.getByText('progress.level.maintained')).toBeTruthy();
  });

  it('records the speaking self-check against the return step', async () => {
    mockedGetCapabilityPath.mockResolvedValue(
      capabilityResult('handle_followup', 'speaking') as never
    );
    const screen = await renderReturn({
      lessonId: 'zh-cafe-01',
      stepId: 'speak_to_go',
      canDoId: 'handle_followup',
      modality: 'speaking',
    });

    await screen.findByText('returnCheck.eyebrow');
    expect(screen.getByText('At another café, the worker asks: 您在这儿喝还是带走？ You want your drink to go.')).toBeTruthy();
    await fireEvent.press(screen.getByText('lesson.selfCheckIndependent'));
    expect(screen.getByText('speechFeedback.beta')).toBeTruthy();
    expect(screen.getByText('speechFeedback.disclaimer')).toBeTruthy();
    await fireEvent.press(screen.getByText('returnCheck.complete'));

    await waitFor(() => {
      expect(mockedRecordAttempt).toHaveBeenCalledWith(
        expect.objectContaining({
          lessonId: 'zh-cafe-01',
          stepId: 'speak_to_go',
          correct: true,
          usedSupport: false,
          itemKey: 'to_go',
        })
      );
    });
  });
});
