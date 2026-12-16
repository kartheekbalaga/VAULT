import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computeWardrobeAnalytics, formatCurrencyAmount } from '@/features/intelligence/analytics';
import {
  buildEmptyLearnedStyle,
  computeLearnedStyleFromSignals,
} from '@/features/intelligence/style-learner';
import { RulesOutfitRecommender } from '@/features/outfits/engine/rules-recommender';
import type { RecommendationFeedbackRecord } from '@/features/intelligence/types';
import type { OutfitHistoryRecord, SavedOutfit } from '@/features/outfits/types';
import type { WardrobeItem } from '@/features/wardrobe/types';

function makeItem(overrides: Partial<WardrobeItem> & { id: string; name: string }): WardrobeItem {
  return {
    profile_id: 'prof-a',
    category_id: 'cat-clothing',
    subcategory_id: 'sub-shirts',
    category_slug: 'clothing',
    category_name: 'Clothing',
    subcategory_slug: 'shirts',
    subcategory_name: 'Shirts',
    primary_color: 'Ivory',
    secondary_color: null,
    style: 'Classic',
    pattern: 'Solid',
    occasions: ['Office'],
    seasons: ['All-season'],
    material: 'Cotton',
    fit: 'Regular',
    purchase_price: null,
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

describe('Part 5A: Personal Style Intelligence & Ranking', () => {
  const topA = makeItem({
    id: 'top-ivory',
    name: 'Ivory Poplin Shirt',
    primary_color: 'Ivory',
    style: 'Classic',
    purchase_price: 2400,
  });
  const topB = makeItem({
    id: 'top-olive',
    name: 'Olive Linen Shirt',
    primary_color: 'Olive',
    style: 'Minimal',
    is_favorite: true,
    purchase_price: 3000,
  });
  const bottom = makeItem({
    id: 'bottom-chino',
    name: 'Warm Cream Chinos',
    subcategory_slug: 'trousers',
    subcategory_name: 'Trousers',
    primary_color: 'Warm Cream',
    style: 'Classic',
  });
  const shoe = makeItem({
    id: 'shoe-loafer',
    name: 'Chocolate Loafers',
    category_slug: 'footwear',
    category_name: 'Footwear',
    subcategory_slug: 'formal-shoes',
    subcategory_name: 'Formal Shoes',
    primary_color: 'Chocolate',
    style: 'Classic',
  });

  const wardrobe = [topA, topB, bottom, shoe];

  it('computes deterministic color, style, item, and pair weights from history, favorites, and feedback', () => {
    const savedOutfits: SavedOutfit[] = [
      {
        id: 'outfit-1',
        profile_id: 'prof-a',
        name: 'Weekend Olive',
        occasion: 'Casual outing',
        mood: 'Minimal',
        notes: null,
        is_shared: false,
        is_favorite: true,
        created_at: '2026-12-05T00:00:00Z',
        updated_at: '2026-12-05T00:00:00Z',
        items: [
          {
            id: 's1',
            outfit_id: 'outfit-1',
            profile_id: 'prof-a',
            wardrobe_item_id: 'top-olive',
            slot: 'top',
            sort_order: 0,
            is_missing: false,
            item_snapshot: {},
            health: 'ok',
            item: topB,
          },
          {
            id: 's2',
            outfit_id: 'outfit-1',
            profile_id: 'prof-a',
            wardrobe_item_id: 'bottom-chino',
            slot: 'bottom',
            sort_order: 1,
            is_missing: false,
            item_snapshot: {},
            health: 'ok',
            item: bottom,
          },
        ],
      },
    ];

    const history: OutfitHistoryRecord[] = [
      {
        id: 'h1',
        profile_id: 'prof-a',
        outfit_id: 'outfit-1',
        outfit_name: 'Weekend Olive',
        item_ids: ['top-olive', 'bottom-chino'],
        worn_date: '2026-12-10',
        created_at: '2026-12-10T09:00:00Z',
      },
    ];

    const feedback: RecommendationFeedbackRecord[] = [
      {
        id: 'fb1',
        profile_id: 'prof-a',
        outfit_snapshot: {},
        item_ids: ['top-olive', 'bottom-chino'],
        feedback_type: 'like',
        reason: null,
        created_at: '2026-12-11T09:00:00Z',
      },
      {
        id: 'fb2',
        profile_id: 'prof-a',
        outfit_snapshot: {},
        item_ids: ['top-ivory'],
        feedback_type: 'reject',
        reason: null,
        created_at: '2026-12-11T10:00:00Z',
      },
    ];

    const learned = computeLearnedStyleFromSignals({
      profileId: 'prof-a',
      items: wardrobe,
      outfits: savedOutfits,
      wearHistory: history,
      feedback,
    });

    expect(learned.color_weights['Olive']).toBeGreaterThan(0);
    expect(learned.color_weights['Ivory']).toBeLessThan(0);
    expect(learned.style_weights['Minimal']).toBeGreaterThan(0);
    expect(learned.item_weights['top-olive']).toBeGreaterThan(0);
    expect(learned.combination_pairs.some((p) => p.itemAId === 'bottom-chino' && p.itemBId === 'top-olive')).toBe(
      true,
    );
  });

  it('changes recommendation ranking when learned weights are active and restores default ranking exactly on reset or when learning is Off', () => {
    const engine = new RulesOutfitRecommender();
    const basePrefs = { occasion: 'Office', priority: 'balanced' as const, shuffleSeed: 0 };

    const defaultResult = engine.recommend({
      items: wardrobe,
      preferences: basePrefs,
      learnedPreferences: null,
    });

    const initialFirst = defaultResult.recommendations[0];
    const initialSecond = defaultResult.recommendations[1];
    expect(initialFirst).toBeDefined();
    expect(initialSecond).toBeDefined();
    const secondTop = initialSecond.slots.find((s) => s.slot === 'top')!.item;

    // Strong positive weights for whichever top ranked #2 by default -> flips it into #1
    const boostSecondLearned = {
      ...buildEmptyLearnedStyle('prof-a'),
      learning_enabled: true,
      influence_weight: 1.0,
      color_weights: { [secondTop.primary_color]: 10 },
      style_weights: { [secondTop.style]: 6 },
      item_weights: { [secondTop.id]: 8 },
    };

    const personalizedResult = engine.recommend({
      items: wardrobe,
      preferences: basePrefs,
      learnedPreferences: boostSecondLearned,
    });

    expect(personalizedResult.recommendations[0].title).toContain(secondTop.name);
    expect(personalizedResult.recommendations[0].title).not.toBe(initialFirst.title);
    expect(
      personalizedResult.recommendations[0].reasons.some((r) =>
        r.includes(`You often wear ${secondTop.primary_color}`),
      ),
    ).toBe(true);

    // Learning OFF must ignore learned weights completely and match default ranking identically
    const disabledResult = engine.recommend({
      items: wardrobe,
      preferences: basePrefs,
      learnedPreferences: { ...boostSecondLearned, learning_enabled: false },
    });

    expect(disabledResult.recommendations.map((r) => r.id)).toEqual(
      defaultResult.recommendations.map((r) => r.id),
    );
    expect(disabledResult.recommendations.map((r) => r.score)).toEqual(
      defaultResult.recommendations.map((r) => r.score),
    );

    // Resetting restores default ranking identically
    const resetResult = engine.recommend({
      items: wardrobe,
      preferences: basePrefs,
      learnedPreferences: buildEmptyLearnedStyle('prof-a'),
    });

    expect(resetResult.recommendations.map((r) => r.id)).toEqual(
      defaultResult.recommendations.map((r) => r.id),
    );
    expect(resetResult.recommendations.map((r) => r.score)).toEqual(
      defaultResult.recommendations.map((r) => r.score),
    );
  });

  it('deletes the style_preferences row from the database when DELETE /api/style is called', async () => {
    vi.resetModules();
    const deleteEq = vi.fn().mockResolvedValue({ error: null });
    const deleteFn = vi.fn().mockReturnValue({ eq: deleteEq });
    const fromMock = vi.fn().mockReturnValue({ delete: deleteFn });

    vi.doMock('@/lib/supabase/env', () => ({ isSupabaseConfigured: () => true }));
    vi.doMock('@/features/wardrobe/server', () => ({
      requireActiveWardrobeContext: async () => ({
        supabase: { from: fromMock },
        activeProfile: { id: 'prof-a', name: 'Aarav' },
      }),
    }));

    const { DELETE } = await import('@/app/api/style/route');
    const res = await DELETE();
    const json = (await res.json()) as { deleted: boolean };

    expect(res.status).toBe(200);
    expect(json.deleted).toBe(true);
    expect(fromMock).toHaveBeenCalledWith('style_preferences');
    expect(deleteEq).toHaveBeenCalledWith('profile_id', 'prof-a');
  });
});

describe('Part 5A: Wardrobe Analytics Accuracy & SQL RLS Coverage', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('matches real wardrobe counts, wears, duplicates, gaps, and cost-per-wear only for priced items', () => {
    const items: WardrobeItem[] = [
      makeItem({ id: '1', name: 'White Tee 1', subcategory_slug: 't-shirts', subcategory_name: 'T-Shirts', primary_color: 'Ivory', purchase_price: 1000 }),
      makeItem({ id: '2', name: 'White Tee 2', subcategory_slug: 't-shirts', subcategory_name: 'T-Shirts', primary_color: 'Ivory', purchase_price: null }),
      makeItem({ id: '3', name: 'Denim Jeans', subcategory_slug: 'jeans', subcategory_name: 'Jeans', primary_color: 'Denim Indigo', status: 'laundry', purchase_price: 3000 }),
      makeItem({ id: '4', name: 'Archived Blazer', archived_at: '2026-12-01T00:00:00Z', purchase_price: 5000 }),
    ];

    const history: OutfitHistoryRecord[] = [
      { id: 'h1', profile_id: 'prof-a', outfit_id: null, outfit_name: 'Look 1', item_ids: ['1', '3'], worn_date: '2026-12-01', created_at: '2026-12-01T00:00:00Z' },
      { id: 'h2', profile_id: 'prof-a', outfit_id: null, outfit_name: 'Look 2', item_ids: ['1'], worn_date: '2026-12-05', created_at: '2026-12-05T00:00:00Z' },
    ];

    const report = computeWardrobeAnalytics(items, history, 'INR');

    expect(report.totalActiveItems).toBe(3);
    expect(report.totalArchivedItems).toBe(1);
    expect(report.totalWearsRecorded).toBe(2);
    expect(report.statusCounts).toEqual({ clean: 2, worn: 0, laundry: 1 });
    expect(report.mostWorn[0]?.itemId).toBe('1');
    expect(report.mostWorn[0]?.wearCount).toBe(2);
    expect(report.duplicateHints.length).toBe(1);
    expect(report.duplicateHints[0]?.color).toBe('Ivory');

    // Only items 1 and 3 are active AND have purchase_price > 0
    expect(report.costPerWear).toHaveLength(2);
    const teeCpw = report.costPerWear.find((c) => c.itemId === '1');
    expect(teeCpw?.costPerWear).toBe(500);
    expect(formatCurrencyAmount(500, 'INR')).toContain('500');
  });

  it('enforces RLS on style_preferences and outfit_calendar in migration 0006 and SQL test', () => {
    const sqlPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '0006_style_intelligence_price_calendar.sql',
    );
    const sql = fs.readFileSync(sqlPath, 'utf8').toLowerCase();

    for (const tbl of ['style_preferences', 'outfit_calendar']) {
      expect(sql).toContain(`alter table public.${tbl} enable row level security`);
      expect(sql).toContain(`alter table public.${tbl} force row level security`);
      expect(sql).toContain(`public.owns_profile(profile_id)`);
    }

    const rlsTestPath = path.join(
      process.cwd(),
      'supabase',
      'tests',
      'phase5a_rls_isolation_test.sql',
    );
    const rlsTest = fs.readFileSync(rlsTestPath, 'utf8').toLowerCase();
    expect(rlsTest).toContain('style_preferences');
    expect(rlsTest).toContain('outfit_calendar');
    expect(rlsTest).toContain('rollback');
  });
});
