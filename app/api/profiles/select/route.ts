import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { verifyPin } from '@/lib/security/pin';
import { clearActiveProfileCookie, setActiveProfileCookie } from '@/lib/security/profile-session';
import { ensureHouseholdAccount, sanitizeProfileRow } from '@/features/profiles/server';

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

    const body = (await request.json()) as { profileId?: string; pin?: string };
    if (!body.profileId) {
      return NextResponse.json({ error: 'profileId is required.' }, { status: 400 });
    }

    const account = await ensureHouseholdAccount(supabase, user.id);

    const { data: profile, error } = await supabase
      .from('profiles')
      .select(
        'id, account_id, name, role, is_child, avatar_key, accent_color, pin_hash, allow_ai_image_gen, allow_external_sharing, temp_unit, measurement_unit, currency, is_shared_default, created_at, updated_at',
      )
      .eq('id', body.profileId)
      .eq('account_id', account.id)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (!profile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    if (profile.pin_hash) {
      const candidatePin = body.pin?.trim() ?? '';
      if (!verifyPin(candidatePin, profile.pin_hash)) {
        return NextResponse.json({ error: 'Incorrect 4-digit PIN.' }, { status: 403 });
      }
    }

    await setActiveProfileCookie(profile.id, account.id);
    return NextResponse.json({ activeProfile: sanitizeProfileRow(profile) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to select profile';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE() {
  await clearActiveProfileCookie();
  return NextResponse.json({ ok: true });
}
