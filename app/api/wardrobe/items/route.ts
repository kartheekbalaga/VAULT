import { NextResponse } from 'next/server';
import { toFriendlyApiError } from '@/lib/errors';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import {
  getWardrobeItemByIdForProfile,
  getWardrobeTaxonomy,
  listWardrobeItemsForProfile,
  requireActiveWardrobeContext,
} from '@/features/wardrobe/server';
import type { ItemStatus } from '@/features/wardrobe/types';

const VALID_STATUSES = new Set<ItemStatus>(['clean', 'worn', 'laundry']);

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const [items, taxonomy] = await Promise.all([
      listWardrobeItemsForProfile(ctx.supabase, ctx.activeProfile.id),
      getWardrobeTaxonomy(ctx.supabase),
    ]);

    return NextResponse.json(
      { items, taxonomy },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load wardrobe';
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
    };

    const name = body.name?.trim() ?? '';
    if (name.length < 1 || name.length > 120) {
      return NextResponse.json(
        { error: 'Item name must be between 1 and 120 characters.' },
        { status: 400 },
      );
    }

    if (!body.category_id || !body.subcategory_id) {
      return NextResponse.json(
        { error: 'Category and subcategory are required.' },
        { status: 400 },
      );
    }

    const primaryColor = body.primary_color?.trim() ?? '';
    if (!primaryColor) {
      return NextResponse.json({ error: 'Primary color is required.' }, { status: 400 });
    }

    const status: ItemStatus = VALID_STATUSES.has(body.status as ItemStatus)
      ? (body.status as ItemStatus)
      : 'clean';

    const occasions = Array.isArray(body.occasions)
      ? body.occasions.map((v) => v.trim()).filter(Boolean)
      : [];
    const seasons = Array.isArray(body.seasons)
      ? body.seasons.map((v) => v.trim()).filter(Boolean)
      : [];

    let purchasePrice: number | null = null;
    if (body.purchase_price !== undefined && body.purchase_price !== null && body.purchase_price !== '') {
      const parsed = Number(body.purchase_price);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10000000) {
        return NextResponse.json(
          { error: 'Purchase price must be a non-negative number.' },
          { status: 400 },
        );
      }
      purchasePrice = parsed > 0 ? Math.round(parsed * 100) / 100 : null;
    }

    const insertRow: Record<string, unknown> = {
      profile_id: ctx.activeProfile.id,
      name,
      category_id: body.category_id,
      subcategory_id: body.subcategory_id,
      primary_color: primaryColor,
      secondary_color: body.secondary_color?.trim() || null,
      style: body.style?.trim() || 'Casual',
      pattern: body.pattern?.trim() || 'Solid',
      occasions,
      seasons,
      material: body.material?.trim() || null,
      fit: body.fit?.trim() || null,
      status,
      is_favorite: Boolean(body.is_favorite ?? false),
      is_shared: false,
    };

    if (purchasePrice !== null) {
      insertRow.purchase_price = purchasePrice;
    }

    const { data: inserted, error } = await ctx.supabase
      .from('wardrobe_items')
      .insert(insertRow)
      .select('id')
      .single();

    if (error || !inserted) {
      const rawMsg = error?.message ?? '';
      if (rawMsg.includes('purchase_price')) {
        return NextResponse.json(
          {
            error:
              'Purchase price could not be saved because the database needs the latest SQL sync (run supabase/STABILIZATION_SYNC.sql in Supabase). Clear Purchase Price to save immediately without it.',
          },
          { status: 400 },
        );
      }
      return NextResponse.json(
        {
          error: toFriendlyApiError(
            'api.wardrobe.items.create',
            error,
            'Could not save wardrobe piece. Please check your entries and retry.',
          ),
        },
        { status: 400 },
      );
    }

    const item = await getWardrobeItemByIdForProfile(
      ctx.supabase,
      inserted.id,
      ctx.activeProfile.id,
    );

    return NextResponse.json(
      { item },
      { status: 201, headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create wardrobe item';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
