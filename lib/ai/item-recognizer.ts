export interface ItemRecognitionInput {
  imageBase64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

export interface ItemRecognitionSuggestion {
  categorySlug: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  pattern: string | null;
  occasions: string[];
  provider: string;
}

export interface ItemRecognizer {
  readonly providerName: string;
  isEnabled(): boolean;
  recognize(input: ItemRecognitionInput): Promise<ItemRecognitionSuggestion | null>;
  getLastError?(): string | null;
}
