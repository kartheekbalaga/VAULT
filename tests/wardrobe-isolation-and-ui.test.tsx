import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from '@/lib/theme/theme-provider';
import { ToastProvider } from '@/components/ui';
import { WARDROBE_TAXONOMY } from '@/features/wardrobe/constants';
import { MyVaultWorkspace } from '@/features/wardrobe/components/my-vault-workspace';
import type {
  WardrobeCategory,
  WardrobeItem,
  WardrobeSubcategory,
} from '@/features/wardrobe/types';

const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: replaceMock,
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/vault',
  useSearchParams: () => new URLSearchParams(''),
}));

describe('Phase 2 SQL migration & Storage RLS assertions', () => {
  it('seeds all 5 spec categories and 30 subcategories and forces profile_id + storage RLS', () => {
    const migrationPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '0002_wardrobe_items_and_storage.sql',
    );
    const sql = fs.readFileSync(migrationPath, 'utf8');
    const lower = sql.toLowerCase();

    for (const cat of WARDROBE_TAXONOMY) {
      expect(sql).toContain(cat.name);
      for (const sub of cat.subcategories) {
        expect(sql).toContain(sub.name);
      }
    }

    expect(lower).toContain('alter table public.wardrobe_items enable row level security');
    expect(lower).toContain('alter table public.wardrobe_items force row level security');
    expect(lower).toContain('alter table public.item_photos enable row level security');
    expect(lower).toContain('alter table public.item_photos force row level security');
    expect(lower).toContain('using (public.owns_profile(profile_id))');
    expect(lower).toContain('public = false');
    expect(lower).toContain('public.owns_storage_profile_path(name)');
  });
});

describe('API route profile isolation & storage cleanup on delete', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('blocks Profile A from deleting Profile B item and cleans up storage on owned delete', async () => {
    const removeMock = vi.fn().mockResolvedValue({ data: [], error: null });

    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === 'item_photos') {
          return {
            select: () => ({
              eq: (_col: string, _val: string) => ({
                eq: (_col2: string, profileId: string) =>
                  Promise.resolve({
                    data:
                      profileId === 'profile-a'
                        ? [
                            {
                              storage_path: 'profile-a/item-owned/1.webp',
                              thumbnail_path: 'profile-a/item-owned/1_thumb.webp',
                            },
                          ]
                        : [],
                    error: null,
                  }),
              }),
            }),
          };
        }
        if (table === 'wardrobe_items') {
          return {
            delete: () => ({
              eq: (_col: string, itemId: string) => ({
                eq: (_col2: string, profileId: string) => ({
                  select: () => ({
                    maybeSingle: () =>
                      Promise.resolve({
                        data:
                          itemId === 'item-owned' && profileId === 'profile-a'
                            ? { id: 'item-owned' }
                            : null,
                        error: null,
                      }),
                  }),
                }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      }),
      storage: {
        from: vi.fn(() => ({
          remove: removeMock,
        })),
      },
    };

    vi.doMock('@/lib/supabase/env', () => ({
      isSupabaseConfigured: () => true,
    }));

    vi.doMock('@/features/wardrobe/server', () => ({
      WARDROBE_BUCKET: 'wardrobe-photos',
      requireActiveWardrobeContext: async () => ({
        supabase: mockSupabase,
        user: { id: 'user-a', email: 'a@vault.local' },
        account: { id: 'acct-a' },
        profiles: [],
        activeProfile: { id: 'profile-a', name: 'Profile A' },
      }),
      getWardrobeItemByIdForProfile: async () => null,
    }));

    const { DELETE } = await import('@/app/api/wardrobe/items/[id]/route');

    // Attempt to delete Profile B's item while Profile A is active -> 404
    const forbiddenRes = await DELETE(new Request('http://localhost/api/wardrobe/items/item-b'), {
      params: Promise.resolve({ id: 'item-b' }),
    });
    expect(forbiddenRes.status).toBe(404);
    expect(removeMock).not.toHaveBeenCalled();

    // Delete Profile A's owned item -> 200 and removes both full + thumb from Storage
    const okRes = await DELETE(new Request('http://localhost/api/wardrobe/items/item-owned'), {
      params: Promise.resolve({ id: 'item-owned' }),
    });
    expect(okRes.status).toBe(200);
    expect(removeMock).toHaveBeenCalledWith([
      'profile-a/item-owned/1.webp',
      'profile-a/item-owned/1_thumb.webp',
    ]);
  });
});

describe('MyVaultWorkspace UI with 10+ items across all 5 categories', () => {
  const categories: WardrobeCategory[] = WARDROBE_TAXONOMY.map((c, idx) => ({
    id: `cat-${c.slug}`,
    slug: c.slug,
    name: c.name,
    sort_order: idx + 1,
  }));

  const subcategories: WardrobeSubcategory[] = WARDROBE_TAXONOMY.flatMap((c) =>
    c.subcategories.map((s, idx) => ({
      id: `sub-${c.slug}-${s.slug}`,
      category_id: `cat-${c.slug}`,
      slug: s.slug,
      name: s.name,
      sort_order: idx + 1,
    })),
  );

  const items: WardrobeItem[] = Array.from({ length: 10 }).map((_, idx) => {
    const cat = categories[idx % categories.length];
    const sub = subcategories.find((s) => s.category_id === cat.id)!;
    return {
      id: `item-${idx + 1}`,
      profile_id: 'profile-a',
      name: `Editorial Piece ${idx + 1}`,
      category_id: cat.id,
      subcategory_id: sub.id,
      category_slug: cat.slug,
      category_name: cat.name,
      subcategory_slug: sub.slug,
      subcategory_name: sub.name,
      primary_color: idx % 2 === 0 ? 'Charcoal' : 'Champagne',
      secondary_color: null,
      style: 'Classic',
      pattern: 'Solid',
      occasions: ['Office'],
      seasons: ['All-season'],
      material: 'Wool',
      fit: 'Tailored',
      status: 'clean',
      is_favorite: idx === 0,
      is_shared: false,
      archived_at: null,
      created_at: `2026-12-0${(idx % 9) + 1}T10:00:00Z`,
      updated_at: '2026-12-10T10:00:00Z',
      photos: [],
    };
  });

  it('renders 10 items, category tabs, and opens detail + delete confirmation modal', () => {
    render(
      <ThemeProvider>
        <ToastProvider>
          <MyVaultWorkspace
            profileName="Karthik"
            initialItems={items}
            categories={categories}
            subcategories={subcategories}
            aiEnabled={false}
          />
        </ToastProvider>
      </ThemeProvider>,
    );

    expect(screen.getByText('Editorial Piece 1')).toBeInTheDocument();
    expect(screen.getByText('Editorial Piece 10')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clothing' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Other fashion essentials' })).toBeInTheDocument();

    // Open item detail and trigger delete confirmation
    fireEvent.click(screen.getByRole('button', { name: 'View Editorial Piece 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByText('Delete Wardrobe Piece?')).toBeInTheDocument();
  });
});
