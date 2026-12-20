import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { renderWithTheme } from '../../testHelpers/render';
import ScenarioScreen from '../../screens/ScenarioScreen';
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

const mockedRecordAttempt = jest.mocked(recordLessonAttempt);
const mockedGetCapabilityPath = jest.mocked(getCapabilityPath);

const titles: Record<string, string> = {
  order_drink: 'Order a drink',
  ask_price: 'Ask the price',
  handle_followup: 'Handle for here or to go',
};

function pathWith(
  levels: Record<string, MaybePartialLevels>
): Awaited<ReturnType<typeof getCapabilityPath>> {
  return {
    goals: [
      {
        goalId: 'first-trip-cafe',
        goalTitle: 'Order at a café',
        canDos: Object.entries(levels).map(([canDoId, modalities]) => ({
          canDoId,
          title: titles[canDoId] ?? canDoId,
          modalities: Object.entries(modalities).map(([modality, level]) => ({
            modality,
            level,
          })),
        })),
      },
    ],
  } as never;
}

type MaybePartialLevels = Record<string, string>;
const beforePath = pathWith({
  order_drink: { writing: 'not_started' },
  ask_price: { writing: 'not_started' },
  handle_followup: { listening: 'not_started' },
});
const afterPath = pathWith({
  order_drink: { writing: 'independent' },
  ask_price: { writing: 'independent' },
  handle_followup: { listening: 'recognised' },
});

function renderScenario() {
  const navigation = { goBack: jest.fn() };
  return renderWithTheme(
    React.createElement(ScenarioScreen, {
      navigation: navigation as never,
      route: {
        key: 'Scenario',
        name: 'Scenario',
        params: { scenarioId: 'cafe-no-tea' },
      } as never,
    })
  );
}

describe('ScenarioScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedRecordAttempt.mockResolvedValue(undefined);
    mockedGetCapabilityPath
      .mockResolvedValueOnce(beforePath)
      .mockResolvedValueOnce(afterPath);
  });

  it('plays a typed-then-choice café scenario, counts support on a retry, and shows evidence changes', async () => {
    const screen = await renderScenario();

    expect(await screen.findByText('No tea today')).toBeTruthy();
    expect(screen.getByText('scenario.introBody')).toBeTruthy();
    await fireEvent.press(screen.getByText('scenario.enter'));
    expect(await screen.findByText('scenario.turnProgress:1,4')).toBeTruthy();

    const firstInput = screen.getByPlaceholderText('scenario.typePlaceholder');
    await fireEvent.changeText(firstInput, '我要一杯茶');
    await fireEvent.press(screen.getByText('lesson.check'));
    expect(screen.getByText('scenario.correctTitle')).toBeTruthy();
    await fireEvent.press(screen.getByText('lesson.continue'));
    await waitFor(() => {
      expect(mockedRecordAttempt).toHaveBeenLastCalledWith(
        expect.objectContaining({
          sessionId: expect.stringMatching(/^scenario-cafe-no-tea-/),
          lessonId: 'zh-cafe-01',
          stepId: 'build_tea',
          format: 'scenario_typed',
          correct: true,
          usedSupport: false,
        })
      );
    });

    expect(await screen.findByText('scenario.surprise')).toBeTruthy();
    const surpriseInput = screen.getByPlaceholderText('scenario.typePlaceholder');
    await fireEvent.changeText(surpriseInput, '我要一杯茶。');
    await fireEvent.press(screen.getByText('lesson.check'));
    expect(screen.getByText('lesson.buildHint.word_choice')).toBeTruthy();
    await fireEvent.changeText(surpriseInput, '我要一杯咖啡。');
    await fireEvent.press(screen.getByText('lesson.check'));
    expect(screen.getByText('scenario.correctTitle')).toBeTruthy();
    await fireEvent.press(screen.getByText('lesson.continue'));
    await waitFor(() => {
      expect(mockedRecordAttempt).toHaveBeenLastCalledWith(
        expect.objectContaining({
          stepId: 'build_tea',
          itemKey: 'order_coffee',
          usedSupport: true,
        })
      );
    });

    const priceInput = await screen.findByPlaceholderText('scenario.typePlaceholder');
    await fireEvent.changeText(priceInput, '多少钱？');
    await fireEvent.press(screen.getByText('lesson.check'));
    await fireEvent.press(screen.getByText('lesson.continue'));
    await waitFor(() => {
      expect(mockedRecordAttempt).toHaveBeenLastCalledWith(
        expect.objectContaining({ stepId: 'build_price', usedSupport: false })
      );
    });

    expect(await screen.findByText('scenario.turnProgress:4,4')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('For here or to go?'));
    expect(screen.getByText('scenario.correctTitle')).toBeTruthy();
    await fireEvent.press(screen.getByText('scenario.finish'));

    expect(await screen.findByText('scenario.completeEyebrow')).toBeTruthy();
    expect(screen.getByText('scenario.outcomeSummary:4,3,1')).toBeTruthy();
    expect(screen.getByText('Order a drink')).toBeTruthy();
    expect(screen.getByText('Ask the price')).toBeTruthy();
    expect(
      screen.getAllByText('progress.level.not_started → progress.level.independent').length
    ).toBeGreaterThanOrEqual(1);
    expect(mockedRecordAttempt).toHaveBeenCalledTimes(4);
    expect(mockedGetCapabilityPath).toHaveBeenCalledTimes(2);
  });
});
