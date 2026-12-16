import { cache } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { getActiveProfileFromCookie } from '@/lib/security/profile-session';
import type { Avatar2DIdentity } from '@/features/avatar/types';
import type { FamilyProfile, HouseholdAccount } from './types';

interface ProfileDbRow {
  id: string;
  account_id: string;
  name: string;
  role: 'admin' | 'member' | 'child';
  is_child: boolean;
  avatar_key: string;
  accent_color: string;
  pin_hash: string | null;
  allow_ai_image_gen: boolean;
  allow_external_sharing: boolean;
  temp_unit: 'C' | 'F' | null;
  measurement_unit: 'metric' | 'imperial' | null;
  currency: 'INR' | 'USD' | 'EUR' | 'GBP' | null;
  is_shared_default: boolean;
  created_at: string;
  updated_at: string;
}

export function sanitizeProfileRow(row: ProfileDbRow): FamilyProfile {
  return {
    id: row.id,
    account_id: row.account_id,
    name: row.name,
    role: row.role,
    is_child: row.is_child,
    avatar_key: row.avatar_key,
    accent_color: row.accent_color,
    has_pin: Boolean(row.pin_hash),
    allow_ai_image_gen: row.allow_ai_image_gen,
    allow_external_sharing: row.allow_external_sharing,
    temp_unit: row.temp_unit,
    measurement_unit: row.measurement_unit,
    currency: row.currency,
    is_shared_default: row.is_shared_default,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function ensureHouseholdAccount(
  supabase: SupabaseClient,
  userId: string,
): Promise<HouseholdAccount> {
  const { data: existing, error: fetchError } = await supabase
    .from('accounts')
    .select('*')
    .eq('owner_user_id', userId)
    .maybeSingle();

  if (fetchError) {
    throw new Error(`Failed to fetch household account: ${fetchError.message}`);
  }

  if (existing) {
    return existing as HouseholdAccount;
  }

  const { data: created, error: insertError } = await supabase
    .from('accounts')
    .insert({ owner_user_id: userId })
    .select('*')
    .single();

  if (insertError) {
    throw new Error(`Failed to initialize household account: ${insertError.message}`);
  }

  return created as HouseholdAccount;
}

export const getAuthenticatedProfileWorkspace = cache(async () => {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const account = await ensureHouseholdAccount(supabase, user.id);

  const { data: rows, error } = await supabase
    .from('profiles')
    .select(
      'id, account_id, name, role, is_child, avatar_key, accent_color, pin_hash, allow_ai_image_gen, allow_external_sharing, temp_unit, measurement_unit, currency, is_shared_default, created_at, updated_at',
    )
    .eq('account_id', account.id)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(`Failed to load family profiles: ${error.message}`);
  }

  const profiles = ((rows ?? []) as ProfileDbRow[]).map(sanitizeProfileRow);

  // Attach 2D avatar preview if avatar_configs exists for any profile
  if (profiles.length > 0) {
    const { data: avatarRows } = await supabase
      .from('avatar_configs')
      .select('profile_id, hair_style, hair_color, skin_tone, face_shape, expression, pose')
      .in(
        'profile_id',
        profiles.map((p) => p.id),
      );

    if (avatarRows) {
      const byProfile = new Map(
        (avatarRows as Array<Avatar2DIdentity & { profile_id: string }>).map((a) => [
          a.profile_id,
          {
            hair_style: a.hair_style,
            hair_color: a.hair_color,
            skin_tone: a.skin_tone,
            face_shape: a.face_shape,
            expression: a.expression,
            pose: a.pose,
          },
        ]),
      );
      for (const p of profiles) {
        p.avatar_preview = byProfile.get(p.id) ?? null;
      }
    }
  }

  const session = await getActiveProfileFromCookie();
  const activeProfile =
    session && session.accountId === account.id
      ? (profiles.find((p) => p.id === session.profileId) ?? null)
      : null;

  return {
    user: { id: user.id, email: user.email ?? '' },
    account,
    profiles,
    activeProfile,
  };
});
