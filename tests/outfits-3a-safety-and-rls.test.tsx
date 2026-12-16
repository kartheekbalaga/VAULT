import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from '@/lib/theme/theme-provider';
import { ToastProvider } from '@/components/ui';
import { resolveOutfitSlotHealth } from '@/features/outfits/server';
import { OutfitStudioWorkspace } from '@/features/outfits/components/outfit-studio-workspace';
import type { SavedOutfit } from '@/features/outfits/types';
import type { WardrobeItem } from '@/features/wardrobe/types';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe('Phase 3A SQL migration & safe deletion rules', () => {
  it('forces RLS on all 4 Part 3A tables and uses ON DELETE SET NULL + snapshot trigger', () => {
    const sqlPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '0003_outfits_and_history.sql',
    );
    const sql = fs.readFileSync(sqlPath, 'utf8').toLowerCase();

    for (const tbl of ['outfits', 'outfit_items', 'recommendation_feedback', 'outfit_history']) {
      expect(sql).toContain(`alter table public.${tbl} enable row level security`);
      expect(sql).toContain(`alter table public.${tbl} force row level security`);
    }

    expect(sql).toContain('references public.wardrobe_items(id) on delete set null');
    expect(sql).toContain('create or replace function public.preserve_outfit_slot_snapshot()');
    expect(sql).toContain('before delete on public.wardrobe_items');
    expect(sql).toContain('is_missing = true');
  });
});

describe('Safe slot health & cross-profile API isolation', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('marks archived and deleted items safely without breaking saved outfits', () => {
    const activeItem: WardrobeItem = {
      id: 'item-1',
      profile_id: 'prof-a',
      name: 'Charcoal Trousers',
      category_id: 'cat-1',
      subcategory_id: 'sub-1',
      category_slug: 'clothing',
      category_name: 'Clothing',
      subcategory_slug: 'trousers',
      subcategory_name: 'Trousers',
      primary_color: 'Charcoal',
      secondary_color: null,
      style: 'Classic',
      pattern: 'Solid',
      occasions: ['Office'],
      seasons: ['All-season'],
      material: 'Wool',
      fit: 'Tailored',
      status: 'clean',
      is_favorite: false,
      is_shared: false,
      archived_at: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      photos: [],
    };

    const archivedItem: WardrobeItem = {
      ...activeItem,
      id: 'item-2',
      name: 'Archived Silk Shirt',
      archived_at: '2026-12-10T00:00:00Z',
    };

    expect(
      resolveOutfitSlotHealth({ wardrobe_item_id: 'item-1', is_missing: false }, activeItem),
    ).toBe('ok');

    expect(
      resolveOutfitSlotHealth({ wardrobe_item_id: 'item-2', is_missing: false }, archivedItem),
    ).toBe('archived');

    expect(resolveOutfitSlotHealth({ wardrobe_item_id: null, is_missing: true }, null)).toBe(
      'missing',
    );
  });

  it('blocks Profile A from replacing a slot on Profile B outfit', async () => {
    vi.doMock('@/lib/supabase/env', () => ({
      isSupabaseConfigured: () => true,
    }));

    vi.doMock('@/features/wardrobe/server', () => ({
      requireActiveWardrobeContext: async () => ({
        supabase: {
          from: () => ({
            update: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    select: () => ({
                      maybeSingle: async () => ({ data: null, error: null }),
                    }),
                  }),
                }),
              }),
            }),
          }),
        },
        user: { id: 'user-a', email: 'a@vault.local' },
        account: { id: 'acct-a' },
        profiles: [],
        activeProfile: { id: 'profile-a', name: 'Profile A' },
      }),
      getWardrobeItemByIdForProfile: async (_sb: unknown, itemId: string, profileId: string) =>
        itemId === 'item-a' && profileId === 'profile-a'
          ? { id: 'item-a', name: 'Owned Shirt', archived_at: null }
          : null,
    }));

    vi.doMock('@/features/outfits/server', () => ({
      getSavedOutfitByIdForProfile: async () => null,
    }));

    const { PATCH } = await import('@/app/api/outfits/[id]/slots/[slotId]/route');
    const res = await PATCH(
      new Request('http://localhost/api/outfits/outfit-b/slots/slot-b', {
        method: 'PATCH',
        body: JSON.stringify({ wardrobe_item_id: 'item-a' }),
      }),
      { params: Promise.resolve({ id: 'outfit-b', slotId: 'slot-b' }) },
    );

    expect(res.status).toBe(404);
  });
});

describe('OutfitStudioWorkspace UI (Saved outfits safe states)', () => {
  it('renders archived and missing states clearly with Replace Item action', () => {
    const archivedShirt: WardrobeItem = {
      id: 'item-arch',
      profile_id: 'prof-a',
      name: 'Archived Linen Shirt',
      category_id: 'cat-1',
      subcategory_id: 'sub-1',
      category_slug: 'clothing',
      category_name: 'Clothing',
      subcategory_slug: 'shirts',
      subcategory_name: 'Shirts',
      primary_color: 'Warm Cream',
      secondary_color: null,
      style: 'Classic',
      pattern: 'Solid',
      occasions: ['Office'],
      seasons: ['Summer'],
      material: 'Linen',
      fit: 'Regular',
      status: 'clean',
      is_favorite: false,
      is_shared: false,
      archived_at: '2026-12-12T00:00:00Z',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-12T00:00:00Z',
      photos: [],
    };

    const savedOutfit: SavedOutfit = {
      id: 'outfit-1',
      profile_id: 'prof-a',
      name: 'Boardroom Classic',
      occasion: 'Office',
      mood: 'Classy',
      notes: null,
      is_shared: false,
      created_at: '2026-12-05T00:00:00Z',
      updated_at: '2026-12-05T00:00:00Z',
      items: [
        {
          id: 'slot-1',
          outfit_id: 'outfit-1',
          profile_id: 'prof-a',
          wardrobe_item_id: 'item-arch',
          slot: 'top',
          sort_order: 0,
          is_missing: false,
          item_snapshot: { name: 'Archived Linen Shirt' },
          health: 'archived',
          item: archivedShirt,
        },
        {
          id: 'slot-2',
          outfit_id: 'outfit-1',
          profile_id: 'prof-a',
          wardrobe_item_id: null,
          slot: 'bottom',
          sort_order: 1,
          is_missing: true,
          item_snapshot: { name: 'Deleted Charcoal Trousers' },
          health: 'missing',
          item: null,
        },
      ],
    };

    render(
      <ThemeProvider>
        <ToastProvider>
          <OutfitStudioWorkspace
            profileName="Karthik"
            initialWardrobeItems={[archivedShirt]}
            initialSavedOutfits={[savedOutfit]}
            initialHistory={[]}
            initialRecommendationResult={{
              recommendations: [],
              missingHints: [],
              excludedSummary: { archived: 1, laundry: 0, avoided: 0 },
            }}
          />
        </ToastProvider>
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /saved outfits \(1\)/i }));
    expect(screen.getByText('Boardroom Classic')).toBeInTheDocument();
    expect(screen.getByText('Archived')).toBeInTheDocument();
    expect(screen.getByText('Missing')).toBeInTheDocument();
    expect(screen.getByText('Deleted Charcoal Trousers')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Replace Item' })).toHaveLength(2);
  });
});
