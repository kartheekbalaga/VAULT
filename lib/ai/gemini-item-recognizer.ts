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

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const REQUEST_TIMEOUT_MS = 8500;

interface GeminiRawJson {
  categorySlug?: unknown;
  primaryColor?: unknown;
  secondaryColor?: unknown;
  pattern?: unknown;
  occasions?: unknown;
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

  constructor(options?: { apiKey?: string; model?: string }) {
    this.apiKey = (options?.apiKey ?? process.env.GEMINI_API_KEY)?.trim() || undefined;
    this.model =
      (options?.model ?? process.env.GEMINI_VISION_MODEL)?.trim() || DEFAULT_GEMINI_MODEL;
  }

  isEnabled(): boolean {
    if (process.env.AI_ITEM_RECOGNIZER === 'disabled') {
      return false;
    }
    return Boolean(this.apiKey && !this.apiKey.includes('your-'));
  }

  async recognize(input: ItemRecognitionInput): Promise<ItemRecognitionSuggestion | null> {
    if (!this.isEnabled() || !this.apiKey) {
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

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;

      const response = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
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

      if (!response.ok) {
        return null;
      }

      const payload = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };

      const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        return null;
      }

      const parsed = JSON.parse(rawText) as GeminiRawJson;
      return sanitizeRecognitionPayload(parsed, this.providerName);
    } catch {
      // Network failures, aborts/timeouts, or malformed responses degrade gracefully to manual entry
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }
}

export function getItemRecognizer(): ItemRecognizer {
  return new GeminiItemRecognizer();
}
