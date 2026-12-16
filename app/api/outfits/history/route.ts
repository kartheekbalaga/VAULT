import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { requireActiveWardrobeContext } from '@/features/wardrobe/server';

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const body = (await request.json()) as {
      outfit_id?: string | null;
      outfit_name?: string;
      item_ids?: string[];
      worn_date?: string;
    };

    const outfitName = body.outfit_name?.trim() || 'Curated Look';
    const wornDate =
      body.worn_date && /^\d{4}-\d{2}-\d{2}$/.test(body.worn_date)
        ? body.worn_date
        : new Date().toISOString().slice(0, 10);

    const { data, error } = await ctx.supabase
      .from('outfit_history')
      .insert({
        profile_id: ctx.activeProfile.id,
        outfit_id: body.outfit_id || null,
        outfit_name: outfitName.slice(0, 120),
        item_ids: Array.isArray(body.item_ids) ? body.item_ids : [],
        worn_date: wornDate,
      })
      .select('id, profile_id, outfit_id, outfit_name, item_ids, worn_date, created_at')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ historyEntry: data }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to log worn outfit';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
