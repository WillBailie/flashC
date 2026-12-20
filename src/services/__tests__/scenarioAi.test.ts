import { getMandarinScenario } from '../../content/mandarin';
import { callDeepSeek } from '../../utils/ai';
import { getAiEnabled, getApiKey } from '../../utils/settings';
import { buildScenarioAttemptDraft } from '../scenarioEngine';
import {
  SCENARIO_AI_MODEL,
  applyScenarioVariation,
  buildScenarioVariationPrompt,
  getScenarioVariation,
  parseScenarioVariation,
} from '../scenarioAi';

jest.mock('../../utils/ai', () => ({
  ...jest.requireActual('../../utils/ai'),
  callDeepSeek: jest.fn(),
}));
jest.mock('../../utils/settings', () => ({
  getAiEnabled: jest.fn(),
  getApiKey: jest.fn(),
}));

const mockedCallDeepSeek = jest.mocked(callDeepSeek);
const mockedGetAiEnabled = jest.mocked(getAiEnabled);
const mockedGetApiKey = jest.mocked(getApiKey);
const cafe = getMandarinScenario('cafe-no-tea')!;

const validRaw = JSON.stringify({
  title: 'A train-side coffee',
  subtitle: 'Order at a kiosk before boarding.',
  setting: 'A small kiosk on platform two, with a coffee machine humming.',
  partnerName: 'Mei',
  partnerRole: 'kiosk attendant',
});

describe('bounded scenario AI variation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetAiEnabled.mockResolvedValue(true);
    mockedGetApiKey.mockResolvedValue('test-key');
  });

  test('parses a strict framing JSON object and rejects malformed or oversized replies', () => {
    expect(parseScenarioVariation('```json\n' + validRaw + '\n```')).toEqual({
      title: 'A train-side coffee',
      subtitle: 'Order at a kiosk before boarding.',
      setting: 'A small kiosk on platform two, with a coffee machine humming.',
      partnerName: 'Mei',
      partnerRole: 'kiosk attendant',
    });
    expect(parseScenarioVariation('not json')).toBeNull();
    expect(parseScenarioVariation('{"title":"x"}')).toBeNull();
    expect(
      parseScenarioVariation(
        JSON.stringify({
          title: 'x'.repeat(81),
          subtitle: 's',
          setting: 's',
          partnerName: 'p',
          partnerRole: 'r',
        })
      )
    ).toBeNull();
  });

  test('the prompt and applied variation never expose the curated turns to the model', () => {
    const prompt = buildScenarioVariationPrompt(cafe);
    expect(prompt.user).toContain(cafe.title);
    expect(prompt.user).toContain(cafe.setting);
    expect(prompt.user).not.toContain(cafe.turns[0].partner.hanzi);
    expect(prompt.user).not.toContain(cafe.turns[0].modelAnswer);

    const applied = applyScenarioVariation(cafe, {
      variation: JSON.parse(validRaw),
      source: 'ai',
      reason: null,
      model: SCENARIO_AI_MODEL,
      generatedAt: '2026-12-20T16:45:00.000Z',
      validation: 'scenario-framing-v1',
    });
    expect(applied.title).toBe('A train-side coffee');
    expect(applied.partnerName).toBe('Mei');
    expect(applied.turns).toBe(cafe.turns);
    expect(applied.provenance).toMatchObject({
      source: 'ai',
      provider: 'DeepSeek',
      model: SCENARIO_AI_MODEL,
      validation: 'scenario-framing-v1',
    });
    expect(cafe.title).toBe('No tea today');
    const draft = buildScenarioAttemptDraft(applied, applied.turns[0], {
      correct: true,
      usedSupport: false,
      response: '我要一杯茶。',
    });
    expect(draft.feedback).toContain(
      `[scenario:cafe-no-tea:cafe-order:ai:${SCENARIO_AI_MODEL}]`
    );
    expect(draft.stepId).toBe('build_tea');
    expect(draft.format).toBe('scenario_typed');
  });

  test('uses the AI framing when enabled and falls back to the curated scene when unavailable', async () => {
    mockedCallDeepSeek.mockResolvedValue(validRaw);
    const success = await getScenarioVariation(cafe);
    expect(success).toMatchObject({
      source: 'ai',
      reason: null,
      model: SCENARIO_AI_MODEL,
      validation: 'scenario-framing-v1',
    });
    expect(success.variation?.setting).toContain('platform two');
    expect(mockedCallDeepSeek).toHaveBeenCalledWith(
      'test-key',
      expect.stringContaining('never write or change Mandarin'),
      expect.stringContaining('Base title'),
      expect.objectContaining({ model: SCENARIO_AI_MODEL, maxTokens: 220 })
    );

    mockedCallDeepSeek.mockResolvedValue('{oops');
    await expect(getScenarioVariation(cafe)).resolves.toMatchObject({
      variation: null,
      source: 'curated',
      reason: 'invalid_response',
    });
  });

  test('does not call the network without AI enabled and a key', async () => {
    mockedGetAiEnabled.mockResolvedValue(false);
    await expect(getScenarioVariation(cafe)).resolves.toMatchObject({
      variation: null,
      source: 'curated',
      reason: 'disabled',
    });
    expect(mockedCallDeepSeek).not.toHaveBeenCalled();

    mockedGetAiEnabled.mockResolvedValue(true);
    mockedGetApiKey.mockResolvedValue('   ');
    await expect(getScenarioVariation(cafe)).resolves.toMatchObject({
      variation: null,
      source: 'curated',
      reason: 'missing_key',
    });
    expect(mockedCallDeepSeek).not.toHaveBeenCalled();
  });
});
