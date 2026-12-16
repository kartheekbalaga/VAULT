import { logError } from '@/lib/logger';
import type { ImageGenerationInput, ImageGenerationOutput, ImageGenerator } from './image-gen';

const DEFAULT_IMAGE_MODEL = 'gemini-nano-banana-3';
const FALLBACK_IMAGE_MODELS = ['gemini-3.1-flash-image', 'gemini-2.5-flash-image'];
const REQUEST_TIMEOUT_MS = 18000;

function extractSafeGoogleImageError(errBody: string): string {
  try {
    const parsed = JSON.parse(errBody) as { error?: { message?: string } };
    const msg = parsed.error?.message?.trim();
    if (msg) {
      return msg.replace(/AIza[0-9A-Za-z_-]{15,}/g, '[REDACTED_KEY]').slice(0, 140);
    }
  } catch {
    // Ignore non-JSON bodies
  }
  return '';
}

export function buildLookbookPrompt(input: ImageGenerationInput): string {
  return [
    'High-fashion editorial lookbook photograph, natural studio lighting, realistic fabric texture.',
    `Outfit pieces: ${input.outfitDescription}.`,
    `Pose: ${input.pose}.`,
    `Background setting: ${input.background}.`,
    'Keep styling refined, tastefully framed, and faithful to the described garments and colors.',
  ].join(' ');
}

export class GeminiImageGenerator implements ImageGenerator {
  readonly providerName = 'gemini-image';
  private readonly apiKey: string | undefined;
  private readonly model: string;
  private readonly allowFallbackModel: boolean;
  private lastError: string | null = null;

  constructor(options?: { apiKey?: string; model?: string }) {
    const rawKey = options?.apiKey ?? process.env.GEMINI_API_KEY;
    this.apiKey = rawKey?.trim().replace(/^["']|["']$/g, '').trim() || undefined;
    const customModel = (options?.model ?? process.env.GEMINI_IMAGE_MODEL)?.trim();
    this.model = customModel || DEFAULT_IMAGE_MODEL;
    this.allowFallbackModel = !customModel;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  isEnabled(): boolean {
    if (process.env.AI_IMAGE_GEN === 'disabled') {
      return false;
    }
    return Boolean(this.apiKey && !this.apiKey.includes('your-'));
  }

  async generate(input: ImageGenerationInput): Promise<ImageGenerationOutput | null> {
    this.lastError = null;
    if (!this.isEnabled() || !this.apiKey) {
      this.lastError = 'No AI image provider key is configured on this server.';
      return null;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const parts: Array<Record<string, unknown>> = [{ text: buildLookbookPrompt(input) }];

      if (input.referenceImageBase64 && input.referenceMimeType) {
        parts.push({
          inline_data: {
            mime_type: input.referenceMimeType,
            data: input.referenceImageBase64,
          },
        });
      }

      const sendRequest = (modelName: string) =>
        fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`,
          {
            method: 'POST',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': this.apiKey!,
            },
            body: JSON.stringify({
              contents: [{ parts }],
              generationConfig: {
                responseModalities: ['TEXT', 'IMAGE'],
              },
            }),
          },
        );

      const candidatesToTry = this.allowFallbackModel
        ? [this.model, ...FALLBACK_IMAGE_MODELS.filter((m) => m !== this.model)]
        : [this.model];

      let activeModel = candidatesToTry[0];
      let response = await sendRequest(activeModel);

      for (let i = 1; response.status === 404 && i < candidatesToTry.length; i += 1) {
        activeModel = candidatesToTry[i];
        response = await sendRequest(activeModel);
      }

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        const safeGoogle = extractSafeGoogleImageError(errText);
        logError('ai.image_gen.http_error', new Error(`Gemini HTTP ${response.status}`), {
          status: response.status,
          model: activeModel,
          detail: safeGoogle || errText.slice(0, 160),
        });
        if (response.status === 429) {
          this.lastError =
            'AI image provider free-tier quota or rate limit was reached (HTTP 429). Try again later.';
        } else if (safeGoogle) {
          this.lastError = `Gemini image error (HTTP ${response.status}): ${safeGoogle}`;
        } else if (response.status === 401 || response.status === 403) {
          this.lastError =
            'AI image provider rejected the API key or lacks billing/model access (HTTP 403).';
        } else if (response.status === 404 || response.status === 400) {
          this.lastError = `Configured image model (${activeModel}) is unavailable on your current API tier (HTTP ${response.status}).`;
        } else {
          this.lastError = `AI image provider returned an error (HTTP ${response.status}).`;
        }
        return null;
      }

      const data = (await response.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              inlineData?: { mimeType?: string; data?: string };
              inline_data?: { mime_type?: string; data?: string };
            }>;
          };
        }>;
      };

      const candidateParts = data.candidates?.[0]?.content?.parts ?? [];
      for (const part of candidateParts) {
        const inline = part.inlineData ?? part.inline_data;
        const b64 = inline?.data;
        const mime = (part.inlineData?.mimeType ?? part.inline_data?.mime_type) || 'image/png';
        if (b64) {
          const safeMime = mime === 'image/jpeg' || mime === 'image/webp' ? mime : 'image/png';
          return {
            imageBase64: b64,
            mimeType: safeMime,
            provider: this.providerName,
          };
        }
      }

      this.lastError = 'AI provider returned no image data for this prompt.';
      return null;
    } catch (err) {
      const timedOut = err instanceof Error && err.name === 'AbortError';
      this.lastError = timedOut
        ? 'AI image generation timed out. Please retry.'
        : 'Could not connect to AI image provider.';
      logError('ai.image_gen.exception', err, { model: this.model });
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }
}

export function getImageGenerator(): ImageGenerator {
  return new GeminiImageGenerator();
}
