import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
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
    const message = err instanceof Error ? err.message : 'Failed to update household settings';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
