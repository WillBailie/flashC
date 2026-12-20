import { getAiEnabled, getApiKey, getSpeechUploadsEnabled } from '../utils/settings';

export const DEEPSEEK_ASR_URL = 'https://api.deepseek.com/v1/tools/asr';
export const SPEECH_UPLOAD_MAX_BYTES = 8 * 1024 * 1024;
export const SPEECH_UPLOAD_MAX_SECONDS = 120;
export const SPEECH_ASR_TIMEOUT_MS = 45_000;

export type SpeechTranscriptionErrorCode =
  | 'ai_disabled'
  | 'consent_required'
  | 'missing_key'
  | 'too_large'
  | 'too_long'
  | 'http'
  | 'timeout'
  | 'network'
  | 'invalid_response';

export class SpeechTranscriptionError extends Error {
  readonly code: SpeechTranscriptionErrorCode;
  readonly status?: number;

  constructor(
    code: SpeechTranscriptionErrorCode,
    message: string,
    status?: number
  ) {
    super(message);
    this.name = 'SpeechTranscriptionError';
    this.code = code;
    this.status = status;
  }
}

export interface SpeechTranscriptionResult {
  text: string;
  durationMs: number | null;
  requestId: string | null;
  provider: 'deepseek-asr';
}

interface TranscribeOptions {
  uri: string;
  apiKey: string;
  fileName?: string;
  mimeType?: string;
  timeoutMs?: number;
}

/** Raw network call. Callers must already have consent/key and pass a supported WAV. */
export async function transcribeSpeech(
  options: TranscribeOptions
): Promise<SpeechTranscriptionResult> {
  const timeoutMs = options.timeoutMs ?? SPEECH_ASR_TIMEOUT_MS;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const form = new FormData();
    form.append(
      'file',
      {
        uri: options.uri,
        name: options.fileName ?? 'speech.wav',
        type: options.mimeType ?? 'audio/wav',
      } as unknown as Blob
    );

    let response: Response;
    try {
      response = await fetch(DEEPSEEK_ASR_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${options.apiKey}` },
        body: form,
        signal: controller.signal,
      });
    } catch (error) {
      if (
        controller.signal.aborted ||
        (error instanceof Error && error.name === 'AbortError')
      ) {
        throw new SpeechTranscriptionError('timeout', 'Speech recognition timed out.');
      }
      throw new SpeechTranscriptionError('network', 'Speech recognition is unavailable.');
    }

    if (!response.ok) {
      throw new SpeechTranscriptionError(
        'http',
        `Speech recognition failed with HTTP ${response.status}.`,
        response.status
      );
    }

    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new SpeechTranscriptionError(
        'invalid_response',
        'Speech recognition returned unreadable data.'
      );
    }
    if (!data || typeof data !== 'object') {
      throw new SpeechTranscriptionError(
        'invalid_response',
        'Speech recognition returned an unexpected response.'
      );
    }
    const record = data as Record<string, unknown>;
    if (typeof record.text !== 'string') {
      throw new SpeechTranscriptionError(
        'invalid_response',
        'Speech recognition did not return a transcript.'
      );
    }
    return {
      text: record.text.trim(),
      durationMs:
        typeof record.duration_ms === 'number' ? record.duration_ms : null,
      requestId:
        typeof record.request_id === 'string' ? record.request_id : null,
      provider: 'deepseek-asr',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export interface RequestSpeechTranscriptionInput {
  uri: string;
  durationSeconds: number;
  sizeBytes: number;
}

/**
 * Consent is deliberately checked here as well as in the UI: generic AI being
 * enabled never grants permission to upload a voice recording.
 */
export async function requestSpeechTranscription(
  input: RequestSpeechTranscriptionInput
): Promise<SpeechTranscriptionResult> {
  if (!(await getAiEnabled())) {
    throw new SpeechTranscriptionError(
      'ai_disabled',
      'AI is turned off.'
    );
  }
  if (!(await getSpeechUploadsEnabled())) {
    throw new SpeechTranscriptionError(
      'consent_required',
      'Voice uploads are not enabled.'
    );
  }
  const apiKey = (await getApiKey()).trim();
  if (!apiKey) {
    throw new SpeechTranscriptionError('missing_key', 'No AI key is set.');
  }
  if (input.durationSeconds > SPEECH_UPLOAD_MAX_SECONDS) {
    throw new SpeechTranscriptionError(
      'too_long',
      'Voice recordings longer than 120 seconds cannot be sent.'
    );
  }
  if (input.sizeBytes > SPEECH_UPLOAD_MAX_BYTES) {
    throw new SpeechTranscriptionError(
      'too_large',
      'Voice recordings larger than 8 MiB cannot be sent.'
    );
  }
  return transcribeSpeech({ uri: input.uri, apiKey });
}
