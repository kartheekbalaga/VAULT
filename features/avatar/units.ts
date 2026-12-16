import type { AvatarConfig, BodyBuild } from './types';

export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const totalInches = Math.round(cm / 2.54);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return { feet, inches };
}

export function feetInchesToCm(feet: number, inches: number): number {
  const totalInches = feet * 12 + inches;
  return Math.round(totalInches * 2.54 * 10) / 10;
}

export function kgToLbs(kg: number): number {
  return Math.round(kg * 2.20462 * 10) / 10;
}

export function lbsToKg(lbs: number): number {
  return Math.round((lbs / 2.20462) * 10) / 10;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

const BUILD_MULTIPLIERS: Record<
  BodyBuild,
  { shoulder: number; waist: number; hip: number; limb: number }
> = {
  slim: { shoulder: 0.92, waist: 0.88, hip: 0.92, limb: 0.9 },
  balanced: { shoulder: 1.0, waist: 1.0, hip: 1.0, limb: 1.0 },
  athletic: { shoulder: 1.1, waist: 0.96, hip: 1.0, limb: 1.06 },
  broad: { shoulder: 1.14, waist: 1.12, hip: 1.1, limb: 1.12 },
};

export interface ParametricBodyScale {
  heightScale: number;
  shoulderScale: number;
  waistScale: number;
  hipScale: number;
  limbScale: number;
}

export function computeParametricBodyScale(
  config: Pick<
    AvatarConfig,
    'height_cm' | 'weight_kg' | 'body_build' | 'shoulder_width_cm' | 'waist_cm' | 'hip_cm'
  >,
): ParametricBodyScale {
  const heightCm = config.height_cm ?? 172;
  const weightKg = config.weight_kg ?? 68;
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);

  const heightScale = clamp(heightCm / 172, 0.72, 1.28);
  const bmiFactor = clamp(bmi / 22.5, 0.82, 1.32);
  const build = BUILD_MULTIPLIERS[config.body_build ?? 'balanced'];

  const shoulderFromMeasure = config.shoulder_width_cm
    ? clamp(config.shoulder_width_cm / 44, 0.8, 1.3)
    : build.shoulder;
  const waistFromMeasure = config.waist_cm
    ? clamp(config.waist_cm / 78, 0.78, 1.38)
    : build.waist * bmiFactor;
  const hipFromMeasure = config.hip_cm
    ? clamp(config.hip_cm / 95, 0.8, 1.35)
    : build.hip * Math.sqrt(bmiFactor);

  return {
    heightScale: Number(heightScale.toFixed(3)),
    shoulderScale: Number((shoulderFromMeasure * Math.sqrt(bmiFactor)).toFixed(3)),
    waistScale: Number(waistFromMeasure.toFixed(3)),
    hipScale: Number(hipFromMeasure.toFixed(3)),
    limbScale: Number((build.limb * Math.sqrt(bmiFactor)).toFixed(3)),
  };
}
