import { logError } from '@/lib/logger';
import {
  FASHION_COLORS,
  OCCASION_OPTIONS,
  PATTERN_OPTIONS,
  WARDROBE_TAXONOMY,
} from '@/features/wardrobe/constants';
import type {
  ItemRecognitionInput,
  ItemRecognitionSuggestion,
  ItemRecognizer,
} from './item-recognizer';

const VALID_CATEGORY_SLUGS = new Set(WARDROBE_TAXONOMY.map((c) => c.slug));
const VALID_COLORS = new Map(FASHION_COLORS.map((c) => [c.name.toLowerCase(), c.name]));
const VALID_PATTERNS = new Map(PATTERN_OPTIONS.map((p) => [p.toLowerCase(), p]));
const VALID_OCCASIONS = new Map(OCCASION_OPTIONS.map((o) => [o.toLowerCase(), o]));

const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
const FALLBACK_GEMINI_MODELS = ['gemini-3.1-flash', 'gemini-2.5-flash'];
const REQUEST_TIMEOUT_MS = 12000;

interface GeminiRawJson {
  categorySlug?: unknown;
  primaryColor?: unknown;
  secondaryColor?: unknown;
  pattern?: unknown;
  occasions?: unknown;
}

function cleanApiKey(raw: string | undefined): string | undefined {
  const cleaned = raw?.trim().replace(/^["']|["']$/g, '').trim();
  return cleaned || undefined;
}

function extractSafeGoogleError(errBody: string): string {
  try {
    const parsed = JSON.parse(errBody) as { error?: { message?: string } };
    const msg = parsed.error?.message?.trim();
    if (msg) {
      return msg.replace(/AIza[0-9A-Za-z_-]{15,}/g, '[REDACTED_KEY]').slice(0, 140);
    }
  } catch {
    // Non-JSON error body
  }
  return '';
}

function stripJsonFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

export function sanitizeRecognitionPayload(
  raw: GeminiRawJson,
  providerName: string,
): ItemRecognitionSuggestion {
  const categoryRaw =
    typeof raw.categorySlug === 'string' ? raw.categorySlug.trim().toLowerCase() : '';
  const categorySlug = VALID_CATEGORY_SLUGS.has(categoryRaw) ? categoryRaw : null;

  const primaryRaw =
    typeof raw.primaryColor === 'string' ? raw.primaryColor.trim().toLowerCase() : '';
  const primaryColor = VALID_COLORS.get(primaryRaw) ?? null;

  const secondaryRaw =
    typeof raw.secondaryColor === 'string' ? raw.secondaryColor.trim().toLowerCase() : '';
  const secondaryColor =
    secondaryRaw && VALID_COLORS.get(secondaryRaw) !== primaryColor
      ? (VALID_COLORS.get(secondaryRaw) ?? null)
      : null;

  const patternRaw = typeof raw.pattern === 'string' ? raw.pattern.trim().toLowerCase() : '';
  const pattern = VALID_PATTERNS.get(patternRaw) ?? null;

  const occasions = Array.isArray(raw.occasions)
    ? raw.occasions
        .filter((item): item is string => typeof item === 'string')
        .map((item) => VALID_OCCASIONS.get(item.trim().toLowerCase()))
        .filter((item): item is (typeof OCCASION_OPTIONS)[number] => Boolean(item))
        .slice(0, 4)
    : [];

  return {
    categorySlug,
    primaryColor,
    secondaryColor,
    pattern,
    occasions,
    provider: providerName,
  };
}

export class GeminiItemRecognizer implements ItemRecognizer {
  readonly providerName = 'gemini';
  private readonly apiKey: string | undefined;
  private readonly model: string;
  private readonly allowFallbackModel: boolean;
  private lastError: string | null = null;

  constructor(options?: { apiKey?: string; model?: string }) {
    this.apiKey = cleanApiKey(options?.apiKey ?? process.env.GEMINI_API_KEY);
    const customModel = (options?.model ?? process.env.GEMINI_VISION_MODEL)?.trim();
    this.model = customModel || DEFAULT_GEMINI_MODEL;
    this.allowFallbackModel = !customModel;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  isEnabled(): boolean {
    if (process.env.AI_ITEM_RECOGNIZER === 'disabled') {
      return false;
    }
    return Boolean(this.apiKey && !this.apiKey.includes('your-'));
  }

  private async requestModel(
    modelName: string,
    prompt: string,
    input: ItemRecognitionInput,
    signal: AbortSignal,
  ): Promise<Response> {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;

    return fetch(endpoint, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': this.apiKey!,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: input.mimeType,
                  data: input.imageBase64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });
  }

  async recognize(input: ItemRecognitionInput): Promise<ItemRecognitionSuggestion | null> {
    this.lastError = null;
    if (!this.isEnabled() || !this.apiKey) {
      this.lastError = 'AI item recognition is not configured on the server.';
      return null;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const prompt = [
        'Analyze this fashion wardrobe item photo and respond with JSON only.',
        `Allowed categorySlug values: ${[...VALID_CATEGORY_SLUGS].join(', ')}.`,
        `Allowed color names: ${FASHION_COLORS.map((c) => c.name).join(', ')}.`,
        `Allowed pattern values: ${PATTERN_OPTIONS.join(', ')}.`,
        `Allowed occasions array values: ${OCCASION_OPTIONS.join(', ')}.`,
        'Return JSON object with keys: categorySlug (string|null), primaryColor (string|null), secondaryColor (string|null), pattern (string|null), occasions (string[]).',
      ].join('\n');

      const candidatesToTry = this.allowFallbackModel
        ? [this.model, ...FALLBACK_GEMINI_MODELS.filter((m) => m !== this.model)]
        : [this.model];

      let activeModel = candidatesToTry[0];
      let response = await this.requestModel(activeModel, prompt, input, controller.signal);

      for (let i = 1; response.status === 404 && i < candidatesToTry.length; i += 1) {
        activeModel = candidatesToTry[i];
        response = await this.requestModel(activeModel, prompt, input, controller.signal);
      }

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        const safeGoogle = extractSafeGoogleError(errText);
        logError('ai.recognize.http_error', new Error(`Gemini HTTP ${response.status}`), {
          status: response.status,
          model: activeModel,
          detail: safeGoogle || errText.slice(0, 160),
        });
        if (response.status === 429) {
          this.lastError =
            'Gemini free-tier quota exceeded (HTTP 429). Wait a minute or enter fields manually.';
        } else if (safeGoogle) {
          this.lastError = `Gemini error (HTTP ${response.status}): ${safeGoogle}`;
        } else {
          this.lastError = `AI recognition failed (HTTP ${response.status}). Enter fields manually.`;
        }
        return null;
      }

      const payload = (await response.json()) as {
        candidates?: Array<{
          finishReason?: string;
          content?: { parts?: Array<{ text?: string; thought?: boolean }> };
        }>;
      };

      const parts = payload.candidates?.[0]?.content?.parts ?? [];
      const textPart = parts.find((p) => !p.thought && typeof p.text === 'string') ?? parts[0];
      const rawText = textPart?.text;

      if (!rawText) {
        const finishReason = payload.candidates?.[0]?.finishReason;
        this.lastError = finishReason
          ? `AI did not return tags (${finishReason}). Enter fields manually.`
          : 'AI returned no tags for this image. Enter fields manually.';
        return null;
      }

      const parsed = JSON.parse(stripJsonFences(rawText)) as GeminiRawJson;
      return sanitizeRecognitionPayload(parsed, this.providerName);
    } catch (err) {
      const timedOut = err instanceof Error && err.name === 'AbortError';
      this.lastError = timedOut
        ? 'AI recognition timed out. Manual entry stays active.'
        : 'AI recognition failed. Continue with manual entry.';
      logError('ai.recognize.exception', err, { model: this.model });
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }
}

export function getItemRecognizer(): ItemRecognizer {
  return new GeminiItemRecognizer();
}
