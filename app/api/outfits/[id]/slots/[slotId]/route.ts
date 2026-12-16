import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import {
  getWardrobeItemByIdForProfile,
  requireActiveWardrobeContext,
} from '@/features/wardrobe/server';
import { getSavedOutfitByIdForProfile } from '@/features/outfits/server';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; slotId: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id: outfitId, slotId } = await context.params;
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const body = (await request.json()) as { wardrobe_item_id?: string };
    if (!body.wardrobe_item_id) {
      return NextResponse.json({ error: 'wardrobe_item_id is required.' }, { status: 400 });
    }

    const replacement = await getWardrobeItemByIdForProfile(
      ctx.supabase,
      body.wardrobe_item_id,
      ctx.activeProfile.id,
    );

    if (!replacement) {
      return NextResponse.json({ error: 'Replacement wardrobe item not found' }, { status: 404 });
    }
    if (replacement.archived_at) {
      return NextResponse.json(
        { error: 'Choose an active (non-archived) item as replacement.' },
        { status: 400 },
      );
    }

    const { data: updated, error } = await ctx.supabase
      .from('outfit_items')
      .update({
        wardrobe_item_id: replacement.id,
        is_missing: false,
        item_snapshot: {
          name: replacement.name,
          primary_color: replacement.primary_color,
          secondary_color: replacement.secondary_color,
          style: replacement.style,
          pattern: replacement.pattern,
        },
      })
      .eq('id', slotId)
      .eq('outfit_id', outfitId)
      .eq('profile_id', ctx.activeProfile.id)
      .select('id')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (!updated) {
      return NextResponse.json({ error: 'Outfit slot not found' }, { status: 404 });
    }

    const outfit = await getSavedOutfitByIdForProfile(ctx.supabase, outfitId, ctx.activeProfile.id);

    return NextResponse.json({ outfit }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to replace outfit slot';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
