import { beforeEach, describe, expect, it, vi } from 'vitest';
import { detectRepetitionWarnings } from '@/features/intelligence/calendar';
import type { OutfitCalendarEntry } from '@/features/intelligence/types';
import { RulesOutfitRecommender } from '@/features/outfits/engine/rules-recommender';
import type { OutfitHistoryRecord } from '@/features/outfits/types';
import type { WardrobeItem } from '@/features/wardrobe/types';
import { OpenMeteoWeatherProvider, mapTemperatureAndCodeToWeather } from '@/lib/weather/open-meteo';
import { createManualWeatherSnapshot, formatWeatherTemp } from '@/lib/weather/weather-provider';

function makeItem(overrides: Partial<WardrobeItem> & { id: string; name: string }): WardrobeItem {
  return {
    profile_id: 'prof-a',
    category_id: 'cat-1',
    subcategory_id: 'sub-1',
    category_slug: 'clothing',
    category_name: 'Clothing',
    subcategory_slug: 'shirts',
    subcategory_name: 'Shirts',
    primary_color: 'Navy',
    secondary_color: null,
    style: 'Classic',
    pattern: 'Solid',
    occasions: ['Office'],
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

describe('Part 5A: Weather Provider & Recommendation Fallback', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('maps Open-Meteo temperatures & weather codes cleanly into Celsius and Fahrenheit', () => {
    const rainy = mapTemperatureAndCodeToWeather(22, 61, 'Mumbai');
    expect(rainy.condition).toBe('rainy');
    expect(rainy.suggestedSeason).toBe('Monsoon');
    expect(formatWeatherTemp(rainy, 'C')).toBe('22°C');
    expect(formatWeatherTemp(rainy, 'F')).toBe('72°F');

    const cold = mapTemperatureAndCodeToWeather(7, 0, 'Shimla');
    expect(cold.condition).toBe('cold');
    expect(cold.suggestedSeason).toBe('Winter');

    const manualHot = createManualWeatherSnapshot('hot');
    expect(manualHot.source).toBe('manual');
    expect(manualHot.condition).toBe('hot');
  });

  it('returns null gracefully from OpenMeteoWeatherProvider and degrades cleanly on GET /api/weather', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network offline')));

    const provider = new OpenMeteoWeatherProvider();
    const resNull = await provider.getCurrentWeather({ latitude: 19.07, longitude: 72.87 });
    expect(resNull).toBeNull();

    vi.doMock('@/lib/weather/open-meteo', () => ({
      getWeatherProvider: () => ({
        providerName: 'open-meteo',
        getCurrentWeather: async () => null,
      }),
    }));

    const { GET } = await import('@/app/api/weather/route');
    const apiRes = await GET(new Request('http://localhost/api/weather?lat=19.07&lon=72.87'));
    const body = (await apiRes.json()) as { available: boolean; snapshot: unknown; message: string };

    expect(apiRes.status).toBe(200);
    expect(body.available).toBe(false);
    expect(body.snapshot).toBeNull();
    expect(body.message.toLowerCase()).toContain('manual');
  });

  it('adapts outfit ranking for cold weather conditions', () => {
    const sweater = makeItem({
      id: 'sweater',
      name: 'Charcoal Wool Sweater',
      subcategory_slug: 'sweaters',
      subcategory_name: 'Sweaters',
      primary_color: 'Charcoal',
      seasons: ['Winter'],
      material: 'Wool',
    });
    const tee = makeItem({
      id: 'tee',
      name: 'Summer Linen Tee',
      subcategory_slug: 't-shirts',
      subcategory_name: 'T-Shirts',
      primary_color: 'Ivory',
      seasons: ['Summer'],
      material: 'Linen',
    });
    const trousers = makeItem({
      id: 'trousers',
      name: 'Navy Trousers',
      subcategory_slug: 'trousers',
      subcategory_name: 'Trousers',
      primary_color: 'Navy',
    });
    const boots = makeItem({
      id: 'boots',
      name: 'Obsidian Boots',
      category_slug: 'footwear',
      category_name: 'Footwear',
      subcategory_slug: 'boots',
      subcategory_name: 'Boots',
      primary_color: 'Obsidian Black',
    });

    const result = new RulesOutfitRecommender().recommend({
      items: [sweater, tee, trousers, boots],
      preferences: { weatherCondition: 'cold' },
    });

    expect(result.recommendations[0].title).toContain('Charcoal Wool Sweater');
    expect(
      result.recommendations[0].reasons.some((r) => r.toLowerCase().includes('cold weather')),
    ).toBe(true);
  });
});

describe('Part 5A: Outfit Calendar & Repetition Warnings', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('detects outfit and item repetition warnings within ±3 days and clears outside the window', () => {
    const shirt = makeItem({ id: 'shirt-1', name: 'Sky Oxford Shirt' });
    const history: OutfitHistoryRecord[] = [
      {
        id: 'hist-1',
        profile_id: 'prof-a',
        outfit_id: 'outfit-a',
        outfit_name: 'Studio Monochrome',
        item_ids: ['shirt-1'],
        worn_date: '2026-12-10',
        created_at: '2026-12-10T00:00:00Z',
      },
    ];
    const planned: OutfitCalendarEntry[] = [
      {
        id: 'cal-1',
        profile_id: 'prof-a',
        planned_date: '2026-12-15',
        outfit_id: 'outfit-b',
        outfit_name: 'Office Smart',
        item_ids: ['shirt-1'],
        occasion: 'Office',
        notes: null,
        created_at: '2026-12-10T00:00:00Z',
        updated_at: '2026-12-10T00:00:00Z',
      },
    ];

    // Dec 12 is 2 days after Dec 10 and 3 days before Dec 15 -> catches BOTH history & calendar warnings
    const warnings = detectRepetitionWarnings({
      targetDate: '2026-12-12',
      itemIds: ['shirt-1'],
      outfitId: 'outfit-a',
      wearHistory: history,
      calendarEntries: planned,
      items: [shirt],
    });

    expect(warnings.some((w) => w.source === 'history' && w.severity === 'outfit')).toBe(true);
    expect(warnings.some((w) => w.source === 'calendar' && w.severity === 'item')).toBe(true);

    // Dec 25 is > 3 days away from both Dec 10 and Dec 15 -> zero warnings
    const clean = detectRepetitionWarnings({
      targetDate: '2026-12-25',
      itemIds: ['shirt-1'],
      outfitId: 'outfit-a',
      wearHistory: history,
      calendarEntries: planned,
      items: [shirt],
    });

    expect(clean).toHaveLength(0);
  });

  it('scopes DELETE /api/calendar/[id] strictly to the active profile_id', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
    const selectFn = vi.fn().mockReturnValue({ maybeSingle });
    const eqProfile = vi.fn().mockReturnValue({ select: selectFn });
    const eqId = vi.fn().mockReturnValue({ eq: eqProfile });
    const deleteFn = vi.fn().mockReturnValue({ eq: eqId });
    const fromMock = vi.fn().mockReturnValue({ delete: deleteFn });

    vi.doMock('@/lib/supabase/env', () => ({ isSupabaseConfigured: () => true }));
    vi.doMock('@/features/wardrobe/server', () => ({
      requireActiveWardrobeContext: async () => ({
        supabase: { from: fromMock },
        activeProfile: { id: 'prof-b', name: 'Meera' },
      }),
    }));

    const { DELETE } = await import('@/app/api/calendar/[id]/route');
    const res = await DELETE(new Request('http://localhost/api/calendar/cal-from-prof-a', { method: 'DELETE' }), {
      params: Promise.resolve({ id: 'cal-from-prof-a' }),
    });

    expect(res.status).toBe(404);
    expect(eqId).toHaveBeenCalledWith('id', 'cal-from-prof-a');
    expect(eqProfile).toHaveBeenCalledWith('profile_id', 'prof-b');
  });
});
