import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getSupabasePublicEnv, isSupabaseConfigured } from '@/lib/supabase/env';
import { clearActiveProfileCookie } from '@/lib/security/profile-session';
import { deleteProfileStorageFiles } from '@/lib/security/storage-cleanup';
import { logError } from '@/lib/logger';
import { ensureHouseholdAccount } from '@/features/profiles/server';

export async function PATCH(request: Request) {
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

    const account = await ensureHouseholdAccount(supabase, user.id);
    const body = (await request.json()) as {
      household_name?: string;
      default_temp_unit?: 'C' | 'F';
      default_measurement_unit?: 'metric' | 'imperial';
      default_currency?: 'INR' | 'USD' | 'EUR' | 'GBP';
    };

    const updates: Record<string, unknown> = {};
    if (typeof body.household_name === 'string') {
      const trimmed = body.household_name.trim();
      if (trimmed.length < 1 || trimmed.length > 80) {
        return NextResponse.json(
          { error: 'Household name must be between 1 and 80 characters.' },
          { status: 400 },
        );
      }
      updates.household_name = trimmed;
    }

    if (body.default_temp_unit === 'C' || body.default_temp_unit === 'F') {
      updates.default_temp_unit = body.default_temp_unit;
    }
    if (
      body.default_measurement_unit === 'metric' ||
      body.default_measurement_unit === 'imperial'
    ) {
      updates.default_measurement_unit = body.default_measurement_unit;
    }
    if (
      body.default_currency === 'INR' ||
      body.default_currency === 'USD' ||
      body.default_currency === 'EUR' ||
      body.default_currency === 'GBP'
    ) {
      updates.default_currency = body.default_currency;
    }

    const { data, error } = await supabase
      .from('accounts')
      .update(updates)
      .eq('id', account.id)
      .eq('owner_user_id', user.id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ account: data });
  } catch (err) {
    logError('api.account.patch', err);
    const message = err instanceof Error ? err.message : 'Failed to update household settings';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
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

    const body = (await request.json().catch(() => ({}))) as { confirm?: string };
    if (body.confirm !== 'DELETE') {
      return NextResponse.json(
        { error: 'Explicit confirmation ("DELETE") is required to delete your account.' },
        { status: 400 },
      );
    }

    const account = await ensureHouseholdAccount(supabase, user.id);

    const { data: profiles } = await supabase
      .from('profiles')
      .select('id')
      .eq('account_id', account.id);

    let removedFileCount = 0;
    for (const p of (profiles ?? []) as { id: string }[]) {
      const removed = await deleteProfileStorageFiles(supabase, p.id);
      removedFileCount += removed.wardrobePaths.length + removed.avatarPaths.length;
    }

    const { error: deleteErr } = await supabase
      .from('accounts')
      .delete()
      .eq('id', account.id)
      .eq('owner_user_id', user.id);

    if (deleteErr) {
      return NextResponse.json({ error: deleteErr.message }, { status: 400 });
    }

    await clearActiveProfileCookie();

    // Optionally remove the Supabase Auth login record when SUPABASE_SERVICE_ROLE_KEY is set on server
    let authUserDeleted = false;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (serviceKey && !serviceKey.includes('your-supabase-service-role-key')) {
      try {
        const { url } = getSupabasePublicEnv();
        const adminRes = await fetch(`${url}/auth/v1/admin/users/${user.id}`, {
          method: 'DELETE',
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
        });
        authUserDeleted = adminRes.ok;
      } catch (err) {
        logError('api.account.delete_auth_user', err);
      }
    }

    await supabase.auth.signOut().catch(() => undefined);

    return NextResponse.json({
      deleted: true,
      accountId: account.id,
      deletedProfilesCount: (profiles ?? []).length,
      removedFilesCount: removedFileCount,
      authUserDeleted,
    });
  } catch (err) {
    logError('api.account.delete', err);
    const message = err instanceof Error ? err.message : 'Failed to delete household account';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
