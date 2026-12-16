import type { LearnedStyleProfile, WeatherCondition } from '@/features/intelligence/types';
import type { WardrobeItem } from '@/features/wardrobe/types';
import type { OutfitSlot } from '@/features/outfits/types';
import { isFullLengthGarment, mapWardrobeItemToSlot } from './slot-mapper';
import type {
  OutfitRecommendation,
  OutfitRecommender,
  OutfitScoreBreakdown,
  RecommendationResult,
  RecommendInput,
  RecommendedSlot,
  StylingPreferences,
  WearHistoryEntry,
} from './types';

const NEUTRAL_COLORS = new Set([
  'obsidian black',
  'charcoal',
  'silver grey',
  'warm cream',
  'ivory',
  'champagne',
  'camel',
  'chocolate',
  'navy',
  'denim indigo',
]);

const CLASSIC_PAIRINGS: Record<string, string[]> = {
  navy: ['warm cream', 'ivory', 'champagne', 'camel', 'silver grey', 'denim indigo', 'burgundy'],
  'obsidian black': [
    'ivory',
    'warm cream',
    'charcoal',
    'silver grey',
    'champagne',
    'crimson',
    'emerald',
  ],
  charcoal: ['ivory', 'warm cream', 'silver grey', 'burgundy', 'blush rose', 'slate blue'],
  'warm cream': ['navy', 'olive', 'chocolate', 'camel', 'charcoal', 'obsidian black', 'burgundy'],
  ivory: ['navy', 'olive', 'camel', 'obsidian black', 'charcoal', 'emerald', 'burgundy'],
  olive: ['warm cream', 'ivory', 'chocolate', 'camel', 'obsidian black', 'denim indigo'],
  camel: ['ivory', 'warm cream', 'obsidian black', 'navy', 'chocolate', 'denim indigo'],
  burgundy: ['charcoal', 'ivory', 'warm cream', 'navy', 'obsidian black'],
  'denim indigo': ['ivory', 'warm cream', 'obsidian black', 'camel', 'olive', 'mustard'],
};

const FORMAL_SUBCATEGORIES = new Set([
  'shirts',
  'formal-wear',
  'trousers',
  'formal-shoes',
  'watches',
  'belts',
]);
const CASUAL_SUBCATEGORIES = new Set([
  't-shirts',
  'hoodies',
  'jeans',
  'shorts',
  'sneakers',
  'caps',
  'backpacks',
]);
const SPORTY_SUBCATEGORIES = new Set([
  't-shirts',
  'hoodies',
  'shorts',
  'sneakers',
  'caps',
  'backpacks',
]);
const TRADITIONAL_SUBCATEGORIES = new Set([
  'traditional-clothing',
  'sandals',
  'formal-shoes',
  'earrings',
  'necklaces',
  'bracelets',
]);

function norm(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

function deterministicHash(text: string, seed: number): number {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1000;
}

function computeRecencyDays(
  itemId: string,
  wearHistory: WearHistoryEntry[],
  referenceDate: Date,
): number | null {
  const refTime = referenceDate.getTime();
  let minDays: number | null = null;

  for (const entry of wearHistory) {
    if (!entry.itemIds.includes(itemId)) continue;
    const wornTime = new Date(`${entry.wornDate}T00:00:00Z`).getTime();
    if (Number.isNaN(wornTime)) continue;
    const diffDays = Math.floor((refTime - wornTime) / (1000 * 60 * 60 * 24));
    if (diffDays >= 0 && (minDays === null || diffDays < minDays)) {
      minDays = diffDays;
    }
  }

  return minDays;
}

function scoreColorCompatibility(
  slots: RecommendedSlot[],
  preferredColors: string[],
): { score: number; note: string | null } {
  const colors = slots.map((s) => norm(s.item.primary_color)).filter(Boolean);
  const uniqueColors = [...new Set(colors)];
  let score = 10;

  // Preferred color match
  const prefSet = new Set(preferredColors.map(norm));
  let matchedPreferred = 0;
  for (const c of uniqueColors) {
    if (prefSet.has(c)) matchedPreferred += 1;
  }
  score += matchedPreferred * 7;

  // Harmony between core pieces (top + bottom + footwear)
  const nonNeutral = uniqueColors.filter((c) => !NEUTRAL_COLORS.has(c));
  if (nonNeutral.length <= 1) {
    score += 10; // Cohesive neutral or single-accent palette
  } else if (nonNeutral.length === 2) {
    const [a, b] = nonNeutral;
    const isClassic = CLASSIC_PAIRINGS[a]?.includes(b) || CLASSIC_PAIRINGS[b]?.includes(a);
    score += isClassic ? 6 : -6;
  } else {
    score -= 10; // Too many competing bright colors
  }

  // Pairwise classic harmony bonus
  if (uniqueColors.length >= 2) {
    const [c1, c2] = uniqueColors;
    if (CLASSIC_PAIRINGS[c1]?.includes(c2) || CLASSIC_PAIRINGS[c2]?.includes(c1)) {
      score += 6;
    }
  }

  const displayPalette = [...new Set(slots.slice(0, 3).map((s) => s.item.primary_color))];
  const note = displayPalette.length > 0 ? `${displayPalette.join(' & ')} palette` : null;

  return { score, note };
}

function scorePairingAndStyle(
  slots: RecommendedSlot[],
  prefs: StylingPreferences,
): { pairingScore: number; styleScore: number; styleTag: string } {
  let pairingScore = 0;
  let styleScore = 0;

  const bySlot = new Map<OutfitSlot, WardrobeItem>();
  for (const s of slots) {
    if (!bySlot.has(s.slot)) bySlot.set(s.slot, s.item);
  }

  const top = bySlot.get('top');
  const bottom = bySlot.get('bottom');
  const footwear = bySlot.get('footwear');
  const accessory = bySlot.get('accessory');
  const belt = bySlot.get('belt');

  if (top && bottom) pairingScore += 12;
  else if (top && isFullLengthGarment(top)) pairingScore += 12;

  if (footwear) pairingScore += 10;
  if (accessory) pairingScore += 4;
  if (belt && bottom && bottom.subcategory_slug !== 'shorts') pairingScore += 3;

  // Prevent formal/slipper clashes or sporty/formal clashes
  if (top && footwear) {
    const topFormal =
      FORMAL_SUBCATEGORIES.has(top.subcategory_slug) || norm(top.style) === 'formal';
    const footCasual = footwear.subcategory_slug === 'slippers';
    if (topFormal && footCasual) {
      pairingScore -= 18;
    }
    if (
      topFormal &&
      (footwear.subcategory_slug === 'formal-shoes' || footwear.subcategory_slug === 'boots')
    ) {
      pairingScore += 8;
    }
  }

  // Formality, mood, and comfort vs appearance scoring
  const moodNorm = norm(prefs.mood);
  const formalityNorm = norm(prefs.formality);

  for (const { item } of slots) {
    const itemStyle = norm(item.style);
    if (moodNorm && itemStyle === moodNorm) {
      styleScore += 6;
    }
    if (formalityNorm === 'formal' && FORMAL_SUBCATEGORIES.has(item.subcategory_slug)) {
      styleScore += 5;
    } else if (formalityNorm === 'casual' && CASUAL_SUBCATEGORIES.has(item.subcategory_slug)) {
      styleScore += 5;
    } else if (
      formalityNorm === 'traditional' &&
      TRADITIONAL_SUBCATEGORIES.has(item.subcategory_slug)
    ) {
      styleScore += 7;
    } else if (
      formalityNorm === 'smart-casual' &&
      (itemStyle === 'smart-casual' || itemStyle === 'classic' || itemStyle === 'minimal')
    ) {
      styleScore += 5;
    }

    if (prefs.priority === 'comfort') {
      if (
        norm(item.fit) === 'relaxed' ||
        norm(item.fit) === 'oversized' ||
        norm(item.fit) === 'regular'
      ) {
        styleScore += 3;
      }
      if (SPORTY_SUBCATEGORIES.has(item.subcategory_slug)) styleScore += 2;
    } else if (prefs.priority === 'appearance') {
      if (norm(item.fit) === 'tailored' || norm(item.fit) === 'slim') {
        styleScore += 4;
      }
      if (item.subcategory_slug === 'watches' || item.subcategory_slug === 'jackets') {
        styleScore += 3;
      }
    }

    if (item.status === 'clean') {
      styleScore += 3;
    }
  }

  const styleTag =
    prefs.mood ||
    (prefs.formality ? prefs.formality.replace('-', ' ') : null) ||
    top?.style ||
    'Curated';

  return { pairingScore, styleScore, styleTag };
}

function scoreWeatherMatch(
  slots: RecommendedSlot[],
  weather: WeatherCondition | null | undefined,
): { score: number; reason: string | null } {
  if (!weather) return { score: 0, reason: null };

  let score = 0;
  for (const { item } of slots) {
    const sub = item.subcategory_slug;
    const mat = norm(item.material);
    const seasons = item.seasons.map(norm);

    if (weather === 'cold') {
      if (['sweaters', 'jackets', 'hoodies', 'boots'].includes(sub)) score += 8;
      if (seasons.includes('winter') || seasons.includes('autumn')) score += 5;
      if (mat.includes('wool') || mat.includes('fleece') || mat.includes('cashmere')) score += 4;
      if (['shorts', 'sandals', 'slippers'].includes(sub)) score -= 14;
    } else if (weather === 'cool') {
      if (['jackets', 'hoodies', 'sweaters', 'trousers', 'jeans'].includes(sub)) score += 5;
      if (seasons.includes('autumn') || seasons.includes('spring')) score += 4;
      if (['shorts', 'slippers'].includes(sub)) score -= 6;
    } else if (weather === 'mild') {
      if (seasons.includes('spring') || seasons.includes('all-season')) score += 3;
    } else if (weather === 'warm') {
      if (seasons.includes('summer') || seasons.includes('spring')) score += 5;
      if (mat.includes('cotton') || mat.includes('linen')) score += 3;
      if (['jackets', 'sweaters', 'boots'].includes(sub)) score -= 8;
    } else if (weather === 'hot') {
      if (seasons.includes('summer')) score += 6;
      if (mat.includes('linen') || mat.includes('cotton')) score += 5;
      if (['t-shirts', 'shorts', 'sandals', 'sunglasses', 'caps'].includes(sub)) score += 5;
      if (['jackets', 'sweaters', 'hoodies', 'boots'].includes(sub)) score -= 14;
    } else if (weather === 'rainy') {
      if (seasons.includes('monsoon')) score += 6;
      if (['jackets', 'boots', 'sneakers'].includes(sub)) score += 6;
      if (['sandals', 'slippers'].includes(sub) || mat.includes('suede') || mat.includes('silk')) {
        score -= 10;
      }
    }
  }

  const labelMap: Record<WeatherCondition, string> = {
    cold: 'cold weather layering',
    cool: 'cool weather',
    mild: 'mild weather',
    warm: 'warm weather',
    hot: 'hot weather breathability',
    rainy: 'rainy weather',
  };

  return {
    score,
    reason: score > 0 ? `Adapted for ${labelMap[weather]}` : null,
  };
}

function scoreLearnedPreferences(
  slots: RecommendedSlot[],
  learned: LearnedStyleProfile | null | undefined,
): { score: number; reason: string | null } {
  if (!learned || !learned.learning_enabled || learned.influence_weight <= 0) {
    return { score: 0, reason: null };
  }

  const weightLookup = (map: Record<string, number>, key: string): number => {
    const direct = map[key];
    if (typeof direct === 'number') return direct;
    const lowered = norm(key);
    for (const [k, v] of Object.entries(map)) {
      if (norm(k) === lowered) return v;
    }
    return 0;
  };

  let rawScore = 0;
  let topColor: { name: string; contrib: number } | null = null;
  let topStyle: { name: string; contrib: number } | null = null;
  let pairHits = 0;

  for (const { item } of slots) {
    const cWeight = weightLookup(learned.color_weights, item.primary_color);
    if (cWeight !== 0) {
      rawScore += cWeight;
      if (cWeight > 0 && (!topColor || cWeight > topColor.contrib)) {
        topColor = { name: item.primary_color, contrib: cWeight };
      }
    }

    const sWeight = weightLookup(learned.style_weights, item.style);
    if (sWeight !== 0) {
      rawScore += sWeight;
      if (sWeight > 0 && (!topStyle || sWeight > topStyle.contrib)) {
        topStyle = { name: item.style, contrib: sWeight };
      }
    }

    const iWeight = learned.item_weights[item.id] ?? 0;
    rawScore += iWeight;

    const accWeight = learned.accessory_weights[item.id] ?? 0;
    rawScore += accWeight * 0.5;
  }

  // Combination pairs from user's favorite / worn outfits
  const slotIdSet = new Set(slots.map((s) => s.item.id));
  for (const pair of learned.combination_pairs) {
    if (slotIdSet.has(pair.itemAId) && slotIdSet.has(pair.itemBId)) {
      rawScore += pair.weight;
      if (pair.weight > 0) pairHits += 1;
    }
  }

  const weighted = Math.round(rawScore * learned.influence_weight * 10) / 10;
  if (weighted <= 0) {
    return { score: weighted, reason: null };
  }

  if (topColor) {
    return {
      score: weighted,
      reason: `You often wear ${topColor.name}`,
    };
  }
  if (pairHits > 0) {
    return {
      score: weighted,
      reason: 'Pairs pieces you frequently wear together',
    };
  }
  if (topStyle) {
    return {
      score: weighted,
      reason: `Reflects your preference for ${topStyle.name} looks`,
    };
  }

  return {
    score: weighted,
    reason: 'Matches pieces you frequently choose',
  };
}

export class RulesOutfitRecommender implements OutfitRecommender {
  readonly engineName = 'deterministic-rules-v1';

  recommend(input: RecommendInput): RecommendationResult {
    const {
      items,
      preferences,
      wearHistory = [],
      learnedPreferences = null,
      referenceDate = new Date(),
      limit = 5,
    } = input;

    const avoidColorSet = new Set((preferences.avoidColors ?? []).map(norm));
    const avoidItemSet = new Set(preferences.avoidItemIds ?? []);

    let archivedExcluded = 0;
    let laundryExcluded = 0;
    let avoidedExcluded = 0;

    const eligible: WardrobeItem[] = [];

    for (const item of items) {
      if (item.archived_at) {
        archivedExcluded += 1;
        continue;
      }
      if (item.status === 'laundry') {
        laundryExcluded += 1;
        continue;
      }
      const hasAvoidColor =
        avoidColorSet.has(norm(item.primary_color)) ||
        (item.secondary_color ? avoidColorSet.has(norm(item.secondary_color)) : false);
      if (avoidItemSet.has(item.id) || hasAvoidColor) {
        avoidedExcluded += 1;
        continue;
      }
      eligible.push(item);
    }

    const bySlot = new Map<OutfitSlot, WardrobeItem[]>();
    for (const item of eligible) {
      const slot = mapWardrobeItemToSlot(item);
      const list = bySlot.get(slot) ?? [];
      list.push(item);
      bySlot.set(slot, list);
    }

    const missingHints: string[] = [];
    const tops = bySlot.get('top') ?? [];
    const bottoms = bySlot.get('bottom') ?? [];
    const footwear = bySlot.get('footwear') ?? [];
    const outerwear = bySlot.get('outerwear') ?? [];
    const accessories = bySlot.get('accessory') ?? [];
    const bags = bySlot.get('bag') ?? [];
    const belts = bySlot.get('belt') ?? [];

    if (tops.length === 0) {
      missingHints.push('Add tops (shirts, t-shirts, dresses, or hoodies) to build outfits.');
    }
    if (bottoms.length === 0 && !tops.some(isFullLengthGarment)) {
      missingHints.push('Add bottoms (jeans, trousers, or shorts) to pair with your tops.');
    }
    if (footwear.length === 0) {
      missingHints.push('Add footwear to get complete head-to-toe outfits.');
    }

    const mustWearItem = preferences.mustWearItemId
      ? (eligible.find((item) => item.id === preferences.mustWearItemId) ?? null)
      : null;

    if (preferences.mustWearItemId && !mustWearItem) {
      missingHints.push(
        'Your selected must-wear item is currently in laundry, archived, or excluded.',
      );
    }

    // Build candidate outfit combinations
    const candidates: OutfitRecommendation[] = [];
    const seenSignatures = new Set<string>();

    const mustSlot = mustWearItem ? mapWardrobeItemToSlot(mustWearItem) : null;

    const baseTops = mustWearItem && mustSlot === 'top' ? [mustWearItem] : tops.slice(0, 12);
    const topPool = baseTops;
    const bottomPool: (WardrobeItem | null)[] =
      mustWearItem && mustSlot === 'bottom'
        ? [mustWearItem]
        : bottoms.length > 0
          ? bottoms.slice(0, 10)
          : [null];
    const footwearPool: (WardrobeItem | null)[] =
      mustWearItem && mustSlot === 'footwear'
        ? [mustWearItem]
        : footwear.length > 0
          ? footwear.slice(0, 8)
          : [null];

    const seed = preferences.shuffleSeed ?? 0;

    for (const top of topPool) {
      const fullLength = isFullLengthGarment(top);
      const validBottoms = fullLength ? [null] : bottomPool;

      for (const bottom of validBottoms) {
        if (!fullLength && !bottom && tops.length > 0 && footwear.length === 0) {
          continue;
        }

        for (const shoe of footwearPool) {
          const slots: RecommendedSlot[] = [{ slot: 'top', item: top }];
          if (bottom) slots.push({ slot: 'bottom', item: bottom });
          if (shoe) slots.push({ slot: 'footwear', item: shoe });

          // Optional outerwear for colder/rainy weather or formal/streetwear looks
          if (
            outerwear.length > 0 &&
            (norm(preferences.season) === 'winter' ||
              norm(preferences.season) === 'autumn' ||
              preferences.weatherCondition === 'cold' ||
              preferences.weatherCondition === 'cool' ||
              preferences.weatherCondition === 'rainy' ||
              norm(preferences.mood) === 'streetwear' ||
              norm(preferences.formality) === 'formal')
          ) {
            const jacket = outerwear[seed % outerwear.length];
            slots.push({ slot: 'outerwear', item: jacket });
          }

          // Optional best matching accessory
          if (accessories.length > 0) {
            const acc = accessories[(seed + candidates.length) % accessories.length];
            slots.push({ slot: 'accessory', item: acc });
          }

          // Optional belt when trousers/jeans are worn
          if (belts.length > 0 && bottom && bottom.subcategory_slug !== 'shorts') {
            slots.push({ slot: 'belt', item: belts[0] });
          }

          // Optional bag for travel / college / office
          if (
            bags.length > 0 &&
            ['college', 'office', 'travel'].includes(norm(preferences.occasion))
          ) {
            slots.push({ slot: 'bag', item: bags[0] });
          }

          // Enforce must-wear item constraint strictly
          if (mustWearItem) {
            const mustSlot = mapWardrobeItemToSlot(mustWearItem);
            const alreadyIncluded = slots.some((s) => s.item.id === mustWearItem.id);
            if (!alreadyIncluded) {
              const existingIdx = slots.findIndex((s) => s.slot === mustSlot);
              if (existingIdx >= 0) {
                slots[existingIdx] = { slot: mustSlot, item: mustWearItem };
              } else {
                slots.push({ slot: mustSlot, item: mustWearItem });
              }
            }
          }

          // Require at least 2 distinct items unless it's a dress + shoes/accessory
          const uniqueIds = [...new Set(slots.map((s) => s.item.id))];
          if (uniqueIds.length < 2) continue;

          const sig = [...uniqueIds].sort().join('|');
          if (seenSignatures.has(sig)) continue;
          seenSignatures.add(sig);

          // Compute all scoring components
          const colorEval = scoreColorCompatibility(slots, preferences.preferredColors ?? []);
          const { pairingScore, styleScore, styleTag } = scorePairingAndStyle(slots, preferences);

          let occasionScore = 0;
          if (preferences.occasion) {
            const targetOcc = norm(preferences.occasion);
            for (const s of slots) {
              if (s.item.occasions.some((o) => norm(o) === targetOcc)) {
                occasionScore += 8;
              }
            }
          }

          let seasonScore = 0;
          if (preferences.season) {
            const targetSeason = norm(preferences.season);
            for (const s of slots) {
              if (
                s.item.seasons.some(
                  (sea) => norm(sea) === targetSeason || norm(sea) === 'all-season',
                )
              ) {
                seasonScore += 5;
              }
            }
          }

          let recencyPenalty = 0;
          let recentlyWornHits = 0;
          for (const s of slots) {
            const daysAgo = computeRecencyDays(s.item.id, wearHistory, referenceDate);
            if (daysAgo !== null) {
              if (daysAgo <= 1) {
                recencyPenalty += 18;
                recentlyWornHits += 1;
              } else if (daysAgo <= 4) {
                recencyPenalty += 10;
                recentlyWornHits += 1;
              } else if (daysAgo <= 7) {
                recencyPenalty += 5;
                recentlyWornHits += 1;
              }
            }
          }

          const weatherEval = scoreWeatherMatch(slots, preferences.weatherCondition);
          const learnedEval = scoreLearnedPreferences(slots, learnedPreferences);

          const total =
            colorEval.score +
            pairingScore +
            occasionScore +
            seasonScore +
            styleScore +
            weatherEval.score +
            learnedEval.score -
            recencyPenalty;

          const scoreBreakdown: OutfitScoreBreakdown = {
            colorScore: colorEval.score,
            pairingScore,
            occasionScore,
            seasonScore,
            styleScore,
            weatherScore: weatherEval.score,
            learnedScore: learnedEval.score,
            recencyPenalty,
            total,
          };

          const reasons: string[] = [];
          if (preferences.occasion && occasionScore > 0) {
            reasons.push(`Tailored for ${preferences.occasion}`);
          }
          if (weatherEval.reason) {
            reasons.push(weatherEval.reason);
          }
          if (learnedEval.reason) {
            reasons.push(learnedEval.reason);
          }
          if (colorEval.note) {
            reasons.push(colorEval.note);
          }
          if (preferences.season && seasonScore > 0) {
            reasons.push(`Suited for ${preferences.season}`);
          }
          if (mustWearItem) {
            reasons.push(`Built around ${mustWearItem.name}`);
          }
          if (recentlyWornHits === 0) {
            reasons.push('Fresh rotation (no recently worn pieces)');
          } else {
            reasons.push('Includes a recently worn piece (penalized)');
          }

          const title = bottom
            ? `${top.name} + ${bottom.name}`
            : shoe
              ? `${top.name} + ${shoe.name}`
              : top.name;

          candidates.push({
            id: `rec-${sig.slice(0, 18)}-${deterministicHash(sig, seed)}`,
            title,
            styleTag,
            score: total,
            slots,
            reasons,
            scoreBreakdown,
          });
        }
      }
    }

    // Sort by score descending, breaking near-ties with shuffleSeed for varied shuffles
    candidates.sort((a, b) => {
      const diff = b.score - a.score;
      if (a.scoreBreakdown.learnedScore !== b.scoreBreakdown.learnedScore && diff !== 0) {
        return diff;
      }
      if (Math.abs(diff) > 3) return diff;
      const ha = deterministicHash(a.id, seed);
      const hb = deterministicHash(b.id, seed);
      return hb - ha;
    });

    // Diversify top picks so consecutive cards don't repeat the exact same top when alternatives exist
    const selected: OutfitRecommendation[] = [];
    const usedTopIds = new Set<string>();

    for (const cand of candidates) {
      if (selected.length >= limit) break;
      const topSlot = cand.slots.find((s) => s.slot === 'top');
      if (topSlot && usedTopIds.has(topSlot.item.id) && candidates.length > limit) {
        continue;
      }
      if (topSlot) usedTopIds.add(topSlot.item.id);
      selected.push(cand);
    }

    for (const cand of candidates) {
      if (selected.length >= limit) break;
      if (!selected.some((s) => s.id === cand.id)) {
        selected.push(cand);
      }
    }

    return {
      recommendations: selected,
      missingHints,
      excludedSummary: {
        archived: archivedExcluded,
        laundry: laundryExcluded,
        avoided: avoidedExcluded,
      },
    };
  }
}

export function getOutfitRecommender(): OutfitRecommender {
  return new RulesOutfitRecommender();
}
