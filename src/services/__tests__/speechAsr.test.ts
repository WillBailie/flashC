import { getAiEnabled, getApiKey, getSpeechUploadsEnabled } from '../../utils/settings';
import {
  DEEPSEEK_ASR_URL,
  SPEECH_UPLOAD_MAX_BYTES,
  SpeechTranscriptionError,
  requestSpeechTranscription,
  transcribeSpeech,
} from '../speechAsr';

jest.mock('../../utils/settings', () => ({
  getAiEnabled: jest.fn(),
  getSpeechUploadsEnabled: jest.fn(),
  getApiKey: jest.fn(),
}));

const mockFetch = jest.fn();
global.fetch = mockFetch as unknown as typeof fetch;

const mockedGetAiEnabled = jest.mocked(getAiEnabled);
const mockedGetSpeechUploadsEnabled = jest.mocked(getSpeechUploadsEnabled);
const mockedGetApiKey = jest.mocked(getApiKey);

function okResponse(data: unknown = {
  request_id: 'req-123',
  text: '带走，谢谢',
  duration_ms: 1200,
}) {
  return { ok: true, status: 200, json: async () => data };
}

describe('DeepSeek Speech-to-Text client', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetAiEnabled.mockResolvedValue(true);
    mockedGetSpeechUploadsEnabled.mockResolvedValue(true);
    mockedGetApiKey.mockResolvedValue('test-key');
    mockFetch.mockResolvedValue(okResponse());
  });

  test('posts multipart audio to the ASR endpoint and returns transcript metadata', async () => {
    const result = await transcribeSpeech({ uri: 'file:///cache/voice.wav', apiKey: 'k' });
    expect(result).toEqual({
      text: '带走，谢谢',
      durationMs: 1200,
      requestId: 'req-123',
      provider: 'deepseek-asr',
    });
    expect(mockFetch).toHaveBeenCalledWith(
      DEEPSEEK_ASR_URL,
      expect.objectContaining({
        method: 'POST',
        headers: { Authorization: 'Bearer k' },
        body: expect.any(FormData),
      })
    );
  });

  test('maps HTTP, malformed and timeout failures to typed errors', async () => {
    mockFetch.mockResolvedValueOnce({ ok: false, status: 429, json: async () => ({}) });
    await expect(
      transcribeSpeech({ uri: 'file:///cache/voice.wav', apiKey: 'k' })
    ).rejects.toMatchObject({ code: 'http', status: 429 });

    mockFetch.mockResolvedValueOnce(okResponse({ request_id: 'x', duration_ms: 10 }));
    await expect(
      transcribeSpeech({ uri: 'file:///cache/voice.wav', apiKey: 'k' })
    ).rejects.toMatchObject({ code: 'invalid_response' });

    mockFetch.mockImplementationOnce(
      (_url: string, options: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          options.signal.addEventListener('abort', () =>
            reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
          );
        })
    );
    await expect(
      transcribeSpeech({
        uri: 'file:///cache/voice.wav',
        apiKey: 'k',
        timeoutMs: 5,
      })
    ).rejects.toMatchObject({ code: 'timeout' });
  });

  test('separate consent, AI switches, key and limits gate the network call', async () => {
    mockedGetSpeechUploadsEnabled.mockResolvedValueOnce(false);
    await expect(
      requestSpeechTranscription({ uri: 'file:///a.wav', durationSeconds: 2, sizeBytes: 1000 })
    ).rejects.toMatchObject({ code: 'consent_required' });
    expect(mockFetch).not.toHaveBeenCalled();

    await expect(
      requestSpeechTranscription({ uri: 'file:///a.wav', durationSeconds: 121, sizeBytes: 1000 })
    ).rejects.toMatchObject({ code: 'too_long' });
    await expect(
      requestSpeechTranscription({
        uri: 'file:///a.wav',
        durationSeconds: 2,
        sizeBytes: SPEECH_UPLOAD_MAX_BYTES + 1,
      })
    ).rejects.toMatchObject({ code: 'too_large' });
    expect(mockFetch).not.toHaveBeenCalled();

    mockedGetAiEnabled.mockResolvedValueOnce(false);
    await expect(
      requestSpeechTranscription({ uri: 'file:///a.wav', durationSeconds: 2, sizeBytes: 1000 })
    ).rejects.toBeInstanceOf(SpeechTranscriptionError);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  test('a fully allowed request uses the network with the configured key', async () => {
    const result = await requestSpeechTranscription({
      uri: 'file:///cache/voice.wav',
      durationSeconds: 1.2,
      sizeBytes: 10000,
    });
    expect(result.text).toBe('带走，谢谢');
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});
