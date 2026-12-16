import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import {
  listWardrobeItemsForProfile,
  requireActiveWardrobeContext,
} from '@/features/wardrobe/server';
import { getSavedOutfitByIdForProfile } from '@/features/outfits/server';
import { OUTFIT_SLOTS, type OutfitSlot } from '@/features/outfits/types';

const VALID_SLOTS = new Set<OutfitSlot>(OUTFIT_SLOTS);

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id: outfitId } = await context.params;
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
      confirmOverwrite?: boolean;
    };

    const updates: Record<string, unknown> = {};
    if (typeof body.name === 'string') {
      const trimmed = body.name.trim();
      if (trimmed.length < 1 || trimmed.length > 120) {
        return NextResponse.json(
          { error: 'Outfit name must be between 1 and 120 characters.' },
          { status: 400 },
        );
      }
      updates.name = trimmed;
    }
    if (body.occasion !== undefined) updates.occasion = body.occasion?.trim() || null;
    if (body.mood !== undefined) updates.mood = body.mood?.trim() || null;
    if (body.notes !== undefined) updates.notes = body.notes?.trim() || null;

    if (Array.isArray(body.slots)) {
      if (body.confirmOverwrite !== true) {
        return NextResponse.json(
          { error: 'Explicit confirmation is required to overwrite an existing outfit.' },
          { status: 400 },
        );
      }

      if (body.slots.length === 0) {
        return NextResponse.json(
          { error: 'An outfit must contain at least one piece.' },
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

      for (let i = 0; i < body.slots.length; i += 1) {
        const s = body.slots[i];
        if (!s.slot || !VALID_SLOTS.has(s.slot) || !s.wardrobe_item_id) {
          return NextResponse.json({ error: 'Invalid outfit slot payload.' }, { status: 400 });
        }
        const item = ownedById.get(s.wardrobe_item_id);
        if (!item) {
          return NextResponse.json(
            { error: 'Referenced wardrobe item does not belong to this profile.' },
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

      // Verify ownership of outfit before replacing slots
      const { data: existing, error: existErr } = await ctx.supabase
        .from('outfits')
        .select('id')
        .eq('id', outfitId)
        .eq('profile_id', ctx.activeProfile.id)
        .maybeSingle();

      if (existErr || !existing) {
        return NextResponse.json({ error: 'Outfit not found' }, { status: 404 });
      }

      await ctx.supabase
        .from('outfit_items')
        .delete()
        .eq('outfit_id', outfitId)
        .eq('profile_id', ctx.activeProfile.id);

      const { error: insertSlotsErr } = await ctx.supabase.from('outfit_items').insert(
        validatedSlots.map((slot) => ({
          outfit_id: outfitId,
          profile_id: ctx.activeProfile.id,
          wardrobe_item_id: slot.wardrobe_item_id,
          slot: slot.slot,
          sort_order: slot.sort_order,
          is_missing: false,
          item_snapshot: slot.item_snapshot,
        })),
      );

      if (insertSlotsErr) {
        return NextResponse.json({ error: insertSlotsErr.message }, { status: 400 });
      }
    }

    if (Object.keys(updates).length > 0) {
      const { data, error } = await ctx.supabase
        .from('outfits')
        .update(updates)
        .eq('id', outfitId)
        .eq('profile_id', ctx.activeProfile.id)
        .select('id')
        .maybeSingle();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      if (!data) {
        return NextResponse.json({ error: 'Outfit not found' }, { status: 404 });
      }
    }

    const outfit = await getSavedOutfitByIdForProfile(ctx.supabase, outfitId, ctx.activeProfile.id);
    if (!outfit) {
      return NextResponse.json({ error: 'Outfit not found' }, { status: 404 });
    }

    return NextResponse.json({ outfit }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update outfit';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id: outfitId } = await context.params;
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const { data, error } = await ctx.supabase
      .from('outfits')
      .delete()
      .eq('id', outfitId)
      .eq('profile_id', ctx.activeProfile.id)
      .select('id')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (!data) {
      return NextResponse.json({ error: 'Outfit not found' }, { status: 404 });
    }

    return NextResponse.json(
      { deletedId: outfitId },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete outfit';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
