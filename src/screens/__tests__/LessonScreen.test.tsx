import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { renderWithTheme } from '../../testHelpers/render';
import LessonScreen from '../../screens/LessonScreen';
import { getLearnerProfile, recordLessonAttempt, startLessonSession } from '../../storage/database';
import { completeMandarinLesson } from '../../services/mandarinPack';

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

jest.mock('../../storage/database', () => ({
  getLearnerProfile: jest.fn(),
  startLessonSession: jest.fn().mockResolvedValue(undefined),
  recordLessonAttempt: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../services/mandarinPack', () => ({
  completeMandarinLesson: jest.fn(),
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
const mockedStartSession = jest.mocked(startLessonSession);
const mockedRecordAttempt = jest.mocked(recordLessonAttempt);
const mockedComplete = jest.mocked(completeMandarinLesson);

function renderLesson(params: { lessonId?: string; quick?: boolean } = { lessonId: 'zh-cafe-01' }) {
  const navigation = { setOptions: jest.fn(), goBack: jest.fn() };
  return renderWithTheme(
    React.createElement(LessonScreen, {
      navigation: navigation as never,
      route: {
        key: 'Lesson',
        name: 'Lesson',
        params,
      } as never,
    })
  );
}

describe('LessonScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetProfile.mockResolvedValue({
      id: 1,
      language: 'zh-CN',
      goalId: 'first-trip-cafe',
      comfortLevel: 'new',
      dailyMinutes: 10,
      onboardedAt: '2026-12-20T10:00:00.000Z',
      updatedAt: '2026-12-20T10:00:00.000Z',
    });
    mockedStartSession.mockResolvedValue(undefined);
    mockedRecordAttempt.mockResolvedValue(undefined);
    mockedComplete.mockResolvedValue({
      outcomes: [
        {
          canDoId: 'order_drink',
          title: 'Order a drink',
          statement: 'I can use 我要一杯… to order a drink.',
          status: 'independent',
          evidence: 'Built 我要一杯茶。 on the first try.',
        },
        {
          canDoId: 'ask_price',
          title: 'Ask the price',
          statement: 'I can ask 多少钱？ when I need the price.',
          status: 'independent',
          evidence: 'Built 多少钱？ on the first try.',
        },
        {
          canDoId: 'handle_followup',
          title: 'Handle “for here or to go?”',
          statement: 'I can understand the question and answer 带走，谢谢。',
          status: 'independent',
          evidence: 'Caught the café follow-up on the first listen. · Said 带走，谢谢。 on my own.',
        },
      ],
      outcome: 'independent',
      scheduledCount: 6,
    });
  });

  it('starts the 10-minute Mandarin path and advances to the dialogue', async () => {
    const screen = await renderLesson();

    await screen.findByText('Your first café mission');
    expect(mockedStartSession).toHaveBeenCalledWith(
      expect.objectContaining({
        lessonId: 'zh-cafe-01',
        stepsTotal: 7,
      })
    );
    expect(screen.getByText('lesson.stepProgress:1,7')).toBeTruthy();

    await fireEvent.press(screen.getByText('lesson.continue'));
    await screen.findByText('A café exchange');
    expect(screen.getByText('您好，您要点什么？')).toBeTruthy();
    expect(screen.getByText('lesson.stepProgress:2,7')).toBeTruthy();
  });

  it('shows the five-step mission for a five-minute plan', async () => {
    mockedGetProfile.mockResolvedValue({
      id: 1,
      language: 'zh-CN',
      goalId: 'first-trip-cafe',
      comfortLevel: 'new',
      dailyMinutes: 5,
      onboardedAt: '2026-12-20T10:00:00.000Z',
      updatedAt: '2026-12-20T10:00:00.000Z',
    });
    const screen = await renderLesson();
    await screen.findByText('Your first café mission');
    // mission, dialogue, notice, build_tea, choose_here_or_to_go, speak_to_go = 6
    await waitFor(() => {
      expect(screen.getByText('lesson.stepProgress:1,6')).toBeTruthy();
    });
    expect(mockedStartSession).toHaveBeenCalledWith(
      expect.objectContaining({ stepsTotal: 6 })
    );
  });

  it('uses the five-minute path when launched as a busy-day fallback', async () => {
    mockedGetProfile.mockResolvedValue({
      id: 1,
      language: 'zh-CN',
      goalId: 'first-trip-cafe',
      comfortLevel: 'new',
      dailyMinutes: 15,
      onboardedAt: '2026-12-20T10:00:00.000Z',
      updatedAt: '2026-12-20T10:00:00.000Z',
    });
    const screen = await renderLesson({ lessonId: 'zh-cafe-01', quick: true });
    await screen.findByText('Your first café mission');
    await waitFor(() => {
      expect(screen.getByText('lesson.stepProgress:1,6')).toBeTruthy();
    });
    expect(mockedStartSession).toHaveBeenCalledWith(
      expect.objectContaining({ lessonId: 'zh-cafe-01', stepsTotal: 6 })
    );
  });

  it('renders a different goal lesson with its own dialogue role', async () => {
    const screen = await renderLesson({ lessonId: 'zh-intro-01' });
    await screen.findByText('lesson.header:Nice to meet you');
    expect(screen.getByText('Your first conversation')).toBeTruthy();
    await fireEvent.press(screen.getByText('lesson.continue'));
    await screen.findByText('A new hello');
    expect(screen.getAllByText('lesson.newFriend').length).toBeGreaterThan(0);
    expect(screen.getByText('你好！你叫什么名字？')).toBeTruthy();
  });

  it('gives one targeted hint when the build order is wrong and keeps retry open', async () => {
    const screen = await renderLesson();
    await screen.findByText('Your first café mission');
    await fireEvent.press(screen.getByText('lesson.continue'));
    await screen.findByText('A café exchange');
    await fireEvent.press(screen.getByText('lesson.continue'));
    await screen.findByText('One pattern, two drinks');
    await fireEvent.press(screen.getByText('lesson.continue'));
    await screen.findByText('Build the order');

    for (const token of ['茶', '我', '要', '一', '杯', '。']) {
      await fireEvent.press(screen.getByText(token));
    }
    await fireEvent.press(screen.getByText('lesson.check'));
    expect(screen.getByText('lesson.buildHint.word_order')).toBeTruthy();
    expect(screen.getByText('lesson.keepBuilding')).toBeTruthy();
  });

  it('accepts a typed sentence with keyboard punctuation and records the typed format', async () => {
    const screen = await renderLesson();
    await screen.findByText('Your first café mission');
    await fireEvent.press(screen.getByText('lesson.continue'));
    await screen.findByText('A café exchange');
    await fireEvent.press(screen.getByText('lesson.continue'));
    await screen.findByText('One pattern, two drinks');
    await fireEvent.press(screen.getByText('lesson.continue'));
    await screen.findByText('Build the order');

    await fireEvent.press(screen.getByText('lesson.format.typed'));
    const input = screen.getByPlaceholderText('lesson.typedPlaceholder');
    await fireEvent.changeText(input, ' 我要一杯茶. ');
    await fireEvent.press(screen.getByText('lesson.check'));
    expect(screen.getByText('lesson.buildCorrectTitle')).toBeTruthy();
    await fireEvent.press(screen.getByText('lesson.continue'));
    await waitFor(() => {
      expect(mockedRecordAttempt).toHaveBeenCalledWith(
        expect.objectContaining({
          stepId: 'build_tea',
          format: 'typed',
          correct: true,
          usedSupport: false,
        })
      );
    });
  });

  it('fills the cloze blank and records the cloze format', async () => {
    const screen = await renderLesson();
    await screen.findByText('Your first café mission');
    await fireEvent.press(screen.getByText('lesson.continue'));
    await screen.findByText('A café exchange');
    await fireEvent.press(screen.getByText('lesson.continue'));
    await screen.findByText('One pattern, two drinks');
    await fireEvent.press(screen.getByText('lesson.continue'));
    await screen.findByText('Build the order');

    await fireEvent.press(screen.getByText('lesson.format.cloze'));
    const input = screen.getByPlaceholderText('lesson.clozePlaceholder');
    await fireEvent.changeText(input, '茶');
    await fireEvent.press(screen.getByText('lesson.check'));
    expect(screen.getByText('lesson.buildCorrectTitle')).toBeTruthy();
    await fireEvent.press(screen.getByText('lesson.continue'));
    await waitFor(() => {
      expect(mockedRecordAttempt).toHaveBeenCalledWith(
        expect.objectContaining({
          stepId: 'build_tea',
          format: 'cloze',
          correct: true,
          usedSupport: false,
        })
      );
    });
  });

  it('completes the full 10-minute path with first-try evidence and a proof', async () => {
    const screen = await renderLesson();
    await screen.findByText('Your first café mission');

    await fireEvent.press(screen.getByText('lesson.continue'));
    await screen.findByText('A café exchange');
    await fireEvent.press(screen.getByText('lesson.continue'));
    await screen.findByText('One pattern, two drinks');
    await fireEvent.press(screen.getByText('lesson.continue'));
    await screen.findByText('Build the order');

    for (const token of ['我', '要', '一', '杯', '茶', '。']) {
      await fireEvent.press(screen.getByText(token));
    }
    await fireEvent.press(screen.getByText('lesson.check'));
    expect(screen.getByText('lesson.buildCorrectTitle')).toBeTruthy();

    await fireEvent.press(screen.getByText('lesson.continue'));
    await screen.findByText('Ask the price');
    expect(screen.getByText('lesson.stepProgress:5,7')).toBeTruthy();

    for (const token of ['多少', '钱', '？']) {
      await fireEvent.press(screen.getByText(token));
    }
    await fireEvent.press(screen.getByText('lesson.check'));
    await fireEvent.press(screen.getByText('lesson.continue'));

    await screen.findByText('Catch the follow-up');
    await fireEvent.press(screen.getByText('For here or to go?'));
    await fireEvent.press(screen.getByText('lesson.continue'));

    await screen.findByText('Say it: to go');
    await fireEvent.press(screen.getByText('lesson.selfCheckIndependent'));
    await fireEvent.press(screen.getByText('lesson.finish'));

    await screen.findByText('lesson.proofTitleIndependent');
    expect(mockedRecordAttempt).toHaveBeenCalledTimes(4);
    expect(mockedRecordAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        stepId: 'build_tea',
        correct: true,
        usedSupport: false,
      })
    );
    expect(mockedRecordAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        stepId: 'speak_to_go',
        correct: true,
        usedSupport: false,
      })
    );
    expect(mockedComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        lessonId: 'zh-cafe-01',
        dailyMinutes: 10,
        results: expect.objectContaining({
          build_tea: expect.objectContaining({ usedSupport: false }),
          choose_here_or_to_go: expect.objectContaining({ usedSupport: false }),
          speak_to_go: expect.objectContaining({ usedSupport: false }),
        }),
      })
    );
    expect(screen.getAllByText('lesson.onYourOwn')).toHaveLength(3);
    expect(screen.getByText('lesson.nextTitle:6')).toBeTruthy();
  });
});
