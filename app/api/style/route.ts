import { NextResponse } from 'next/server';
import { toFriendlyApiError } from '@/lib/errors';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { requireActiveWardrobeContext } from '@/features/wardrobe/server';
import { buildEmptyLearnedStyle } from '@/features/intelligence/style-learner';
import {
  deleteStylePreferencesForProfile,
  getStylePreferencesForProfile,
  saveStylePreferencesForProfile,
} from '@/features/intelligence/server';
import type {
  CombinationPair,
  ComfortBias,
  LearnedStyleProfile,
  WeightMap,
} from '@/features/intelligence/types';

function sanitizeWeightMap(input: unknown): WeightMap {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const result: WeightMap = {};
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    const cleanedKey = key.trim();
    const num = Number(val);
    if (cleanedKey && Number.isFinite(num)) {
      result[cleanedKey] = Math.max(-12, Math.min(24, Math.round(num * 100) / 100));
    }
  }
  return result;
}

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const stored = await getStylePreferencesForProfile(ctx.supabase, ctx.activeProfile.id);
    return NextResponse.json(
      {
        stored: stored !== null,
        preferences: stored ?? buildEmptyLearnedStyle(ctx.activeProfile.id),
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load style preferences';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const body = (await request.json()) as {
      action?: 'reset';
      learning_enabled?: boolean;
      influence_weight?: number;
      color_weights?: WeightMap;
      style_weights?: WeightMap;
      item_weights?: WeightMap;
      accessory_weights?: WeightMap;
      combination_pairs?: CombinationPair[];
      comfort_bias?: ComfortBias;
    };

    if (body.action === 'reset') {
      const empty = buildEmptyLearnedStyle(ctx.activeProfile.id);
      const saved = await saveStylePreferencesForProfile(ctx.supabase, empty);
      return NextResponse.json({ stored: true, preferences: saved });
    }

    const current =
      (await getStylePreferencesForProfile(ctx.supabase, ctx.activeProfile.id)) ??
      buildEmptyLearnedStyle(ctx.activeProfile.id);

    const next: LearnedStyleProfile = {
      ...current,
      profile_id: ctx.activeProfile.id,
      learning_enabled:
        typeof body.learning_enabled === 'boolean'
          ? body.learning_enabled
          : current.learning_enabled,
      influence_weight:
        typeof body.influence_weight === 'number' && Number.isFinite(body.influence_weight)
          ? Math.max(0, Math.min(1.5, Math.round(body.influence_weight * 100) / 100))
          : current.influence_weight,
      color_weights:
        body.color_weights !== undefined
          ? sanitizeWeightMap(body.color_weights)
          : current.color_weights,
      style_weights:
        body.style_weights !== undefined
          ? sanitizeWeightMap(body.style_weights)
          : current.style_weights,
      item_weights:
        body.item_weights !== undefined
          ? sanitizeWeightMap(body.item_weights)
          : current.item_weights,
      accessory_weights:
        body.accessory_weights !== undefined
          ? sanitizeWeightMap(body.accessory_weights)
          : current.accessory_weights,
      combination_pairs: Array.isArray(body.combination_pairs)
        ? body.combination_pairs
            .filter(
              (p) =>
                typeof p?.itemAId === 'string' &&
                typeof p?.itemBId === 'string' &&
                Number.isFinite(Number(p.weight)),
            )
            .slice(0, 60)
        : current.combination_pairs,
      comfort_bias:
        body.comfort_bias === 'comfort' ||
        body.comfort_bias === 'balanced' ||
        body.comfort_bias === 'appearance'
          ? body.comfort_bias
          : current.comfort_bias,
    };

    const saved = await saveStylePreferencesForProfile(ctx.supabase, next);
    return NextResponse.json({ stored: true, preferences: saved });
  } catch (err) {
    return NextResponse.json(
      {
        error: toFriendlyApiError(
          'api.style.patch',
          err,
          'Could not save style preferences. Please try again.',
        ),
      },
      { status: 400 },
    );
  }
}

export async function DELETE() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    await deleteStylePreferencesForProfile(ctx.supabase, ctx.activeProfile.id);
    return NextResponse.json({
      deleted: true,
      preferences: buildEmptyLearnedStyle(ctx.activeProfile.id),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete learned data';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
