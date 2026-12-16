import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import {
  listWardrobeItemsForProfile,
  requireActiveWardrobeContext,
} from '@/features/wardrobe/server';
import { listOutfitHistoryForProfile } from '@/features/outfits/server';
import { getStylePreferencesForProfile } from '@/features/intelligence/server';
import { getOutfitRecommender } from '@/features/outfits/engine/rules-recommender';
import type { StylingPreferences } from '@/features/outfits/engine/types';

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
      preferences?: StylingPreferences;
      limit?: number;
    };

    const [items, history, learnedPreferences] = await Promise.all([
      listWardrobeItemsForProfile(ctx.supabase, ctx.activeProfile.id, { signUrls: false }),
      listOutfitHistoryForProfile(ctx.supabase, ctx.activeProfile.id, 60),
      getStylePreferencesForProfile(ctx.supabase, ctx.activeProfile.id),
    ]);

    const recommender = getOutfitRecommender();
    const result = recommender.recommend({
      items,
      preferences: body.preferences ?? {},
      wearHistory: history.map((h) => ({
        itemIds: h.item_ids ?? [],
        wornDate: h.worn_date,
      })),
      learnedPreferences,
      limit: Math.min(Math.max(body.limit ?? 5, 1), 10),
    });

    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate outfits';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
