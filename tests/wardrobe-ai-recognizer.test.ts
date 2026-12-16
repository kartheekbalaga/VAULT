import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiItemRecognizer, sanitizeRecognitionPayload } from '@/lib/ai/gemini-item-recognizer';

describe('ItemRecognizer (GeminiItemRecognizer)', () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalFlag = process.env.AI_ITEM_RECOGNIZER;

  afterEach(() => {
    process.env.GEMINI_API_KEY = originalKey;
    process.env.AI_ITEM_RECOGNIZER = originalFlag;
    vi.restoreAllMocks();
  });

  it('disables itself cleanly when GEMINI_API_KEY is missing or disabled', async () => {
    delete process.env.GEMINI_API_KEY;
    const recognizer = new GeminiItemRecognizer({ apiKey: '' });
    expect(recognizer.isEnabled()).toBe(false);

    const result = await recognizer.recognize({
      imageBase64: 'ZmFrZQ==',
      mimeType: 'image/webp',
    });
    expect(result).toBeNull();
  });

  it('degrades gracefully to null on API errors or timeouts without throwing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network timeout')));

    const recognizer = new GeminiItemRecognizer({ apiKey: 'test-key-123' });
    expect(recognizer.isEnabled()).toBe(true);

    const result = await recognizer.recognize({
      imageBase64: 'ZmFrZQ==',
      mimeType: 'image/webp',
    });
    expect(result).toBeNull();
  });

  it('sanitizes AI output strictly against approved taxonomy and palette', () => {
    const sanitized = sanitizeRecognitionPayload(
      {
        categorySlug: 'clothing',
        primaryColor: 'Navy',
        secondaryColor: 'InvalidNeon',
        pattern: 'Striped',
        occasions: ['Office', 'UnknownOccasion', 'Date'],
      },
      'gemini',
    );

    expect(sanitized).toEqual({
      categorySlug: 'clothing',
      primaryColor: 'Navy',
      secondaryColor: null,
      pattern: 'Striped',
      occasions: ['Office', 'Date'],
      provider: 'gemini',
    });
  });
});
