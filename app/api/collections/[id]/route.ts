import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { requireActiveWardrobeContext } from '@/features/wardrobe/server';
import { listCollectionsForProfile } from '@/features/outfits/server';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id: collectionId } = await context.params;
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const body = (await request.json()) as { name?: string; description?: string | null };
    const updates: Record<string, unknown> = {};

    if (typeof body.name === 'string') {
      const trimmed = body.name.trim();
      if (trimmed.length < 1 || trimmed.length > 80) {
        return NextResponse.json(
          { error: 'Collection name must be between 1 and 80 characters.' },
          { status: 400 },
        );
      }
      updates.name = trimmed;
    }

    if (body.description !== undefined) {
      updates.description = body.description?.trim() || null;
    }

    const { data, error } = await ctx.supabase
      .from('collections')
      .update(updates)
      .eq('id', collectionId)
      .eq('profile_id', ctx.activeProfile.id)
      .select('id')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (!data) {
      return NextResponse.json({ error: 'Collection not found' }, { status: 404 });
    }

    const collections = await listCollectionsForProfile(ctx.supabase, ctx.activeProfile.id);
    const updated = collections.find((c) => c.id === collectionId);

    return NextResponse.json(
      { collection: updated },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update collection';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id: collectionId } = await context.params;
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    // Deleting the collection cascades only collection_outfits links; outfits stay untouched.
    const { data, error } = await ctx.supabase
      .from('collections')
      .delete()
      .eq('id', collectionId)
      .eq('profile_id', ctx.activeProfile.id)
      .select('id')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (!data) {
      return NextResponse.json({ error: 'Collection not found' }, { status: 404 });
    }

    return NextResponse.json(
      { deletedId: collectionId },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete collection';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
