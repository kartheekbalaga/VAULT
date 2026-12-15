export interface AvatarPreset {
  key: string;
  label: string;
  monogram: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { key: 'silhouette-1', label: 'Atelier Bust', monogram: 'I' },
  { key: 'silhouette-2', label: 'Tailored Collar', monogram: 'II' },
  { key: 'silhouette-3', label: 'Evening Drape', monogram: 'III' },
  { key: 'silhouette-4', label: 'Classic Trench', monogram: 'IV' },
  { key: 'silhouette-5', label: 'Runway Crest', monogram: 'V' },
  { key: 'silhouette-6', label: 'Studio Monogram', monogram: 'VI' },
];

export interface AccentPreset {
  value: string;
  label: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { value: '#D4B88C', label: 'Champagne Gold' },
  { value: '#C2C6CF', label: 'Brushed Silver' },
  { value: '#E8DFD1', label: 'Warm Cream' },
  { value: '#C99B92', label: 'Muted Rose' },
  { value: '#8EA29B', label: 'Sage Cashmere' },
  { value: '#9AA8C7', label: 'Midnight Slate' },
];

export const ROLE_LABELS = {
  admin: 'Admin',
  member: 'Member',
  child: 'Child',
} as const;
