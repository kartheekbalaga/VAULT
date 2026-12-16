import { describe, expect, it } from 'vitest';
import {
  filterAndSortWardrobeItems,
  parseFiltersFromSearchParams,
  serializeFiltersToSearchParams,
} from '@/features/wardrobe/filters';
import {
  extractTopColorsFromPixels,
  matchNearestFashionColor,
} from '@/features/wardrobe/color-extractor';
import { MAX_RAW_UPLOAD_BYTES, validateImageFile } from '@/features/wardrobe/image-pipeline';
import type { WardrobeItem } from '@/features/wardrobe/types';

function makeItem(overrides: Partial<WardrobeItem>): WardrobeItem {
  return {
    id: 'item-1',
    profile_id: 'profile-a',
    name: 'Tailored Wool Blazer',
    category_id: 'cat-clothing',
    subcategory_id: 'sub-jackets',
    category_slug: 'clothing',
    category_name: 'Clothing',
    subcategory_slug: 'jackets',
    subcategory_name: 'Jackets',
    primary_color: 'Charcoal',
    secondary_color: 'Champagne',
    style: 'Classic',
    pattern: 'Solid',
    occasions: ['Office', 'Date'],
    seasons: ['Autumn', 'Winter'],
    material: 'Merino Wool',
    fit: 'Tailored',
    status: 'clean',
    is_favorite: false,
    is_shared: false,
    archived_at: null,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    photos: [],
    ...overrides,
  };
}

describe('Wardrobe search, multi-filter, sort & URL persistence', () => {
  const sampleItems: WardrobeItem[] = [
    makeItem({
      id: '1',
      name: 'Charcoal Wool Blazer',
      category_slug: 'clothing',
      category_name: 'Clothing',
      subcategory_slug: 'jackets',
      primary_color: 'Charcoal',
      occasions: ['Office'],
      seasons: ['Winter'],
      status: 'clean',
      is_favorite: true,
      created_at: '2026-12-03T10:00:00Z',
    }),
    makeItem({
      id: '2',
      name: 'Ivory Silk Kurta',
      category_slug: 'clothing',
      category_name: 'Clothing',
      subcategory_slug: 'traditional-clothing',
      primary_color: 'Ivory',
      occasions: ['Wedding', 'Family function'],
      seasons: ['All-season'],
      status: 'clean',
      is_favorite: false,
      created_at: '2026-12-05T10:00:00Z',
    }),
    makeItem({
      id: '3',
      name: 'Chelsea Leather Boots',
      category_slug: 'footwear',
      category_name: 'Footwear',
      subcategory_slug: 'boots',
      primary_color: 'Obsidian Black',
      occasions: ['Office', 'Party'],
      seasons: ['Winter'],
      status: 'worn',
      is_favorite: true,
      created_at: '2026-12-04T10:00:00Z',
    }),
    makeItem({
      id: '4',
      name: 'Archived Linen Shirt',
      archived_at: '2026-12-02T10:00:00Z',
      created_at: '2026-11-01T10:00:00Z',
    }),
  ];

  it('combines search, category, color, occasion, season, status, and favorite filters', () => {
    const filters = parseFiltersFromSearchParams(
      new URLSearchParams(
        'q=blazer&category=clothing&color=Charcoal&occasion=Office&season=Winter&status=clean&favorite=1',
      ),
    );
    const result = filterAndSortWardrobeItems(sampleItems, filters);
    expect(result.map((r) => r.id)).toEqual(['1']);
  });

  it('excludes archived items unless archived=1 is active', () => {
    const activeOnly = filterAndSortWardrobeItems(
      sampleItems,
      parseFiltersFromSearchParams(new URLSearchParams('')),
    );
    expect(activeOnly.map((r) => r.id)).not.toContain('4');

    const archivedOnly = filterAndSortWardrobeItems(
      sampleItems,
      parseFiltersFromSearchParams(new URLSearchParams('archived=1')),
    );
    expect(archivedOnly.map((r) => r.id)).toEqual(['4']);
  });

  it('sorts by newest, name, category, and color', () => {
    const base = parseFiltersFromSearchParams(new URLSearchParams(''));
    expect(
      filterAndSortWardrobeItems(sampleItems, { ...base, sort: 'newest' }).map((r) => r.id),
    ).toEqual(['2', '3', '1']);
    expect(
      filterAndSortWardrobeItems(sampleItems, { ...base, sort: 'name' }).map((r) => r.id),
    ).toEqual(['1', '3', '2']);
    expect(
      filterAndSortWardrobeItems(sampleItems, { ...base, sort: 'category' }).map((r) => r.id),
    ).toEqual(['1', '2', '3']);
    expect(
      filterAndSortWardrobeItems(sampleItems, { ...base, sort: 'color' }).map((r) => r.id),
    ).toEqual(['1', '2', '3']);
  });

  it('round-trips filter state through URLSearchParams cleanly', () => {
    const original = parseFiltersFromSearchParams(
      new URLSearchParams(
        'q=silk&category=clothing&subcategory=shirts&color=Ivory&occasion=Office&season=Summer&status=worn&favorite=1&sort=name',
      ),
    );
    const serialized = serializeFiltersToSearchParams(original);
    const reparsed = parseFiltersFromSearchParams(serialized);
    expect(reparsed).toEqual(original);
  });
});

describe('Image validation & local dominant color extraction', () => {
  it('rejects unsupported file types and oversized files with friendly errors', () => {
    const badType = validateImageFile({
      name: 'notes.gif',
      type: 'image/gif',
      size: 1024,
    });
    expect(badType.valid).toBe(false);
    expect(badType.error).toMatch(/JPG, PNG, or WebP/i);

    const tooBig = validateImageFile({
      name: 'raw-dslr.jpg',
      type: 'image/jpeg',
      size: MAX_RAW_UPLOAD_BYTES + 1024,
    });
    expect(tooBig.valid).toBe(false);
    expect(tooBig.error).toMatch(/10 MB/i);

    const ok = validateImageFile({
      name: 'jacket.webp',
      type: 'image/webp',
      size: 420_000,
    });
    expect(ok.valid).toBe(true);
  });

  it('maps pixel buffers to nearest curated fashion colors without any paid API', () => {
    expect(matchNearestFashionColor(210, 182, 138)).toBe('Champagne');
    expect(matchNearestFashionColor(32, 42, 68)).toBe('Navy');

    // 3 navy pixels + 1 champagne pixel -> primary Navy, secondary Champagne
    const pixels = new Uint8ClampedArray([
      31, 42, 68, 255, 31, 42, 68, 255, 31, 42, 68, 255, 212, 184, 140, 255,
    ]);
    const extracted = extractTopColorsFromPixels(pixels);
    expect(extracted).toEqual({ primaryColor: 'Navy', secondaryColor: 'Champagne' });
  });
});
