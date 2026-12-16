import type { ImageGenerationInput, ImageGenerationOutput, ImageGenerator } from './image-gen';

const DEFAULT_IMAGE_MODEL = 'gemini-2.0-flash-exp-image-generation';
const REQUEST_TIMEOUT_MS = 20000;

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

  constructor(options?: { apiKey?: string; model?: string }) {
    this.apiKey = (options?.apiKey ?? process.env.GEMINI_API_KEY)?.trim() || undefined;
    this.model = (options?.model ?? process.env.GEMINI_IMAGE_MODEL)?.trim() || DEFAULT_IMAGE_MODEL;
  }

  isEnabled(): boolean {
    if (process.env.AI_IMAGE_GEN === 'disabled') {
      return false;
    }
    return Boolean(this.apiKey && !this.apiKey.includes('your-'));
  }

  async generate(input: ImageGenerationInput): Promise<ImageGenerationOutput | null> {
    if (!this.isEnabled() || !this.apiKey) {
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

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
      const response = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseModalities: ['TEXT', 'IMAGE'],
          },
        }),
      });

      if (!response.ok) {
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

      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }
}

export function getImageGenerator(): ImageGenerator {
  return new GeminiImageGenerator();
}
