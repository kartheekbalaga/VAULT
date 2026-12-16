import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import {
  listWardrobeItemsForProfile,
  requireActiveWardrobeContext,
} from '@/features/wardrobe/server';
import {
  getSavedOutfitByIdForProfile,
  listOutfitHistoryForProfile,
  listSavedOutfitsForProfile,
} from '@/features/outfits/server';
import { OUTFIT_SLOTS, type OutfitSlot } from '@/features/outfits/types';

const VALID_SLOTS = new Set<OutfitSlot>(OUTFIT_SLOTS);

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const [outfits, history] = await Promise.all([
      listSavedOutfitsForProfile(ctx.supabase, ctx.activeProfile.id),
      listOutfitHistoryForProfile(ctx.supabase, ctx.activeProfile.id),
    ]);

    return NextResponse.json(
      { outfits, history },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load outfits';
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
      occasion?: string | null;
      mood?: string | null;
      notes?: string | null;
      slots?: Array<{ slot?: OutfitSlot; wardrobe_item_id?: string }>;
    };

    const name = body.name?.trim() ?? '';
    if (name.length < 1 || name.length > 120) {
      return NextResponse.json(
        { error: 'Outfit name must be between 1 and 120 characters.' },
        { status: 400 },
      );
    }

    const incomingSlots = Array.isArray(body.slots) ? body.slots : [];
    if (incomingSlots.length === 0) {
      return NextResponse.json(
        { error: 'An outfit must include at least one wardrobe piece.' },
        { status: 400 },
      );
    }

    const ownedItems = await listWardrobeItemsForProfile(ctx.supabase, ctx.activeProfile.id, {
      signUrls: false,
    });
    const ownedById = new Map(ownedItems.map((i) => [i.id, i]));

    const validatedSlots: Array<{
      slot: OutfitSlot;
      wardrobe_item_id: string;
      item_snapshot: Record<string, unknown>;
      sort_order: number;
    }> = [];

    for (let i = 0; i < incomingSlots.length; i += 1) {
      const s = incomingSlots[i];
      if (!s.slot || !VALID_SLOTS.has(s.slot) || !s.wardrobe_item_id) {
        return NextResponse.json({ error: 'Invalid outfit slot payload.' }, { status: 400 });
      }
      const item = ownedById.get(s.wardrobe_item_id);
      if (!item) {
        return NextResponse.json(
          { error: 'Referenced wardrobe item does not belong to the active profile.' },
          { status: 404 },
        );
      }

      validatedSlots.push({
        slot: s.slot,
        wardrobe_item_id: item.id,
        item_snapshot: {
          name: item.name,
          primary_color: item.primary_color,
          secondary_color: item.secondary_color,
          style: item.style,
          pattern: item.pattern,
        },
        sort_order: i,
      });
    }

    const { data: createdOutfit, error: outfitErr } = await ctx.supabase
      .from('outfits')
      .insert({
        profile_id: ctx.activeProfile.id,
        name,
        occasion: body.occasion?.trim() || null,
        mood: body.mood?.trim() || null,
        notes: body.notes?.trim() || null,
        is_shared: false,
      })
      .select('id')
      .single();

    if (outfitErr || !createdOutfit) {
      return NextResponse.json(
        { error: outfitErr?.message ?? 'Could not save outfit.' },
        { status: 400 },
      );
    }

    const { error: slotsErr } = await ctx.supabase.from('outfit_items').insert(
      validatedSlots.map((slot) => ({
        outfit_id: createdOutfit.id,
        profile_id: ctx.activeProfile.id,
        wardrobe_item_id: slot.wardrobe_item_id,
        slot: slot.slot,
        sort_order: slot.sort_order,
        is_missing: false,
        item_snapshot: slot.item_snapshot,
      })),
    );

    if (slotsErr) {
      await ctx.supabase
        .from('outfits')
        .delete()
        .eq('id', createdOutfit.id)
        .eq('profile_id', ctx.activeProfile.id);
      return NextResponse.json({ error: slotsErr.message }, { status: 400 });
    }

    const outfit = await getSavedOutfitByIdForProfile(
      ctx.supabase,
      createdOutfit.id,
      ctx.activeProfile.id,
    );

    return NextResponse.json(
      { outfit },
      { status: 201, headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save outfit';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
