import type { SavedOutfit, OutfitHistoryRecord } from '@/features/outfits/types';
import type { WardrobeItem } from '@/features/wardrobe/types';
import type {
  CombinationPair,
  ComfortBias,
  LearnedStyleProfile,
  RecommendationFeedbackRecord,
  WeightMap,
} from '@/features/intelligence/types';

function bumpWeight(map: WeightMap, key: string | null | undefined, delta: number): void {
  if (!key) return;
  const cleaned = key.trim();
  if (!cleaned) return;
  const next = Number(((map[cleaned] ?? 0) + delta).toFixed(2));
  const clamped = Math.max(-12, Math.min(24, next));
  if (clamped === 0) {
    delete map[cleaned];
  } else {
    map[cleaned] = clamped;
  }
}

function isAccessoryCategory(item: WardrobeItem): boolean {
  return (
    item.category_slug === 'accessories' ||
    item.category_slug === 'bags' ||
    item.subcategory_slug === 'belts'
  );
}

function bumpPair(pairMap: Map<string, number>, idA: string, idB: string, delta: number): void {
  if (!idA || !idB || idA === idB) return;
  const [first, second] = idA < idB ? [idA, idB] : [idB, idA];
  const key = `${first}::${second}`;
  const next = Number(((pairMap.get(key) ?? 0) + delta).toFixed(2));
  const clamped = Math.max(-8, Math.min(18, next));
  if (clamped === 0) {
    pairMap.delete(key);
  } else {
    pairMap.set(key, clamped);
  }
}

function addCombinationPairsForItems(
  pairMap: Map<string, number>,
  itemIds: string[],
  delta: number,
): void {
  const unique = [...new Set(itemIds)];
  for (let i = 0; i < unique.length; i += 1) {
    for (let j = i + 1; j < unique.length; j += 1) {
      bumpPair(pairMap, unique[i], unique[j], delta);
    }
  }
}

export function buildEmptyLearnedStyle(profileId: string): LearnedStyleProfile {
  return {
    profile_id: profileId,
    learning_enabled: true,
    influence_weight: 0.7,
    color_weights: {},
    style_weights: {},
    item_weights: {},
    accessory_weights: {},
    combination_pairs: [],
    comfort_bias: 'balanced',
    last_computed_at: null,
  };
}

export interface ComputeSignalsInput {
  profileId: string;
  items: WardrobeItem[];
  outfits: SavedOutfit[];
  wearHistory: OutfitHistoryRecord[];
  feedback: RecommendationFeedbackRecord[];
  existingSettings?: Partial<
    Pick<LearnedStyleProfile, 'learning_enabled' | 'influence_weight' | 'comfort_bias'>
  >;
  now?: Date;
}

/**
 * Deterministic counting and weighting engine (no AI).
 * Aggregates signals from favorites, worn history, and recommendation likes/rejects.
 */
export function computeLearnedStyleFromSignals(input: ComputeSignalsInput): LearnedStyleProfile {
  const {
    profileId,
    items,
    outfits,
    wearHistory,
    feedback,
    existingSettings,
    now = new Date(),
  } = input;

  const itemsById = new Map(items.map((item) => [item.id, item]));
  const colorWeights: WeightMap = {};
  const styleWeights: WeightMap = {};
  const itemWeights: WeightMap = {};
  const accessoryWeights: WeightMap = {};
  const pairMap = new Map<string, number>();

  let comfortSignals = 0;
  let appearanceSignals = 0;

  const applyItemSignal = (item: WardrobeItem, itemDelta: number, attrDelta: number) => {
    bumpWeight(itemWeights, item.id, itemDelta);
    if (isAccessoryCategory(item)) {
      bumpWeight(accessoryWeights, item.id, itemDelta);
    }
    bumpWeight(colorWeights, item.primary_color, attrDelta);
    if (item.secondary_color) {
      bumpWeight(colorWeights, item.secondary_color, attrDelta * 0.5);
    }
    bumpWeight(styleWeights, item.style, attrDelta);

    const fitNorm = item.fit?.toLowerCase() ?? '';
    if (fitNorm === 'relaxed' || fitNorm === 'oversized') {
      comfortSignals += attrDelta;
    } else if (fitNorm === 'tailored' || fitNorm === 'slim') {
      appearanceSignals += attrDelta;
    }
  };

  // 1. Favorite wardrobe items
  for (const item of items) {
    if (item.archived_at) continue;
    if (item.is_favorite) {
      applyItemSignal(item, 2, 1.5);
    }
  }

  // 2. Favorite outfits & their combinations
  for (const outfit of outfits) {
    if (!outfit.is_favorite) continue;
    const slotItemIds: string[] = [];
    for (const slot of outfit.items) {
      if (!slot.wardrobe_item_id) continue;
      slotItemIds.push(slot.wardrobe_item_id);
      const item = itemsById.get(slot.wardrobe_item_id);
      if (item && !item.archived_at) {
        applyItemSignal(item, 2.5, 1.5);
      }
    }
    if (outfit.mood) {
      bumpWeight(styleWeights, outfit.mood, 2);
    }
    addCombinationPairsForItems(pairMap, slotItemIds, 2);
  }

  // 3. Outfit wear history
  for (const entry of wearHistory) {
    for (const itemId of entry.item_ids) {
      const item = itemsById.get(itemId);
      if (item && !item.archived_at) {
        applyItemSignal(item, 2.5, 1.5);
      }
    }
    addCombinationPairsForItems(pairMap, entry.item_ids, 2);
  }

  // 4. Recommendation feedback (likes & rejects)
  for (const fb of feedback) {
    const sign = fb.feedback_type === 'like' ? 1 : -1;
    const itemDelta = sign * 2;
    const attrDelta = sign * 1.2;

    for (const itemId of fb.item_ids) {
      const item = itemsById.get(itemId);
      if (item && !item.archived_at) {
        applyItemSignal(item, itemDelta, attrDelta);
      }
    }
    addCombinationPairsForItems(pairMap, fb.item_ids, sign * 1.5);
  }

  const combinationPairs: CombinationPair[] = [...pairMap.entries()]
    .filter(([, weight]) => weight !== 0)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 60)
    .map(([key, weight]) => {
      const [itemAId, itemBId] = key.split('::');
      return { itemAId, itemBId, weight };
    });

  let inferredBias: ComfortBias = 'balanced';
  if (comfortSignals >= appearanceSignals + 3) inferredBias = 'comfort';
  else if (appearanceSignals >= comfortSignals + 3) inferredBias = 'appearance';

  return {
    profile_id: profileId,
    learning_enabled: existingSettings?.learning_enabled ?? true,
    influence_weight:
      typeof existingSettings?.influence_weight === 'number'
        ? Math.max(0, Math.min(1.5, existingSettings.influence_weight))
        : 0.7,
    color_weights: sortWeightMap(colorWeights),
    style_weights: sortWeightMap(styleWeights),
    item_weights: sortWeightMap(itemWeights),
    accessory_weights: sortWeightMap(accessoryWeights),
    combination_pairs: combinationPairs,
    comfort_bias: existingSettings?.comfort_bias ?? inferredBias,
    last_computed_at: now.toISOString(),
  };
}

function sortWeightMap(map: WeightMap): WeightMap {
  return Object.fromEntries(
    Object.entries(map).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])),
  );
}
