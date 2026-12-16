import { NextResponse } from 'next/server';
import { toFriendlyApiError } from '@/lib/errors';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import {
  WARDROBE_BUCKET,
  getWardrobeItemByIdForProfile,
  requireActiveWardrobeContext,
} from '@/features/wardrobe/server';
import type { ItemStatus } from '@/features/wardrobe/types';

const VALID_STATUSES = new Set<ItemStatus>(['clean', 'worn', 'laundry']);

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id } = await context.params;
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const body = (await request.json()) as {
      name?: string;
      category_id?: string;
      subcategory_id?: string;
      primary_color?: string;
      secondary_color?: string | null;
      style?: string;
      pattern?: string;
      occasions?: string[];
      seasons?: string[];
      material?: string | null;
      fit?: string | null;
      purchase_price?: number | string | null;
      status?: ItemStatus;
      is_favorite?: boolean;
      archived?: boolean;
    };

    const updates: Record<string, unknown> = {};

    if (typeof body.name === 'string') {
      const trimmed = body.name.trim();
      if (trimmed.length < 1 || trimmed.length > 120) {
        return NextResponse.json(
          { error: 'Item name must be between 1 and 120 characters.' },
          { status: 400 },
        );
      }
      updates.name = trimmed;
    }

    if (typeof body.category_id === 'string') updates.category_id = body.category_id;
    if (typeof body.subcategory_id === 'string') updates.subcategory_id = body.subcategory_id;

    if (typeof body.primary_color === 'string') {
      const color = body.primary_color.trim();
      if (!color) {
        return NextResponse.json({ error: 'Primary color cannot be empty.' }, { status: 400 });
      }
      updates.primary_color = color;
    }

    if (body.secondary_color !== undefined) {
      updates.secondary_color = body.secondary_color?.trim() || null;
    }
    if (typeof body.style === 'string' && body.style.trim()) {
      updates.style = body.style.trim();
    }
    if (typeof body.pattern === 'string' && body.pattern.trim()) {
      updates.pattern = body.pattern.trim();
    }
    if (Array.isArray(body.occasions)) {
      updates.occasions = body.occasions.map((v) => v.trim()).filter(Boolean);
    }
    if (Array.isArray(body.seasons)) {
      updates.seasons = body.seasons.map((v) => v.trim()).filter(Boolean);
    }
    if (body.material !== undefined) {
      updates.material = body.material?.trim() || null;
    }
    if (body.fit !== undefined) {
      updates.fit = body.fit?.trim() || null;
    }
    if (body.purchase_price !== undefined) {
      if (body.purchase_price === null || body.purchase_price === '') {
        updates.purchase_price = null;
      } else {
        const parsed = Number(body.purchase_price);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10000000) {
          return NextResponse.json(
            { error: 'Purchase price must be a non-negative number.' },
            { status: 400 },
          );
        }
        updates.purchase_price = parsed > 0 ? Math.round(parsed * 100) / 100 : null;
      }
    }
    if (body.status && VALID_STATUSES.has(body.status)) {
      updates.status = body.status;
    }
    if (typeof body.is_favorite === 'boolean') {
      updates.is_favorite = body.is_favorite;
    }
    if (typeof body.archived === 'boolean') {
      updates.archived_at = body.archived ? new Date().toISOString() : null;
    }

    let { data, error } = await ctx.supabase
      .from('wardrobe_items')
      .update(updates)
      .eq('id', id)
      .eq('profile_id', ctx.activeProfile.id)
      .select('id')
      .maybeSingle();

    if (error && error.message.includes('purchase_price') && updates.purchase_price === null) {
      const retryUpdates = { ...updates };
      delete retryUpdates.purchase_price;
      if (Object.keys(retryUpdates).length > 0) {
        const retry = await ctx.supabase
          .from('wardrobe_items')
          .update(retryUpdates)
          .eq('id', id)
          .eq('profile_id', ctx.activeProfile.id)
          .select('id')
          .maybeSingle();
        data = retry.data;
        error = retry.error;
      } else {
        data = { id };
        error = null;
      }
    }

    if (error) {
      if (error.message.includes('purchase_price')) {
        return NextResponse.json(
          {
            error:
              'Purchase price column is missing in Supabase. Run supabase/STABILIZATION_SYNC.sql in Supabase SQL Editor.',
          },
          { status: 400 },
        );
      }
      return NextResponse.json(
        {
          error: toFriendlyApiError(
            'api.wardrobe.items.patch',
            error,
            'Could not update wardrobe piece.',
          ),
        },
        { status: 400 },
      );
    }
    if (!data) {
      return NextResponse.json({ error: 'Wardrobe item not found' }, { status: 404 });
    }

    const item = await getWardrobeItemByIdForProfile(ctx.supabase, id, ctx.activeProfile.id);
    return NextResponse.json({ item }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err) {
    return NextResponse.json(
      { error: toFriendlyApiError('api.wardrobe.items.patch', err, 'Failed to update wardrobe item') },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id } = await context.params;
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const { data: photos, error: photosErr } = await ctx.supabase
      .from('item_photos')
      .select('storage_path, thumbnail_path')
      .eq('item_id', id)
      .eq('profile_id', ctx.activeProfile.id);

    if (photosErr) {
      return NextResponse.json({ error: photosErr.message }, { status: 400 });
    }

    const { data: deleted, error: deleteErr } = await ctx.supabase
      .from('wardrobe_items')
      .delete()
      .eq('id', id)
      .eq('profile_id', ctx.activeProfile.id)
      .select('id')
      .maybeSingle();

    if (deleteErr) {
      return NextResponse.json({ error: deleteErr.message }, { status: 400 });
    }
    if (!deleted) {
      return NextResponse.json({ error: 'Wardrobe item not found' }, { status: 404 });
    }

    const pathsToRemove = (photos ?? []).flatMap((p) => [p.storage_path, p.thumbnail_path]);
    if (pathsToRemove.length > 0) {
      await ctx.supabase.storage.from(WARDROBE_BUCKET).remove(pathsToRemove);
    }

    return NextResponse.json(
      { deletedId: id, removedStoragePaths: pathsToRemove.length },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete wardrobe item';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
