import { ScenarioMission, ScenarioProvenance } from '../content/mandarin';
import { DEFAULT_DEEPSEEK_MODEL, callDeepSeek } from '../utils/ai';
import { getAiEnabled, getApiKey } from '../utils/settings';

export const SCENARIO_AI_MODEL = DEFAULT_DEEPSEEK_MODEL;
export const SCENARIO_AI_VALIDATION = 'scenario-framing-v1';

export interface ScenarioFraming {
  title: string;
  subtitle: string;
  setting: string;
  partnerName: string;
  partnerRole: string;
}

export type ScenarioVariationReason =
  | 'disabled'
  | 'missing_key'
  | 'unavailable'
  | 'invalid_response';

export interface ScenarioVariationResult {
  variation: ScenarioFraming | null;
  source: 'ai' | 'curated';
  reason: ScenarioVariationReason | null;
  model?: string;
  generatedAt?: string;
  validation?: string;
}

const FIELD_LIMITS: Record<keyof ScenarioFraming, number> = {
  title: 80,
  subtitle: 180,
  setting: 280,
  partnerName: 40,
  partnerRole: 40,
};

/**
 * Only this closed set of framing fields crosses from generated text to the
 * app. The Mandarin lines, accepted replies, grading and evidence never do.
 */
export function parseScenarioVariation(raw: string): ScenarioFraming | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  const result = {} as ScenarioFraming;
  for (const key of Object.keys(FIELD_LIMITS) as (keyof ScenarioFraming)[]) {
    const value = record[key];
    if (typeof value !== 'string') return null;
    const normalized = value.replace(/\s+/g, ' ').trim();
    if (normalized.length === 0 || normalized.length > FIELD_LIMITS[key]) return null;
    result[key] = normalized;
  }
  return result;
}

export function buildScenarioVariationPrompt(scenario: ScenarioMission): {
  system: string;
  user: string;
} {
  return {
    system:
      'You write safe, compact roleplay framing variations for a Mandarin learning app. You never write or change Mandarin lines, accepted replies, grading, evidence, or can-do statements. Return only valid JSON.',
    user: [
      'Rewrap the following curated scenario with a fresh, ordinary real-world context.',
      'Keep the same goal, level, and partner relationship warmth. Do not add new dialogue or language tasks.',
      `Base title: ${scenario.title}`,
      `Base subtitle: ${scenario.subtitle}`,
      `Base setting: ${scenario.setting}`,
      `Base partner: ${scenario.partnerName} (${scenario.partnerRole})`,
      'Return exactly {"title":"...","subtitle":"...","setting":"...","partnerName":"...","partnerRole":"..."}.',
      'Limits: title <= 80 chars, subtitle <= 180, setting <= 280, partnerName <= 40, partnerRole <= 40.',
    ].join('\n'),
  };
}

export function applyScenarioVariation(
  scenario: ScenarioMission,
  result: ScenarioVariationResult
): ScenarioMission {
  if (!result.variation) return scenario;
  const provenance: ScenarioProvenance = {
    source: 'ai',
    provider: 'DeepSeek',
    model: result.model ?? SCENARIO_AI_MODEL,
    generatedAt: result.generatedAt,
    validation: result.validation ?? SCENARIO_AI_VALIDATION,
  };
  return { ...scenario, ...result.variation, provenance };
}

export async function getScenarioVariation(
  scenario: ScenarioMission
): Promise<ScenarioVariationResult> {
  try {
    if (!(await getAiEnabled())) {
      return { variation: null, source: 'curated', reason: 'disabled' };
    }
    const apiKey = (await getApiKey()).trim();
    if (!apiKey) {
      return { variation: null, source: 'curated', reason: 'missing_key' };
    }
    const { system, user } = buildScenarioVariationPrompt(scenario);
    const raw = await callDeepSeek(apiKey, system, user, {
      model: SCENARIO_AI_MODEL,
      maxTokens: 220,
      temperature: 0.8,
    });
    if (!raw) {
      return { variation: null, source: 'curated', reason: 'unavailable' };
    }
    const variation = parseScenarioVariation(raw);
    if (!variation) {
      return { variation: null, source: 'curated', reason: 'invalid_response' };
    }
    return {
      variation,
      source: 'ai',
      reason: null,
      model: SCENARIO_AI_MODEL,
      generatedAt: new Date().toISOString(),
      validation: SCENARIO_AI_VALIDATION,
    };
  } catch {
    return { variation: null, source: 'curated', reason: 'unavailable' };
  }
}
