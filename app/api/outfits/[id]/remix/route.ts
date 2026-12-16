import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import {
  listWardrobeItemsForProfile,
  requireActiveWardrobeContext,
} from '@/features/wardrobe/server';
import { getSavedOutfitByIdForProfile } from '@/features/outfits/server';
import { OUTFIT_SLOTS, type OutfitSlot } from '@/features/outfits/types';

const VALID_SLOTS = new Set<OutfitSlot>(OUTFIT_SLOTS);

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id: parentOutfitId } = await context.params;
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const { data: parent, error: parentErr } = await ctx.supabase
      .from('outfits')
      .select('id, name, occasion, mood')
      .eq('id', parentOutfitId)
      .eq('profile_id', ctx.activeProfile.id)
      .maybeSingle();

    if (parentErr || !parent) {
      return NextResponse.json({ error: 'Original outfit not found' }, { status: 404 });
    }

    const body = (await request.json()) as {
      name?: string;
      occasion?: string | null;
      mood?: string | null;
      notes?: string | null;
      change_summary?: string | null;
      slots?: Array<{ slot?: OutfitSlot; wardrobe_item_id?: string }>;
    };

    const name = body.name?.trim() || `${parent.name} (Remix)`;
    if (name.length > 120) {
      return NextResponse.json(
        { error: 'Variation name must be 120 characters or fewer.' },
        { status: 400 },
      );
    }

    const incomingSlots = Array.isArray(body.slots) ? body.slots : [];
    if (incomingSlots.length === 0) {
      return NextResponse.json(
        { error: 'Variation must include at least one wardrobe piece.' },
        { status: 400 },
      );
    }

    const ownedItems = await listWardrobeItemsForProfile(ctx.supabase, ctx.activeProfile.id);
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
        return NextResponse.json({ error: 'Invalid slot payload.' }, { status: 400 });
      }
      const item = ownedById.get(s.wardrobe_item_id);
      if (!item) {
        return NextResponse.json(
          { error: 'Wardrobe item does not belong to this profile.' },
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

    // Create brand-new variation outfit without mutating parent
    const { data: created, error: createErr } = await ctx.supabase
      .from('outfits')
      .insert({
        profile_id: ctx.activeProfile.id,
        name,
        occasion: body.occasion !== undefined ? body.occasion : parent.occasion,
        mood: body.mood !== undefined ? body.mood : parent.mood,
        notes: body.notes?.trim() || null,
        is_shared: false,
      })
      .select('id')
      .single();

    if (createErr || !created) {
      return NextResponse.json(
        { error: createErr?.message ?? 'Could not create remix variation.' },
        { status: 400 },
      );
    }

    const { error: slotsErr } = await ctx.supabase.from('outfit_items').insert(
      validatedSlots.map((slot) => ({
        outfit_id: created.id,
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
        .eq('id', created.id)
        .eq('profile_id', ctx.activeProfile.id);
      return NextResponse.json({ error: slotsErr.message }, { status: 400 });
    }

    await ctx.supabase.from('outfit_variations').insert({
      profile_id: ctx.activeProfile.id,
      parent_outfit_id: parentOutfitId,
      variation_outfit_id: created.id,
      change_summary: body.change_summary?.trim() || null,
    });

    const outfit = await getSavedOutfitByIdForProfile(
      ctx.supabase,
      created.id,
      ctx.activeProfile.id,
    );

    return NextResponse.json(
      { outfit, parentOutfitId },
      { status: 201, headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save remix variation';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
