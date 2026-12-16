import type { SupabaseClient } from '@supabase/supabase-js';
import {
  listOutfitHistoryForProfile,
  listSavedOutfitsForProfile,
} from '@/features/outfits/server';
import { listWardrobeItemsForProfile } from '@/features/wardrobe/server';
import { computeLearnedStyleFromSignals } from '@/features/intelligence/style-learner';
import type {
  CombinationPair,
  ComfortBias,
  LearnedStyleProfile,
  OutfitCalendarEntry,
  RecommendationFeedbackRecord,
  WeightMap,
} from '@/features/intelligence/types';

interface RawStyleRow {
  profile_id: string;
  learning_enabled: boolean;
  influence_weight: number | string;
  color_weights: WeightMap | null;
  style_weights: WeightMap | null;
  item_weights: WeightMap | null;
  accessory_weights: WeightMap | null;
  combination_pairs: CombinationPair[] | null;
  comfort_bias: ComfortBias;
  last_computed_at: string | null;
}

function hydrateStyleRow(row: RawStyleRow): LearnedStyleProfile {
  return {
    profile_id: row.profile_id,
    learning_enabled: Boolean(row.learning_enabled),
    influence_weight: Number(row.influence_weight ?? 0.7),
    color_weights: row.color_weights ?? {},
    style_weights: row.style_weights ?? {},
    item_weights: row.item_weights ?? {},
    accessory_weights: row.accessory_weights ?? {},
    combination_pairs: Array.isArray(row.combination_pairs) ? row.combination_pairs : [],
    comfort_bias: row.comfort_bias ?? 'balanced',
    last_computed_at: row.last_computed_at,
  };
}

export async function getStylePreferencesForProfile(
  supabase: SupabaseClient,
  profileId: string,
): Promise<LearnedStyleProfile | null> {
  const { data, error } = await supabase
    .from('style_preferences')
    .select(
      'profile_id, learning_enabled, influence_weight, color_weights, style_weights, item_weights, accessory_weights, combination_pairs, comfort_bias, last_computed_at',
    )
    .eq('profile_id', profileId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load style preferences: ${error.message}`);
  }

  if (!data) return null;
  return hydrateStyleRow(data as RawStyleRow);
}

export async function saveStylePreferencesForProfile(
  supabase: SupabaseClient,
  profile: LearnedStyleProfile,
): Promise<LearnedStyleProfile> {
  const { data, error } = await supabase
    .from('style_preferences')
    .upsert(
      {
        profile_id: profile.profile_id,
        learning_enabled: profile.learning_enabled,
        influence_weight: Math.max(0, Math.min(1.5, Number(profile.influence_weight.toFixed(2)))),
        color_weights: profile.color_weights,
        style_weights: profile.style_weights,
        item_weights: profile.item_weights,
        accessory_weights: profile.accessory_weights,
        combination_pairs: profile.combination_pairs,
        comfort_bias: profile.comfort_bias,
        last_computed_at: profile.last_computed_at,
      },
      { onConflict: 'profile_id' },
    )
    .select(
      'profile_id, learning_enabled, influence_weight, color_weights, style_weights, item_weights, accessory_weights, combination_pairs, comfort_bias, last_computed_at',
    )
    .single();

  if (error || !data) {
    throw new Error(`Failed to save style preferences: ${error?.message ?? 'Unknown error'}`);
  }

  return hydrateStyleRow(data as RawStyleRow);
}

export async function deleteStylePreferencesForProfile(
  supabase: SupabaseClient,
  profileId: string,
): Promise<void> {
  const { error } = await supabase
    .from('style_preferences')
    .delete()
    .eq('profile_id', profileId);

  if (error) {
    throw new Error(`Failed to delete learned style data: ${error.message}`);
  }
}

export async function listFeedbackForProfile(
  supabase: SupabaseClient,
  profileId: string,
): Promise<RecommendationFeedbackRecord[]> {
  const { data, error } = await supabase
    .from('recommendation_feedback')
    .select('id, profile_id, outfit_snapshot, item_ids, feedback_type, reason, created_at')
    .eq('profile_id', profileId)
    .order('created_at', { ascending: false })
    .limit(120);

  if (error) {
    throw new Error(`Failed to load recommendation feedback: ${error.message}`);
  }

  return (data ?? []) as RecommendationFeedbackRecord[];
}

export async function computeAndPersistStyleForProfile(
  supabase: SupabaseClient,
  profileId: string,
): Promise<LearnedStyleProfile> {
  const [items, outfits, wearHistory, feedback, existing] = await Promise.all([
    listWardrobeItemsForProfile(supabase, profileId, { signUrls: false }),
    listSavedOutfitsForProfile(supabase, profileId),
    listOutfitHistoryForProfile(supabase, profileId, 120),
    listFeedbackForProfile(supabase, profileId),
    getStylePreferencesForProfile(supabase, profileId),
  ]);

  const computed = computeLearnedStyleFromSignals({
    profileId,
    items,
    outfits,
    wearHistory,
    feedback,
    existingSettings: existing
      ? {
          learning_enabled: existing.learning_enabled,
          influence_weight: existing.influence_weight,
          comfort_bias: existing.comfort_bias,
        }
      : undefined,
  });

  return saveStylePreferencesForProfile(supabase, computed);
}

export async function listCalendarEntriesForProfile(
  supabase: SupabaseClient,
  profileId: string,
): Promise<OutfitCalendarEntry[]> {
  const { data, error } = await supabase
    .from('outfit_calendar')
    .select(
      'id, profile_id, planned_date, outfit_id, outfit_name, item_ids, occasion, notes, created_at, updated_at',
    )
    .eq('profile_id', profileId)
    .order('planned_date', { ascending: true });

  if (error) {
    throw new Error(`Failed to load outfit calendar: ${error.message}`);
  }

  return (data ?? []) as OutfitCalendarEntry[];
}
