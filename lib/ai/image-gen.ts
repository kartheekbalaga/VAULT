export interface ImageGenerationInput {
  outfitDescription: string;
  pose: string;
  background: string;
  referenceImageBase64?: string | null;
  referenceMimeType?: 'image/jpeg' | 'image/png' | 'image/webp' | null;
}

export interface ImageGenerationOutput {
  imageBase64: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  provider: string;
}

export interface ImageGenerator {
  readonly providerName: string;
  isEnabled(): boolean;
  generate(input: ImageGenerationInput): Promise<ImageGenerationOutput | null>;
  getLastError?(): string | null;
}
