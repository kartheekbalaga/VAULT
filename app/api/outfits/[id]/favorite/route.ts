import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { requireActiveWardrobeContext } from '@/features/wardrobe/server';

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id: outfitId } = await context.params;
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const { data: outfit, error: outfitErr } = await ctx.supabase
      .from('outfits')
      .select('id')
      .eq('id', outfitId)
      .eq('profile_id', ctx.activeProfile.id)
      .maybeSingle();

    if (outfitErr || !outfit) {
      return NextResponse.json({ error: 'Outfit not found' }, { status: 404 });
    }

    const { error } = await ctx.supabase
      .from('favorites')
      .upsert(
        { profile_id: ctx.activeProfile.id, outfit_id: outfitId },
        { onConflict: 'profile_id,outfit_id', ignoreDuplicates: true },
      );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ outfitId, is_favorite: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to favorite outfit';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id: outfitId } = await context.params;
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const { error } = await ctx.supabase
      .from('favorites')
      .delete()
      .eq('profile_id', ctx.activeProfile.id)
      .eq('outfit_id', outfitId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ outfitId, is_favorite: false });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to unfavorite outfit';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
