import type { WardrobeItem } from '@/features/wardrobe/types';

export type HairStyle = 'classic-short' | 'wavy-bob' | 'long-layered' | 'buzz' | 'bun' | 'curls';

export type FaceShape = 'oval' | 'round' | 'square' | 'heart';
export type AvatarExpression = 'confident' | 'smiling' | 'editorial' | 'relaxed';
export type AvatarPose = 'standing' | 'editorial' | 'walk';
export type BodyBuild = 'slim' | 'balanced' | 'athletic' | 'broad';
export type CameraView3D = 'front' | 'side' | 'back';

export interface Avatar2DIdentity {
  hair_style: HairStyle;
  hair_color: string;
  skin_tone: string;
  face_shape: FaceShape;
  expression: AvatarExpression;
  pose: AvatarPose;
}

export interface AvatarConfig extends Avatar2DIdentity {
  id?: string;
  profile_id: string;
  height_cm: number | null;
  weight_kg: number | null;
  shoulder_width_cm: number | null;
  chest_cm: number | null;
  waist_cm: number | null;
  hip_cm: number | null;
  body_build: BodyBuild;
}

export type ReferencePhotoSlot = 'front' | 'side' | 'full_body';

export interface AvatarReferencePhoto {
  id: string;
  profile_id: string;
  slot: ReferencePhotoSlot;
  storage_path: string;
  signed_url: string | null;
  consent_granted_at: string;
  consent_text: string;
  created_at: string;
}

export type ImageJobStatus = 'pending' | 'processing' | 'done' | 'failed';

export interface ImageJobRecord {
  id: string;
  profile_id: string;
  outfit_id: string | null;
  reference_photo_id: string | null;
  prompt_summary: string;
  pose: string;
  background: string;
  provider: string;
  status: ImageJobStatus;
  error_message: string | null;
  attempts: number;
  created_at: string;
  updated_at: string;
}

export interface GeneratedImageRecord {
  id: string;
  job_id: string;
  profile_id: string;
  outfit_id: string | null;
  storage_path: string;
  signed_url: string | null;
  mime_type: 'image/png' | 'image/jpeg' | 'image/webp';
  provider: string;
  label: string;
  created_at: string;
}

export interface TryOnSelection {
  top: WardrobeItem | null;
  bottom: WardrobeItem | null;
  footwear: WardrobeItem | null;
  outerwear: WardrobeItem | null;
  accessory: WardrobeItem | null;
  belt: WardrobeItem | null;
  bag: WardrobeItem | null;
}
