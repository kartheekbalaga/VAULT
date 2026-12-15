import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { hashPin, isValidPinFormat } from '@/lib/security/pin';
import {
  ensureHouseholdAccount,
  getAuthenticatedProfileWorkspace,
  sanitizeProfileRow,
} from '@/features/profiles/server';
import { ACCENT_PRESETS, AVATAR_PRESETS } from '@/features/profiles/constants';
import type { ProfileRole } from '@/features/profiles/types';

const VALID_ROLES: ProfileRole[] = ['admin', 'member', 'child'];
const VALID_AVATARS = new Set(AVATAR_PRESETS.map((a) => a.key));
const VALID_ACCENTS = new Set(ACCENT_PRESETS.map((a) => a.value));

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const workspace = await getAuthenticatedProfileWorkspace();
    if (!workspace) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json(workspace);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load profiles';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json()) as {
      name?: string;
      role?: ProfileRole;
      avatar_key?: string;
      accent_color?: string;
      pin?: string;
      allow_ai_image_gen?: boolean;
      allow_external_sharing?: boolean;
      temp_unit?: 'C' | 'F' | null;
      measurement_unit?: 'metric' | 'imperial' | null;
      currency?: 'INR' | 'USD' | 'EUR' | 'GBP' | null;
    };

    const name = body.name?.trim() ?? '';
    if (name.length < 1 || name.length > 40) {
      return NextResponse.json(
        { error: 'Profile name must be between 1 and 40 characters.' },
        { status: 400 },
      );
    }

    const role: ProfileRole = VALID_ROLES.includes(body.role as ProfileRole)
      ? (body.role as ProfileRole)
      : 'member';
    const isChild = role === 'child';

    const avatarKey =
      body.avatar_key && VALID_AVATARS.has(body.avatar_key) ? body.avatar_key : 'silhouette-1';
    const accentColor =
      body.accent_color && VALID_ACCENTS.has(body.accent_color) ? body.accent_color : '#D4B88C';

    let pinHash: string | null = null;
    if (body.pin && body.pin.trim().length > 0) {
      if (!isValidPinFormat(body.pin.trim())) {
        return NextResponse.json({ error: 'PIN must be exactly 4 digits.' }, { status: 400 });
      }
      pinHash = hashPin(body.pin.trim());
    }

    const account = await ensureHouseholdAccount(supabase, user.id);

    const { data, error } = await supabase
      .from('profiles')
      .insert({
        account_id: account.id,
        name,
        role,
        is_child: isChild,
        avatar_key: avatarKey,
        accent_color: accentColor,
        pin_hash: pinHash,
        allow_ai_image_gen: isChild ? Boolean(body.allow_ai_image_gen ?? false) : true,
        allow_external_sharing: Boolean(body.allow_external_sharing ?? false),
        temp_unit: body.temp_unit ?? null,
        measurement_unit: body.measurement_unit ?? null,
        currency: body.currency ?? null,
        is_shared_default: false,
      })
      .select(
        'id, account_id, name, role, is_child, avatar_key, accent_color, pin_hash, allow_ai_image_gen, allow_external_sharing, temp_unit, measurement_unit, currency, is_shared_default, created_at, updated_at',
      )
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ profile: sanitizeProfileRow(data) }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create profile';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
