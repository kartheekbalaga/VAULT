import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { hashPin, isValidPinFormat } from '@/lib/security/pin';
import { deleteProfileStorageFiles } from '@/lib/security/storage-cleanup';
import {
  clearActiveProfileCookie,
  getActiveProfileFromCookie,
} from '@/lib/security/profile-session';
import { ensureHouseholdAccount, sanitizeProfileRow } from '@/features/profiles/server';
import { ACCENT_PRESETS, AVATAR_PRESETS } from '@/features/profiles/constants';
import type { ProfileRole } from '@/features/profiles/types';

const VALID_ROLES: ProfileRole[] = ['admin', 'member', 'child'];
const VALID_AVATARS = new Set(AVATAR_PRESETS.map((a) => a.key));
const VALID_ACCENTS = new Set(ACCENT_PRESETS.map((a) => a.value));

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id } = await context.params;
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const account = await ensureHouseholdAccount(supabase, user.id);
    const body = (await request.json()) as {
      name?: string;
      role?: ProfileRole;
      avatar_key?: string;
      accent_color?: string;
      pin?: string;
      clear_pin?: boolean;
      allow_ai_image_gen?: boolean;
      allow_external_sharing?: boolean;
      temp_unit?: 'C' | 'F' | null;
      measurement_unit?: 'metric' | 'imperial' | null;
      currency?: 'INR' | 'USD' | 'EUR' | 'GBP' | null;
    };

    const updates: Record<string, unknown> = {};

    if (typeof body.name === 'string') {
      const trimmed = body.name.trim();
      if (trimmed.length < 1 || trimmed.length > 40) {
        return NextResponse.json(
          { error: 'Profile name must be between 1 and 40 characters.' },
          { status: 400 },
        );
      }
      updates.name = trimmed;
    }

    if (body.role && VALID_ROLES.includes(body.role)) {
      updates.role = body.role;
      updates.is_child = body.role === 'child';
    }

    if (body.avatar_key && VALID_AVATARS.has(body.avatar_key)) {
      updates.avatar_key = body.avatar_key;
    }

    if (body.accent_color && VALID_ACCENTS.has(body.accent_color)) {
      updates.accent_color = body.accent_color;
    }

    if (body.clear_pin) {
      updates.pin_hash = null;
    } else if (typeof body.pin === 'string' && body.pin.trim().length > 0) {
      if (!isValidPinFormat(body.pin.trim())) {
        return NextResponse.json({ error: 'PIN must be exactly 4 digits.' }, { status: 400 });
      }
      updates.pin_hash = hashPin(body.pin.trim());
    }

    if (typeof body.allow_ai_image_gen === 'boolean') {
      updates.allow_ai_image_gen = body.allow_ai_image_gen;
    }

    if (typeof body.allow_external_sharing === 'boolean') {
      updates.allow_external_sharing = body.allow_external_sharing;
    }

    if (body.temp_unit !== undefined) updates.temp_unit = body.temp_unit;
    if (body.measurement_unit !== undefined) updates.measurement_unit = body.measurement_unit;
    if (body.currency !== undefined) updates.currency = body.currency;

    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', id)
      .eq('account_id', account.id)
      .select(
        'id, account_id, name, role, is_child, avatar_key, accent_color, pin_hash, allow_ai_image_gen, allow_external_sharing, temp_unit, measurement_unit, currency, is_shared_default, created_at, updated_at',
      )
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (!data) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    return NextResponse.json({ profile: sanitizeProfileRow(data) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update profile';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id } = await context.params;
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const account = await ensureHouseholdAccount(supabase, user.id);

    // Verify profile belongs to this household BEFORE removing Storage objects
    const { data: ownedProfile } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', id)
      .eq('account_id', account.id)
      .maybeSingle();

    if (!ownedProfile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    const removedStorage = await deleteProfileStorageFiles(supabase, id);

    const { data, error } = await supabase
      .from('profiles')
      .delete()
      .eq('id', id)
      .eq('account_id', account.id)
      .select('id')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (!data) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    const currentSession = await getActiveProfileFromCookie();
    if (currentSession?.profileId === id) {
      await clearActiveProfileCookie();
    }

    return NextResponse.json({
      deletedId: id,
      removedFiles: removedStorage.wardrobePaths.length + removedStorage.avatarPaths.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete profile';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
