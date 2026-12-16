import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Modal, ToastProvider } from '@/components/ui';
import { toFriendlyApiError } from '@/lib/errors';
import { GeminiImageGenerator } from '@/lib/ai/gemini-image-gen';
import { ItemEditorModal } from '@/features/wardrobe/components/item-editor-modal';
import { MyVaultWorkspace } from '@/features/wardrobe/components/my-vault-workspace';
import type { WardrobeCategory, WardrobeItem, WardrobeSubcategory } from '@/features/wardrobe/types';

const routerReplaceSpy = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: routerReplaceSpy,
    refresh: vi.fn(),
  }),
  usePathname: () => '/vault',
  useSearchParams: () => new URLSearchParams(),
}));

const SAMPLE_CATEGORIES: WardrobeCategory[] = [
  { id: 'cat-1', slug: 'clothing', name: 'Clothing', sort_order: 1 },
];
const SAMPLE_SUBCATEGORIES: WardrobeSubcategory[] = [
  { id: 'sub-1', category_id: 'cat-1', slug: 'shirts', name: 'Shirts', sort_order: 1 },
];

function makeItem(overrides: Partial<WardrobeItem> = {}): WardrobeItem {
  return {
    id: 'item-1',
    profile_id: 'prof-1',
    name: 'Oxford Shirt',
    category_id: 'cat-1',
    subcategory_id: 'sub-1',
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

describe('Stabilization Regressions (Step 2)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
    routerReplaceSpy.mockReset();
  });

  it('AUD-01: POST /api/wardrobe/items omits purchase_price when empty and shows friendly error if price entered without migration 0006', async () => {
    let capturedInsert: Record<string, unknown> | null = null;
    let simulateMissingCol = false;

    const supabaseMock = {
      from: (table: string) => {
        if (table === 'wardrobe_items') {
          return {
            insert: (row: Record<string, unknown>) => {
              capturedInsert = row;
              return {
                select: () => ({
                  single: async () =>
                    simulateMissingCol
                      ? {
                          data: null,
                          error: {
                            message:
                              "Could not find the 'purchase_price' column of 'wardrobe_items' in the schema cache",
                          },
                        }
                      : { data: { id: 'new-item-1' }, error: null },
                }),
              };
            },
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      ...makeItem({ id: 'new-item-1' }),
                      categories: { slug: 'clothing', name: 'Clothing' },
                      subcategories: { slug: 'shirts', name: 'Shirts' },
                      item_photos: [],
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        return {};
      },
    };

    vi.doMock('@/lib/supabase/env', () => ({ isSupabaseConfigured: () => true }));
    vi.doMock('@/features/wardrobe/server', async () => {
      const actual = await vi.importActual<typeof import('@/features/wardrobe/server')>(
        '@/features/wardrobe/server',
      );
      return {
        ...actual,
        requireActiveWardrobeContext: async () => ({
          supabase: supabaseMock,
          user: { id: 'u1', email: 'a@b.com' },
          account: { id: 'acc1' },
          profiles: [],
          activeProfile: { id: 'prof-1', name: 'Aarav' },
        }),
        getWardrobeItemByIdForProfile: async () => makeItem({ id: 'new-item-1' }),
      };
    });

    const { POST } = await import('@/app/api/wardrobe/items/route');

    // Empty price omits purchase_price from insert payload completely
    const okRes = await POST(
      new Request('http://localhost/api/wardrobe/items', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Linen Shirt',
          category_id: 'cat-1',
          subcategory_id: 'sub-1',
          primary_color: 'Ivory',
          purchase_price: null,
        }),
      }),
    );
    expect(okRes.status).toBe(201);
    expect(capturedInsert).not.toHaveProperty('purchase_price');

    // Positive price when column missing returns friendly guidance
    simulateMissingCol = true;
    const errRes = await POST(
      new Request('http://localhost/api/wardrobe/items', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Linen Shirt',
          category_id: 'cat-1',
          subcategory_id: 'sub-1',
          primary_color: 'Ivory',
          purchase_price: 1500,
        }),
      }),
    );
    expect(errRes.status).toBe(400);
    const errJson = (await errRes.json()) as { error: string };
    expect(errJson.error).toContain('STABILIZATION_SYNC.sql');
  });

  it('AUD-02: listFeedbackForProfile selects feedback_type (never decision)', async () => {
    const selectedCols: string[] = [];
    const supabaseMock = {
      from: () => ({
        select: (cols: string) => {
          selectedCols.push(cols);
          return {
            eq: () => ({
              order: () => ({
                limit: async () => ({
                  data: [
                    {
                      id: 'f1',
                      profile_id: 'prof-1',
                      outfit_snapshot: {},
                      item_ids: ['i1'],
                      feedback_type: 'like',
                      reason: null,
                      created_at: '2026-12-10T00:00:00Z',
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        },
      }),
    };

    const { listFeedbackForProfile } = await import('@/features/intelligence/server');
    const rows = await listFeedbackForProfile(supabaseMock as never, 'prof-1');

    expect(selectedCols[0]).toContain('feedback_type');
    expect(selectedCols[0]).not.toContain('decision');
    expect(rows[0]?.feedback_type).toBe('like');
  });

  it('AUD-03: POST /api/avatar/jobs awaits processImageJob before returning response (Vercel-safe)', async () => {
    let jobProcessed = false;

    const supabaseMock = {
      from: () => ({
        insert: () => ({
          select: () => ({
            single: async () => ({
              data: {
                id: 'job-99',
                profile_id: 'prof-1',
                status: 'pending',
                prompt_summary: 'Editorial outfit',
                pose: 'standing',
                background: 'studio',
                provider: 'gemini-image',
                attempts: 0,
                error_message: null,
                created_at: '2026-12-01T00:00:00Z',
                updated_at: '2026-12-01T00:00:00Z',
              },
              error: null,
            }),
          }),
        }),
      }),
    };

    vi.doMock('@/lib/supabase/env', () => ({ isSupabaseConfigured: () => true }));
    vi.doMock('@/lib/ai/gemini-image-gen', () => ({
      getImageGenerator: () => ({
        providerName: 'gemini-image',
        isEnabled: () => true,
        generate: async () => null,
      }),
    }));
    vi.doMock('@/features/wardrobe/server', async () => {
      const actual = await vi.importActual<typeof import('@/features/wardrobe/server')>(
        '@/features/wardrobe/server',
      );
      return {
        ...actual,
        requireActiveWardrobeContext: async () => ({
          supabase: supabaseMock,
          user: { id: 'u1', email: 'a@b.com' },
          account: { id: 'acc1' },
          profiles: [],
          activeProfile: {
            id: 'prof-1',
            name: 'Aarav',
            is_child: false,
            allow_ai_image_gen: true,
          },
        }),
      };
    });
    vi.doMock('@/features/avatar/server', () => ({
      countImageJobsLast24h: async () => 0,
      processImageJob: async () => {
        await new Promise((r) => setTimeout(r, 15));
        jobProcessed = true;
        return {
          id: 'job-99',
          status: 'failed',
          error_message: 'Model unavailable',
        };
      },
    }));

    const { POST } = await import('@/app/api/avatar/jobs/route');
    const res = await POST(
      new Request('http://localhost/api/avatar/jobs', {
        method: 'POST',
        body: JSON.stringify({ outfitDescription: 'Navy Shirt' }),
      }),
    );

    const json = (await res.json()) as { job: { status: string; error_message: string } };
    expect(jobProcessed).toBe(true);
    expect(json.job.status).toBe('failed');
    expect(json.job.error_message).toBe('Model unavailable');
  });

  it('AUD-04: GeminiImageGenerator exposes descriptive HTTP error instead of failing silently', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { message: 'Model not supported' } }), {
          status: 404,
        }),
      ),
    );

    const gen = new GeminiImageGenerator({ apiKey: 'test-key-12345' });
    const out = await gen.generate({
      outfitDescription: 'Ivory shirt',
      pose: 'standing',
      background: 'studio',
    });

    expect(out).toBeNull();
    expect(gen.getLastError()).toContain('HTTP 404');
  });

  it('AUD-05: ItemEditorModal keeps Purchase Price empty instead of 0 for both new items and 0-valued items', () => {
    const { rerender } = render(
      <ToastProvider>
        <ItemEditorModal
          open={true}
          onClose={vi.fn()}
          categories={SAMPLE_CATEGORIES}
          subcategories={SAMPLE_SUBCATEGORIES}
          editingItem={null}
          aiEnabled={false}
          onSaved={vi.fn()}
        />
      </ToastProvider>,
    );

    const priceInput = screen.getByLabelText(/Purchase Price/i) as HTMLInputElement;
    expect(priceInput.value).toBe('');

    rerender(
      <ToastProvider>
        <ItemEditorModal
          open={true}
          onClose={vi.fn()}
          categories={SAMPLE_CATEGORIES}
          subcategories={SAMPLE_SUBCATEGORIES}
          editingItem={makeItem({ purchase_price: 0 })}
          aiEnabled={false}
          onSaved={vi.fn()}
        />
      </ToastProvider>,
    );
    expect((screen.getByLabelText(/Purchase Price/i) as HTMLInputElement).value).toBe('');
  });

  it('AUD-06 & AUD-12: Modal adds mobile scroll constraints and closes cleanly on browser/phone Back (popstate)', () => {
    const onClose = vi.fn();
    render(
      <Modal open={true} onClose={onClose} title="Mobile Dialog">
        <p>Inside dialog</p>
      </Modal>,
    );

    const dialogCard = screen.getByText('Inside dialog').closest('.overflow-y-auto');
    expect(dialogCard).not.toBeNull();
    expect(dialogCard?.className).toContain('max-h-[90dvh]');

    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('AUD-09 & AUD-10: Search typing filters without triggering Next RSC router.replace, and signUrls=false skips createSignedUrls', async () => {
    const items = [
      makeItem({ id: '1', name: 'Ivory Oxford' }),
      makeItem({ id: '2', name: 'Navy Chino' }),
    ];

    render(
      <ToastProvider>
        <MyVaultWorkspace
          profileName="Aarav"
          initialItems={items}
          categories={SAMPLE_CATEGORIES}
          subcategories={SAMPLE_SUBCATEGORIES}
          aiEnabled={false}
        />
      </ToastProvider>,
    );

    const searchBox = screen.getByLabelText('Search wardrobe pieces');
    fireEvent.change(searchBox, { target: { value: 'Navy' } });

    await waitFor(() => {
      expect(screen.getByText('Navy Chino')).toBeInTheDocument();
      expect(screen.queryByText('Ivory Oxford')).not.toBeInTheDocument();
    });

    expect(routerReplaceSpy).not.toHaveBeenCalled();

    const createSignedUrls = vi.fn();
    const supabaseMock = {
      storage: { from: () => ({ createSignedUrls }) },
      from: () => ({
        select: () => ({
          eq: () => ({
            order: async () => ({
              data: [
                {
                  ...makeItem(),
                  categories: { slug: 'clothing', name: 'Clothing' },
                  subcategories: { slug: 'shirts', name: 'Shirts' },
                  item_photos: [
                    {
                      id: 'p1',
                      item_id: 'item-1',
                      profile_id: 'prof-1',
                      storage_path: 'a.webp',
                      thumbnail_path: 'a_t.webp',
                      mime_type: 'image/webp',
                      byte_size: 1024,
                      width: 100,
                      height: 100,
                      is_primary: true,
                      sort_order: 0,
                      created_at: '2026-12-01T00:00:00Z',
                    },
                  ],
                },
              ],
              error: null,
            }),
          }),
        }),
      }),
    };

    const { listWardrobeItemsForProfile } = await import('@/features/wardrobe/server');
    const noSignItems = await listWardrobeItemsForProfile(supabaseMock as never, 'prof-1', {
      signUrls: false,
    });

    expect(noSignItems).toHaveLength(1);
    expect(createSignedUrls).not.toHaveBeenCalled();
  });

  it('AUD-13: toFriendlyApiError translates raw schema/DB errors into plain-language messages', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const schemaErr = toFriendlyApiError(
      'test.schema',
      new Error("Could not find the 'purchase_price' column of 'wardrobe_items' in the schema cache"),
      'Fallback error',
    );
    expect(schemaErr).toContain('STABILIZATION_SYNC.sql');
    expect(schemaErr).not.toContain('schema cache');

    const dupErr = toFriendlyApiError(
      'test.dup',
      new Error('duplicate key value violates unique constraint'),
      'Fallback error',
    );
    expect(dupErr).toContain('already exists');
  });
});
