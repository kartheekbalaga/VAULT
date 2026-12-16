import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { requireActiveWardrobeContext } from '@/features/wardrobe/server';
import { AVATAR_BUCKET } from '@/features/avatar/server';

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id: imageId } = await context.params;
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const { data: row, error: fetchErr } = await ctx.supabase
      .from('generated_images')
      .select('id, storage_path')
      .eq('id', imageId)
      .eq('profile_id', ctx.activeProfile.id)
      .maybeSingle();

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 400 });
    }
    if (!row) {
      return NextResponse.json({ error: 'Generated image not found' }, { status: 404 });
    }

    await ctx.supabase
      .from('generated_images')
      .delete()
      .eq('id', row.id)
      .eq('profile_id', ctx.activeProfile.id);

    await ctx.supabase.storage.from(AVATAR_BUCKET).remove([row.storage_path]);

    return NextResponse.json(
      { deletedId: imageId },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete generated image';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
