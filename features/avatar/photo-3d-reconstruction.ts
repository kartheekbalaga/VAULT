/**
 * Extension Point: Photo-Based 3D Body Reconstruction
 *
 * Status: NOT AVAILABLE YET (per AVATAR_FEASIBILITY.md).
 * Reason: Accurate 3D body reconstruction from 1-3 photos requires dedicated GPU
 * photogrammetry / commercial SDKs ($100-$1,500+/mo) and introduces body-photo
 * privacy exposure incompatible with the $0/month free-tier target.
 *
 * Keep this documented boundary until an affordable, privacy-preserving provider
 * is explicitly evaluated and approved by the user.
 */

export interface Photo3DReconstructionProvider {
  readonly status: 'not_available';
  readonly notice: string;
  reconstructFromPhotos(): Promise<never>;
}

export const PHOTO_3D_RECONSTRUCTION_STATUS = {
  available: false,
  label: 'Not available yet',
  explanation:
    'Photo-based accurate 3D body reconstruction is not available yet. Use the parametric height and body-shape controls for an approximate stylized preview.',
} as const;
