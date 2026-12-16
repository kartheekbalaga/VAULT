import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { requireActiveWardrobeContext } from '@/features/wardrobe/server';
import { listCollectionsForProfile } from '@/features/outfits/server';

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const collections = await listCollectionsForProfile(ctx.supabase, ctx.activeProfile.id);
    return NextResponse.json(
      { collections },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load collections';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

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
      name?: string;
      description?: string | null;
      outfit_id?: string;
    };

    const name = body.name?.trim() ?? '';
    if (name.length < 1 || name.length > 80) {
      return NextResponse.json(
        { error: 'Collection name must be between 1 and 80 characters.' },
        { status: 400 },
      );
    }

    const { data: created, error } = await ctx.supabase
      .from('collections')
      .insert({
        profile_id: ctx.activeProfile.id,
        name,
        description: body.description?.trim() || null,
      })
      .select('id, profile_id, name, description, created_at, updated_at')
      .single();

    if (error || !created) {
      return NextResponse.json(
        { error: error?.message ?? 'Could not create collection.' },
        { status: 400 },
      );
    }

    const outfitIds: string[] = [];
    if (body.outfit_id) {
      const { error: linkErr } = await ctx.supabase.from('collection_outfits').insert({
        profile_id: ctx.activeProfile.id,
        collection_id: created.id,
        outfit_id: body.outfit_id,
      });
      if (!linkErr) {
        outfitIds.push(body.outfit_id);
      }
    }

    return NextResponse.json(
      { collection: { ...created, outfit_ids: outfitIds } },
      { status: 201, headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create collection';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
