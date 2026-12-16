import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { requireActiveWardrobeContext } from '@/features/wardrobe/server';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id: collectionId } = await context.params;
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const body = (await request.json()) as { outfit_id?: string };
    if (!body.outfit_id) {
      return NextResponse.json({ error: 'outfit_id is required.' }, { status: 400 });
    }

    const { error } = await ctx.supabase.from('collection_outfits').upsert(
      {
        profile_id: ctx.activeProfile.id,
        collection_id: collectionId,
        outfit_id: body.outfit_id,
      },
      { onConflict: 'collection_id,outfit_id', ignoreDuplicates: true },
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ collectionId, outfitId: body.outfit_id }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to add outfit to collection';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id: collectionId } = await context.params;
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    let outfitId = searchParams.get('outfitId');
    if (!outfitId) {
      const body = (await request.json().catch(() => ({}))) as { outfit_id?: string };
      outfitId = body.outfit_id ?? null;
    }

    if (!outfitId) {
      return NextResponse.json({ error: 'outfitId is required.' }, { status: 400 });
    }

    const { error } = await ctx.supabase
      .from('collection_outfits')
      .delete()
      .eq('collection_id', collectionId)
      .eq('outfit_id', outfitId)
      .eq('profile_id', ctx.activeProfile.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ collectionId, removedOutfitId: outfitId });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to remove outfit from collection';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
