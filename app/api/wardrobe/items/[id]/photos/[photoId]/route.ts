import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import {
  WARDROBE_BUCKET,
  getWardrobeItemByIdForProfile,
  requireActiveWardrobeContext,
} from '@/features/wardrobe/server';

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; photoId: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id: itemId, photoId } = await context.params;
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const { data: photo, error: fetchErr } = await ctx.supabase
      .from('item_photos')
      .select('id, storage_path, thumbnail_path, is_primary')
      .eq('id', photoId)
      .eq('item_id', itemId)
      .eq('profile_id', ctx.activeProfile.id)
      .maybeSingle();

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 400 });
    }
    if (!photo) {
      return NextResponse.json({ error: 'Photo not found' }, { status: 404 });
    }

    const { error: deleteErr } = await ctx.supabase
      .from('item_photos')
      .delete()
      .eq('id', photoId)
      .eq('item_id', itemId)
      .eq('profile_id', ctx.activeProfile.id);

    if (deleteErr) {
      return NextResponse.json({ error: deleteErr.message }, { status: 400 });
    }

    await ctx.supabase.storage
      .from(WARDROBE_BUCKET)
      .remove([photo.storage_path, photo.thumbnail_path]);

    if (photo.is_primary) {
      const { data: nextPhoto } = await ctx.supabase
        .from('item_photos')
        .select('id')
        .eq('item_id', itemId)
        .eq('profile_id', ctx.activeProfile.id)
        .order('sort_order', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (nextPhoto) {
        await ctx.supabase
          .from('item_photos')
          .update({ is_primary: true })
          .eq('id', nextPhoto.id)
          .eq('profile_id', ctx.activeProfile.id);
      }
    }

    const item = await getWardrobeItemByIdForProfile(ctx.supabase, itemId, ctx.activeProfile.id);
    return NextResponse.json({ item }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to remove photo';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
