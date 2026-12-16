import type { WardrobeItem } from '@/features/wardrobe/types';
import type { OutfitSlot } from '@/features/outfits/types';
import { mapWardrobeItemToSlot } from './slot-mapper';

export interface ComplementaryAccessorySuggestion {
  item: WardrobeItem;
  slot: OutfitSlot;
  score: number;
  reason: string;
}

const ACCESSORY_SLOTS = new Set<OutfitSlot>(['accessory', 'belt', 'bag', 'other']);

const NEUTRAL_METALS_AND_TONES = new Set([
  'obsidian black',
  'charcoal',
  'silver grey',
  'champagne',
  'chocolate',
  'warm cream',
  'ivory',
  'camel',
]);

function norm(v: string | null | undefined): string {
  return (v ?? '').trim().toLowerCase();
}

export function suggestComplementaryAccessories(params: {
  currentItems: WardrobeItem[];
  wardrobeItems: WardrobeItem[];
  occasion?: string | null;
  limit?: number;
}): ComplementaryAccessorySuggestion[] {
  const { currentItems, wardrobeItems, occasion, limit = 6 } = params;
  const currentIds = new Set(currentItems.map((i) => i.id));
  const currentColors = new Set(currentItems.map((i) => norm(i.primary_color)));
  const currentStyles = new Set(currentItems.map((i) => norm(i.style)));
  const occasionNorm = norm(occasion);

  const suggestions: ComplementaryAccessorySuggestion[] = [];

  for (const candidate of wardrobeItems) {
    if (candidate.archived_at || candidate.status === 'laundry') continue;
    if (currentIds.has(candidate.id)) continue;

    const slot = mapWardrobeItemToSlot(candidate);
    if (!ACCESSORY_SLOTS.has(slot)) continue;

    let score = 10;
    const reasons: string[] = [];

    const candColor = norm(candidate.primary_color);
    if (currentColors.has(candColor)) {
      score += 12;
      reasons.push(`Matches your ${candidate.primary_color} tones`);
    } else if (NEUTRAL_METALS_AND_TONES.has(candColor)) {
      score += 9;
      reasons.push(`Versatile ${candidate.primary_color} finish`);
    }

    if (occasionNorm && candidate.occasions.some((o) => norm(o) === occasionNorm)) {
      score += 10;
      reasons.push(`Suited for ${occasion}`);
    }

    if (currentStyles.has(norm(candidate.style))) {
      score += 6;
      reasons.push(`Aligns with ${candidate.style} styling`);
    }

    if (candidate.status === 'clean') {
      score += 3;
    }

    suggestions.push({
      item: candidate,
      slot,
      score,
      reason: reasons[0] ?? `Complements your ${candidate.subcategory_name.toLowerCase()}`,
    });
  }

  suggestions.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
  return suggestions.slice(0, limit);
}
