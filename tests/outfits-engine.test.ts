import { describe, expect, it } from 'vitest';
import { RulesOutfitRecommender } from '@/features/outfits/engine/rules-recommender';
import type { WardrobeItem } from '@/features/wardrobe/types';

function makeWardrobeItem(
  id: string,
  overrides: Partial<WardrobeItem> &
    Pick<WardrobeItem, 'name' | 'category_slug' | 'subcategory_slug' | 'primary_color'>,
): WardrobeItem {
  return {
    id,
    profile_id: 'prof-test',
    category_id: `cat-${overrides.category_slug}`,
    subcategory_id: `sub-${overrides.subcategory_slug}`,
    category_name: overrides.category_slug,
    subcategory_name: overrides.subcategory_slug,
    secondary_color: null,
    style: 'Classic',
    pattern: 'Solid',
    occasions: ['Casual outing'],
    seasons: ['All-season'],
    material: 'Cotton',
    fit: 'Regular',
    status: 'clean',
    is_favorite: false,
    is_shared: false,
    archived_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    photos: [],
    ...overrides,
  };
}

const REALISTIC_WARDROBE: WardrobeItem[] = [
  makeWardrobeItem('top-oxford', {
    name: 'Crisp Poplin Oxford Shirt',
    category_slug: 'clothing',
    subcategory_slug: 'shirts',
    primary_color: 'Warm Cream',
    style: 'Classic',
    occasions: ['Office', 'Date', 'Family function'],
    fit: 'Tailored',
  }),
  makeWardrobeItem('top-tee', {
    name: 'Heavyweight Ivory Crew Tee',
    category_slug: 'clothing',
    subcategory_slug: 't-shirts',
    primary_color: 'Ivory',
    style: 'Minimal',
    occasions: ['Casual outing', 'College', 'Travel'],
    fit: 'Regular',
  }),
  makeWardrobeItem('top-kurta', {
    name: 'Embroidered Ivory Kurta Ensemble',
    category_slug: 'clothing',
    subcategory_slug: 'traditional-clothing',
    primary_color: 'Ivory',
    secondary_color: 'Champagne',
    style: 'Traditional',
    pattern: 'Embroidered',
    occasions: ['Wedding', 'Family function'],
  }),
  makeWardrobeItem('top-laundry', {
    name: 'Laundry Striped Shirt',
    category_slug: 'clothing',
    subcategory_slug: 'shirts',
    primary_color: 'Navy',
    status: 'laundry',
    occasions: ['Office'],
  }),
  makeWardrobeItem('top-archived', {
    name: 'Archived Neon Hoodie',
    category_slug: 'clothing',
    subcategory_slug: 'hoodies',
    primary_color: 'Crimson',
    archived_at: '2026-12-10T00:00:00Z',
    occasions: ['Casual outing'],
  }),
  makeWardrobeItem('bot-trousers', {
    name: 'Pleated Charcoal Wool Trousers',
    category_slug: 'clothing',
    subcategory_slug: 'trousers',
    primary_color: 'Charcoal',
    style: 'Formal',
    occasions: ['Office', 'Wedding', 'Date'],
    seasons: ['Autumn', 'Winter', 'All-season'],
    fit: 'Tailored',
  }),
  makeWardrobeItem('bot-jeans', {
    name: 'Selvedge Indigo Straight Jeans',
    category_slug: 'clothing',
    subcategory_slug: 'jeans',
    primary_color: 'Denim Indigo',
    style: 'Casual',
    occasions: ['Casual outing', 'College', 'Travel'],
  }),
  makeWardrobeItem('shoe-boots', {
    name: 'Chelsea Obsidian Leather Boots',
    category_slug: 'footwear',
    subcategory_slug: 'boots',
    primary_color: 'Obsidian Black',
    style: 'Classic',
    occasions: ['Office', 'Party', 'Date', 'Wedding'],
  }),
  makeWardrobeItem('shoe-sneakers', {
    name: 'Minimalist White Leather Sneakers',
    category_slug: 'footwear',
    subcategory_slug: 'sneakers',
    primary_color: 'Ivory',
    style: 'Minimal',
    occasions: ['Casual outing', 'College', 'Travel'],
  }),
  makeWardrobeItem('shoe-slippers', {
    name: 'Home Lounging Slippers',
    category_slug: 'footwear',
    subcategory_slug: 'slippers',
    primary_color: 'Charcoal',
    style: 'Casual',
    occasions: ['Casual outing'],
  }),
  makeWardrobeItem('out-coat', {
    name: 'Double-Breasted Camel Overcoat',
    category_slug: 'clothing',
    subcategory_slug: 'jackets',
    primary_color: 'Camel',
    style: 'Classic',
    occasions: ['Office', 'Date', 'Travel'],
    seasons: ['Winter', 'Autumn'],
  }),
  makeWardrobeItem('acc-watch', {
    name: 'Brushed Steel Chronograph Watch',
    category_slug: 'accessories',
    subcategory_slug: 'watches',
    primary_color: 'Silver Grey',
    style: 'Classic',
    occasions: ['Office', 'Wedding', 'Date'],
  }),
  makeWardrobeItem('bag-weekender', {
    name: 'Olive Canvas Backpack',
    category_slug: 'bags',
    subcategory_slug: 'backpacks',
    primary_color: 'Olive',
    style: 'Casual',
    occasions: ['College', 'Travel'],
  }),
  makeWardrobeItem('belt-calf', {
    name: 'Reversible Calfskin Dress Belt',
    category_slug: 'other-essentials',
    subcategory_slug: 'belts',
    primary_color: 'Obsidian Black',
    style: 'Formal',
    occasions: ['Office', 'Wedding'],
  }),
];

describe('RulesOutfitRecommender (Part 3A)', () => {
  const engine = new RulesOutfitRecommender();

  it('strictly excludes laundry and archived items', () => {
    const res = engine.recommend({
      items: REALISTIC_WARDROBE,
      preferences: { occasion: 'Office' },
      limit: 10,
    });

    const allReturnedIds = res.recommendations.flatMap((r) => r.slots.map((s) => s.item.id));
    expect(allReturnedIds).not.toContain('top-laundry');
    expect(allReturnedIds).not.toContain('top-archived');
    expect(res.excludedSummary.laundry).toBe(1);
    expect(res.excludedSummary.archived).toBe(1);
  });

  it('respects must-wear item and avoid colors/items constraints', () => {
    const res = engine.recommend({
      items: REALISTIC_WARDROBE,
      preferences: {
        mustWearItemId: 'top-tee',
        avoidColors: ['Charcoal'],
        avoidItemIds: ['shoe-slippers'],
      },
      limit: 5,
    });

    expect(res.recommendations.length).toBeGreaterThan(0);
    for (const rec of res.recommendations) {
      const ids = rec.slots.map((s) => s.item.id);
      const colors = rec.slots.map((s) => s.item.primary_color);
      expect(ids).toContain('top-tee');
      expect(ids).not.toContain('shoe-slippers');
      expect(colors).not.toContain('Charcoal');
    }
  });

  it('applies occasion matching and classic color compatibility rules', () => {
    const officeRes = engine.recommend({
      items: REALISTIC_WARDROBE,
      preferences: { occasion: 'Office', formality: 'formal', preferredColors: ['Warm Cream'] },
      limit: 3,
    });

    const topPickIds = officeRes.recommendations[0].slots.map((s) => s.item.id);
    expect(topPickIds).toContain('top-oxford');
    expect(topPickIds).toContain('bot-trousers');
    expect(topPickIds).toContain('shoe-boots');
    expect(officeRes.recommendations[0].reasons.join(' ')).toContain('Office');
  });

  it('penalizes recently worn items so fresh items rank higher', () => {
    const baseline = engine.recommend({
      items: REALISTIC_WARDROBE,
      preferences: { occasion: 'Office', formality: 'formal' },
      referenceDate: new Date('2026-12-16T00:00:00Z'),
      limit: 5,
    });
    const bestWithoutHistory = baseline.recommendations[0];
    expect(bestWithoutHistory.slots.some((s) => s.item.id === 'top-oxford')).toBe(true);

    const withRecentWear = engine.recommend({
      items: REALISTIC_WARDROBE,
      preferences: { occasion: 'Office', formality: 'formal' },
      wearHistory: [{ itemIds: ['top-oxford'], wornDate: '2026-12-15' }],
      referenceDate: new Date('2026-12-16T00:00:00Z'),
      limit: 5,
    });

    const oxfordRec = withRecentWear.recommendations.find((r) =>
      r.slots.some((s) => s.item.id === 'top-oxford'),
    );
    expect(oxfordRec?.scoreBreakdown.recencyPenalty).toBeGreaterThanOrEqual(18);
  });

  it('handles small wardrobes gracefully with clear missingHints', () => {
    const topsOnly = REALISTIC_WARDROBE.filter((i) => i.id === 'top-oxford');
    const res = engine.recommend({
      items: topsOnly,
      preferences: { occasion: 'Office' },
    });

    expect(res.recommendations.length).toBe(0);
    expect(res.missingHints.some((h) => /bottoms/i.test(h))).toBe(true);
    expect(res.missingHints.some((h) => /footwear/i.test(h))).toBe(true);
  });

  it('generates ranked outfits for 3 different occasions from the test wardrobe', () => {
    const occasions = ['Office', 'Wedding', 'Casual outing'] as const;

    for (const occasion of occasions) {
      const res = engine.recommend({
        items: REALISTIC_WARDROBE,
        preferences: { occasion },
        limit: 3,
      });

      expect(res.recommendations.length).toBeGreaterThan(0);
      expect(res.recommendations[0].reasons.length).toBeGreaterThan(0);

      const top = res.recommendations[0];
      console.info(
        `[3A-SAMPLE:${occasion}]`,
        JSON.stringify({
          title: top.title,
          score: top.score,
          slots: top.slots.map((s) => `${s.slot}:${s.item.name}`),
          reasons: top.reasons,
        }),
      );
    }
  });
});
