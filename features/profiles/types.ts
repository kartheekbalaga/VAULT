import type { Avatar2DIdentity } from '@/features/avatar/types';

export type ProfileRole = 'admin' | 'member' | 'child';
export type TempUnit = 'C' | 'F';
export type MeasurementUnit = 'metric' | 'imperial';
export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export interface HouseholdAccount {
  id: string;
  owner_user_id: string;
  household_name: string;
  default_temp_unit: TempUnit;
  default_measurement_unit: MeasurementUnit;
  default_currency: CurrencyCode;
  created_at: string;
  updated_at: string;
}

export interface FamilyProfile {
  id: string;
  account_id: string;
  name: string;
  role: ProfileRole;
  is_child: boolean;
  avatar_key: string;
  accent_color: string;
  has_pin: boolean;
  allow_ai_image_gen: boolean;
  allow_external_sharing: boolean;
  temp_unit: TempUnit | null;
  measurement_unit: MeasurementUnit | null;
  currency: CurrencyCode | null;
  is_shared_default: boolean;
  avatar_preview?: Avatar2DIdentity | null;
  created_at: string;
  updated_at: string;
}

export interface ProfileUpsertInput {
  name: string;
  role: ProfileRole;
  avatar_key: string;
  accent_color: string;
  pin?: string;
  clear_pin?: boolean;
  allow_ai_image_gen?: boolean;
  allow_external_sharing?: boolean;
  temp_unit?: TempUnit | null;
  measurement_unit?: MeasurementUnit | null;
  currency?: CurrencyCode | null;
}
