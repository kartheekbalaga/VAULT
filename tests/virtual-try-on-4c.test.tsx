import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@/lib/theme/theme-provider';
import { ToastProvider } from '@/components/ui';
import { createDefaultAvatarConfig } from '@/features/avatar/constants';
import { VirtualTryOnWorkspace } from '@/features/avatar/components/virtual-try-on-workspace';
import type { GeneratedImageRecord } from '@/features/avatar/types';
import type { SavedOutfit } from '@/features/outfits/types';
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

const shirt = makeItem('top-1', {
  name: 'Warm Cream Shirt',
  category_slug: 'clothing',
  subcategory_slug: 'shirts',
  primary_color: 'Warm Cream',
});
const altShirt = makeItem('top-2', {
  name: 'Charcoal Shirt',
  category_slug: 'clothing',
  subcategory_slug: 'shirts',
  primary_color: 'Charcoal',
});
const archivedTrousers = makeItem('bot-arch', {
  name: 'Archived Navy Trousers',
  category_slug: 'clothing',
  subcategory_slug: 'trousers',
  primary_color: 'Navy',
  archived_at: '2026-12-12T00:00:00Z',
});
const activeJeans = makeItem('bot-2', {
  name: 'Selvedge Indigo Jeans',
  category_slug: 'clothing',
  subcategory_slug: 'jeans',
  primary_color: 'Denim Indigo',
});
const sneakers = makeItem('shoe-1', {
  name: 'Ivory Sneakers',
  category_slug: 'footwear',
  subcategory_slug: 'sneakers',
  primary_color: 'Ivory',
});
const watch = makeItem('acc-1', {
  name: 'Chronograph Watch',
  category_slug: 'accessories',
  subcategory_slug: 'watches',
  primary_color: 'Silver Grey',
});

const savedOutfitWithArchivedAndMissing: SavedOutfit = {
  id: 'outfit-base',
  profile_id: 'prof-a',
  name: 'Studio Signature Look',
  occasion: 'Office',
  mood: 'Classy',
  notes: null,
  is_shared: false,
  is_favorite: true,
  parent_outfit_id: null,
  parent_outfit_name: null,
  collection_ids: [],
  created_at: '2026-12-10T00:00:00Z',
  updated_at: '2026-12-10T00:00:00Z',
  items: [
    {
      id: 'slot-1',
      outfit_id: 'outfit-base',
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
      id: 'slot-2',
      outfit_id: 'outfit-base',
      profile_id: 'prof-a',
      wardrobe_item_id: archivedTrousers.id,
      slot: 'bottom',
      sort_order: 1,
      is_missing: false,
      item_snapshot: { name: archivedTrousers.name },
      health: 'archived',
      item: archivedTrousers,
    },
    {
      id: 'slot-3',
      outfit_id: 'outfit-base',
      profile_id: 'prof-a',
      wardrobe_item_id: null,
      slot: 'footwear',
      sort_order: 2,
      is_missing: true,
      item_snapshot: { name: 'Deleted Chelsea Boots' },
      health: 'missing',
      item: null,
    },
  ],
};

const aiGeneratedForOutfit: GeneratedImageRecord = {
  id: 'gen-1',
  job_id: 'job-1',
  profile_id: 'prof-a',
  outfit_id: 'outfit-base',
  storage_path: 'prof-a/generated/look.png',
  signed_url: 'https://example.local/look.png',
  mime_type: 'image/png',
  provider: 'gemini-image',
  label: 'AI-generated',
  created_at: '2026-12-12T00:00:00Z',
};

describe('Part 4C Virtual Try-On Workspace', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('handles archived & missing slots safely, displays preview disclaimer and AI-generated outfit image, and supports Compare A vs B', () => {
    render(
      <ThemeProvider>
        <ToastProvider>
          <VirtualTryOnWorkspace
            profileName="Karthik"
            avatarConfig={createDefaultAvatarConfig('prof-a')}
            wardrobeItems={[shirt, altShirt, archivedTrousers, activeJeans, sneakers, watch]}
            savedOutfits={[savedOutfitWithArchivedAndMissing]}
            generatedImages={[aiGeneratedForOutfit]}
            initialOutfitId="outfit-base"
          />
        </ToastProvider>
      </ThemeProvider>,
    );

    // Exact required disclaimer
    expect(
      screen.getByText('Preview only. Not a guarantee of real-world fit or fabric behavior.'),
    ).toBeInTheDocument();

    // Archived & missing items handled safely without crash
    expect(screen.getByText(/Safe Outfit Notice \(2\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Archived Navy Trousers/i)).toBeInTheDocument();
    expect(screen.getByText(/Deleted Chelsea Boots/i)).toBeInTheDocument();

    // Displays AI-generated image associated with the outfit
    expect(screen.getByText('AI-generated')).toBeInTheDocument();

    // Toggle Compare Combinations side by side
    fireEvent.click(screen.getByRole('button', { name: /compare combinations/i }));
    expect(screen.getByText('Look A')).toBeInTheDocument();
    expect(screen.getByText('Look B')).toBeInTheDocument();
  });

  it('saves a try-on look as a new variation via /remix without overwriting the original, and works with zero AI images', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        outfit: {
          ...savedOutfitWithArchivedAndMissing,
          id: 'outfit-var-1',
          name: 'Studio Signature Look (Variation)',
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ThemeProvider>
        <ToastProvider>
          <VirtualTryOnWorkspace
            profileName="Karthik"
            avatarConfig={createDefaultAvatarConfig('prof-a')}
            wardrobeItems={[shirt, altShirt, activeJeans, sneakers, watch]}
            savedOutfits={[savedOutfitWithArchivedAndMissing]}
            generatedImages={[]}
            initialOutfitId="outfit-base"
          />
        </ToastProvider>
      </ThemeProvider>,
    );

    // Swap upper wear, lower wear, footwear, and add accessory
    fireEvent.change(screen.getByLabelText('Change Upper Wear'), {
      target: { value: altShirt.id },
    });
    fireEvent.change(screen.getByLabelText('Change Lower Wear'), {
      target: { value: activeJeans.id },
    });
    fireEvent.change(screen.getByLabelText('Change Footwear'), {
      target: { value: sneakers.id },
    });
    fireEvent.click(screen.getByRole('button', { name: /chronograph watch/i }));

    // Save as variation (never overwrites original)
    fireEvent.click(screen.getByRole('button', { name: /save as variation/i }));
    fireEvent.click(screen.getByRole('button', { name: /save new variation/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/outfits/outfit-base/remix',
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });
});
