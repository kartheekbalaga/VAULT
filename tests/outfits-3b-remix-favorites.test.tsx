import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@/lib/theme/theme-provider';
import { ToastProvider } from '@/components/ui';
import { suggestComplementaryAccessories } from '@/features/outfits/engine/accessory-suggester';
import { OutfitRemixModal } from '@/features/outfits/components/outfit-remix-modal';
import { FavoritesCollectionsWorkspace } from '@/features/outfits/components/favorites-collections-workspace';
import type { OutfitCollection, SavedOutfit } from '@/features/outfits/types';
import type { WardrobeItem } from '@/features/wardrobe/types';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

function makeItem(
  id: string,
  overrides: Partial<WardrobeItem> &
    Pick<WardrobeItem, 'name' | 'category_slug' | 'subcategory_slug' | 'primary_color'>,
): WardrobeItem {
  return {
    id,
    profile_id: 'prof-a',
    category_id: `cat-${overrides.category_slug}`,
    subcategory_id: `sub-${overrides.subcategory_slug}`,
    category_name: overrides.category_slug,
    subcategory_name: overrides.subcategory_slug,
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

const shirt = makeItem('item-shirt', {
  name: 'Warm Cream Shirt',
  category_slug: 'clothing',
  subcategory_slug: 'shirts',
  primary_color: 'Warm Cream',
});
const altShirt = makeItem('item-alt-shirt', {
  name: 'Navy Oxford Shirt',
  category_slug: 'clothing',
  subcategory_slug: 'shirts',
  primary_color: 'Navy',
});
const trousers = makeItem('item-trousers', {
  name: 'Charcoal Trousers',
  category_slug: 'clothing',
  subcategory_slug: 'trousers',
  primary_color: 'Charcoal',
});
const watch = makeItem('item-watch', {
  name: 'Steel Chronograph Watch',
  category_slug: 'accessories',
  subcategory_slug: 'watches',
  primary_color: 'Silver Grey',
});

const originalOutfit: SavedOutfit = {
  id: 'outfit-orig',
  profile_id: 'prof-a',
  name: 'Morning Office Look',
  occasion: 'Office',
  mood: 'Classy',
  notes: null,
  is_shared: false,
  is_favorite: true,
  parent_outfit_id: null,
  parent_outfit_name: null,
  collection_ids: ['col-1'],
  created_at: '2026-12-10T00:00:00Z',
  updated_at: '2026-12-10T00:00:00Z',
  items: [
    {
      id: 'slot-top',
      outfit_id: 'outfit-orig',
      profile_id: 'prof-a',
      wardrobe_item_id: shirt.id,
      slot: 'top',
      sort_order: 0,
      is_missing: false,
      item_snapshot: { name: shirt.name },
      health: 'ok',
      item: shirt,
    },
    {
      id: 'slot-bot',
      outfit_id: 'outfit-orig',
      profile_id: 'prof-a',
      wardrobe_item_id: trousers.id,
      slot: 'bottom',
      sort_order: 1,
      is_missing: false,
      item_snapshot: { name: trousers.name },
      health: 'ok',
      item: trousers,
    },
  ],
};

describe('Phase 3B SQL migration & database-only persistence', () => {
  it('forces RLS on outfit_variations, favorites, collections, and collection_outfits', () => {
    const sqlPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '0004_remix_favorites_collections.sql',
    );
    const sql = fs.readFileSync(sqlPath, 'utf8').toLowerCase();

    for (const tbl of ['outfit_variations', 'favorites', 'collections', 'collection_outfits']) {
      expect(sql).toContain(`alter table public.${tbl} enable row level security`);
      expect(sql).toContain(`alter table public.${tbl} force row level security`);
    }
  });

  it('does not use browser localStorage or sessionStorage in features/outfits', () => {
    const outfitsDir = path.join(process.cwd(), 'features', 'outfits');
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? walk(full) : [full];
      });

    for (const file of walk(outfitsDir)) {
      if (!file.endsWith('.ts') && !file.endsWith('.tsx')) continue;
      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toContain('localStorage');
      expect(content).not.toContain('sessionStorage');
    }
  });
});

describe('Complementary accessory suggester & Remix safety', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('suggests complementary accessories from the user wardrobe only', () => {
    const suggestions = suggestComplementaryAccessories({
      currentItems: [shirt, trousers],
      wardrobeItems: [shirt, trousers, watch],
      occasion: 'Office',
    });

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0].item.id).toBe(watch.id);
    expect(suggestions[0].slot).toBe('accessory');
  });

  it('saves remix as a new variation without altering original outfit', async () => {
    const variationOutfit: SavedOutfit = {
      ...originalOutfit,
      id: 'outfit-var',
      name: 'Morning Office Look (Remix)',
      parent_outfit_id: originalOutfit.id,
      parent_outfit_name: originalOutfit.name,
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ outfit: variationOutfit }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const onVariationCreated = vi.fn();
    const onOriginalOverwritten = vi.fn();

    render(
      <ThemeProvider>
        <ToastProvider>
          <OutfitRemixModal
            outfit={originalOutfit}
            wardrobeItems={[shirt, altShirt, trousers, watch]}
            onClose={vi.fn()}
            onVariationCreated={onVariationCreated}
            onOriginalOverwritten={onOriginalOverwritten}
          />
        </ToastProvider>
      </ThemeProvider>,
    );

    // Add suggested watch accessory and save as new variation
    fireEvent.click(screen.getByRole('button', { name: /add/i }));
    fireEvent.click(screen.getByRole('button', { name: /save as new variation/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/outfits/${originalOutfit.id}/remix`,
        expect.objectContaining({ method: 'POST' }),
      );
      expect(onVariationCreated).toHaveBeenCalledWith(variationOutfit);
      expect(onOriginalOverwritten).not.toHaveBeenCalled();
    });
  });

  it('requires explicit confirmation before overwriting original outfit', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ outfit: originalOutfit }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const onOriginalOverwritten = vi.fn();

    render(
      <ThemeProvider>
        <ToastProvider>
          <OutfitRemixModal
            outfit={originalOutfit}
            wardrobeItems={[shirt, altShirt, trousers, watch]}
            onClose={vi.fn()}
            onVariationCreated={vi.fn()}
            onOriginalOverwritten={onOriginalOverwritten}
          />
        </ToastProvider>
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /overwrite original/i }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText(/overwrite original outfit\?/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /confirm overwrite original/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/outfits/${originalOutfit.id}`,
        expect.objectContaining({ method: 'PATCH' }),
      );
      expect(onOriginalOverwritten).toHaveBeenCalledTimes(1);
    });
  });
});

describe('API overwrite confirmation guard & cross-profile isolation', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('rejects slot overwrite without confirmOverwrite=true and isolates Profile B', async () => {
    vi.doMock('@/lib/supabase/env', () => ({
      isSupabaseConfigured: () => true,
    }));

    vi.doMock('@/features/wardrobe/server', () => ({
      requireActiveWardrobeContext: async () => ({
        supabase: {
          from: () => ({
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
            delete: () => ({
              eq: () => ({
                eq: () => ({
                  select: () => ({
                    maybeSingle: async () => ({ data: null, error: null }),
                  }),
                }),
              }),
            }),
          }),
        },
        user: { id: 'user-a', email: 'a@vault.local' },
        account: { id: 'acct-a' },
        profiles: [],
        activeProfile: { id: 'prof-a', name: 'Profile A' },
      }),
      listWardrobeItemsForProfile: async () => [shirt],
    }));

    vi.doMock('@/features/outfits/server', () => ({
      getSavedOutfitByIdForProfile: async () => null,
    }));

    const { PATCH, DELETE } = await import('@/app/api/outfits/[id]/route');

    const unconfirmedRes = await PATCH(
      new Request('http://localhost/api/outfits/outfit-orig', {
        method: 'PATCH',
        body: JSON.stringify({
          slots: [{ slot: 'top', wardrobe_item_id: shirt.id }],
        }),
      }),
      { params: Promise.resolve({ id: 'outfit-orig' }) },
    );
    expect(unconfirmedRes.status).toBe(400);

    const foreignDeleteRes = await DELETE(
      new Request('http://localhost/api/outfits/outfit-b', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'outfit-b' }) },
    );
    expect(foreignDeleteRes.status).toBe(404);
  });
});

describe('Favorites & Collections UI (Non-destructive collection delete)', () => {
  it('deletes a collection without deleting the outfits inside it', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ deletedId: 'col-1' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const collection: OutfitCollection = {
      id: 'col-1',
      profile_id: 'prof-a',
      name: 'Office Looks',
      description: null,
      outfit_ids: [originalOutfit.id],
      created_at: '2026-12-10T00:00:00Z',
      updated_at: '2026-12-10T00:00:00Z',
    };

    render(
      <ThemeProvider>
        <ToastProvider>
          <FavoritesCollectionsWorkspace
            profileName="Karthik"
            initialOutfits={[originalOutfit]}
            initialCollections={[collection]}
            wardrobeItems={[shirt, trousers, watch]}
          />
        </ToastProvider>
      </ThemeProvider>,
    );

    // Filter into Office Looks collection and delete it
    fireEvent.click(screen.getByRole('button', { name: /office looks \(1\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /delete collection/i }));
    expect(
      screen.getByText(/all outfits inside it remain safely in your saved looks/i),
    ).toBeInTheDocument();

    const confirmButtons = screen.getAllByRole('button', { name: /delete collection/i });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/collections/col-1',
        expect.objectContaining({ method: 'DELETE' }),
      );
      expect(screen.getByText('Morning Office Look')).toBeInTheDocument();
    });
  });
});
