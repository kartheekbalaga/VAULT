import { FASHION_COLORS } from '@/features/wardrobe/constants';
import type {
  AvatarConfig,
  AvatarExpression,
  AvatarPose,
  BodyBuild,
  FaceShape,
  HairStyle,
} from './types';

export const HAIR_STYLE_OPTIONS: { value: HairStyle; label: string }[] = [
  { value: 'classic-short', label: 'Classic Taper' },
  { value: 'wavy-bob', label: 'Wavy Bob' },
  { value: 'long-layered', label: 'Long Layered' },
  { value: 'bun', label: 'Atelier Bun' },
  { value: 'curls', label: 'Textured Curls' },
  { value: 'buzz', label: 'Minimal Buzz' },
];

export const FACE_SHAPE_OPTIONS: { value: FaceShape; label: string }[] = [
  { value: 'oval', label: 'Oval' },
  { value: 'round', label: 'Round' },
  { value: 'square', label: 'Square' },
  { value: 'heart', label: 'Heart' },
];

export const EXPRESSION_OPTIONS: { value: AvatarExpression; label: string }[] = [
  { value: 'confident', label: 'Confident' },
  { value: 'smiling', label: 'Warm Smile' },
  { value: 'editorial', label: 'Editorial' },
  { value: 'relaxed', label: 'Relaxed' },
];

export const POSE_OPTIONS: { value: AvatarPose; label: string }[] = [
  { value: 'standing', label: 'Classic Stance' },
  { value: 'editorial', label: 'Editorial Angle' },
  { value: 'walk', label: 'Runway Stride' },
];

export const BODY_BUILD_OPTIONS: { value: BodyBuild; label: string }[] = [
  { value: 'slim', label: 'Slim' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'athletic', label: 'Athletic' },
  { value: 'broad', label: 'Broad' },
];

export const SKIN_TONE_SWATCHES = [
  { hex: '#F3D7C4', label: 'Porcelain' },
  { hex: '#E5BA9B', label: 'Warm Sand' },
  { hex: '#D8A985', label: 'Golden Honey' },
  { hex: '#B9805B', label: 'Caramel' },
  { hex: '#8F5B3C', label: 'Chestnut' },
  { hex: '#5D3925', label: 'Deep Espresso' },
] as const;

export const HAIR_COLOR_SWATCHES = [
  { hex: '#1C1917', label: 'Obsidian' },
  { hex: '#3E2B22', label: 'Dark Espresso' },
  { hex: '#6E4B32', label: 'Chestnut' },
  { hex: '#B48A5A', label: 'Honey Blonde' },
  { hex: '#9A9EA6', label: 'Silver' },
  { hex: '#6D2D2B', label: 'Auburn' },
] as const;

export const LOOKBOOK_POSES = [
  'Editorial three-quarter turn',
  'Relaxed street style walk',
  'Seated gallery portrait',
  'Runway full-length stance',
] as const;

export const LOOKBOOK_BACKGROUNDS = [
  'Minimal charcoal studio',
  'Warm travertine gallery',
  'Parisian limestone street',
  'Soft twilight terrace',
] as const;

export const REFERENCE_CONSENT_TEXT =
  'I explicitly consent to uploading this personal photograph to private VAULT storage and optionally using it for AI fashion image generation.';

export const DAILY_LOOKBOOK_QUOTA = 5;

const COLOR_HEX_MAP = new Map(FASHION_COLORS.map((c) => [c.name.toLowerCase(), c.hex]));

export function resolveGarmentHex(
  colorName: string | null | undefined,
  fallback = '#26272c',
): string {
  if (!colorName) return fallback;
  return COLOR_HEX_MAP.get(colorName.trim().toLowerCase()) ?? fallback;
}

export function createDefaultAvatarConfig(profileId: string): AvatarConfig {
  return {
    profile_id: profileId,
    hair_style: 'classic-short',
    hair_color: '#1C1917',
    skin_tone: '#D8A985',
    face_shape: 'oval',
    expression: 'confident',
    pose: 'standing',
    height_cm: 172,
    weight_kg: 68,
    shoulder_width_cm: null,
    chest_cm: null,
    waist_cm: null,
    hip_cm: null,
    body_build: 'balanced',
  };
}
