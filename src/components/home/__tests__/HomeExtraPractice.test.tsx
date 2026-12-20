import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { renderWithTheme } from '../../../testHelpers/render';
import { HomeExtraPractice } from '../HomeExtraPractice';
import { MandarinStretch } from '../../../services/mandarinPlan';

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

const stretch: MandarinStretch = {
  goalId: 'first-trip-cafe',
  goalTitle: 'Order at a café',
  lessonId: 'zh-cafe-01',
  phraseKey: 'dialogue_here_or_to_go',
  hanzi: '您在这儿喝还是带走？',
  pinyin: 'Nín zài zhèr hē háishì dài zǒu?',
  english: 'For here or to go?',
  audioKey: 'dialogue_here_or_to_go',
};

const scenario = { id: 'cafe-no-tea', title: 'No tea today' };

describe('HomeExtraPractice', () => {
  it('shows the Daily stretch with its real phrase, goal and audio control', async () => {
    const onOpenScenario = jest.fn();
    const screen = await renderWithTheme(
      <HomeExtraPractice
        stretch={stretch}
        scenario={scenario}
        onOpenScenario={onOpenScenario}
      />
    );

    expect(screen.getByText('home.aLittleExtra')).toBeTruthy();
    expect(screen.getByText('home.optional')).toBeTruthy();
    expect(screen.getByText('today.stretchTitle')).toBeTruthy();
    expect(screen.getByText('Order at a café')).toBeTruthy();
    expect(screen.getByText('您在这儿喝还是带走？')).toBeTruthy();
    expect(screen.getByText('Nín zài zhèr hē háishì dài zǒu?')).toBeTruthy();
    expect(screen.getByText('For here or to go?')).toBeTruthy();
    expect(screen.getByLabelText('您在这儿喝还是带走？')).toBeTruthy();
  });

  it('opens the actual scenario and never hardcodes a turn count', async () => {
    const onOpenScenario = jest.fn();
    const screen = await renderWithTheme(
      <HomeExtraPractice
        stretch={stretch}
        scenario={scenario}
        onOpenScenario={onOpenScenario}
      />
    );

    expect(screen.getByText('No tea today')).toBeTruthy();
    expect(screen.getByText('today.tryScenario')).toBeTruthy();
    expect(screen.queryByText(/turns/)).toBeNull();
    await fireEvent.press(screen.getByText('No tea today'));
    expect(onOpenScenario).toHaveBeenCalledWith('cafe-no-tea');
  });

  it('renders only the stretch when no scenario matches the goal', async () => {
    const screen = await renderWithTheme(
      <HomeExtraPractice stretch={stretch} scenario={null} onOpenScenario={jest.fn()} />
    );

    expect(screen.getByText('today.stretchTitle')).toBeTruthy();
    expect(screen.queryByText('today.tryScenario')).toBeNull();
  });

  it('renders no empty section heading when there is neither stretch nor scenario', async () => {
    const screen = await renderWithTheme(
      <HomeExtraPractice stretch={null} scenario={null} />
    );

    expect(screen.queryByText('home.aLittleExtra')).toBeNull();
    expect(screen.queryByText('today.stretchTitle')).toBeNull();
  });
});
