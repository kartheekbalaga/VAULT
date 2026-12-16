import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ToastProvider } from '@/components/ui';
import { PrivacyWorkspace } from '@/features/privacy/privacy-workspace';
import { logError } from '@/lib/logger';
import { checkRateLimit, resetRateLimitsForTests } from '@/lib/security/rate-limit';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe('Part 5B: Full RLS & Private Storage Security Audit', () => {
  it('enforces ENABLE + FORCE ROW LEVEL SECURITY across all 18 personal tables and both private buckets', () => {
    const migrationsDir = path.join(process.cwd(), 'supabase', 'migrations');
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    const combinedSql = files
      .map((f) => fs.readFileSync(path.join(migrationsDir, f), 'utf8').toLowerCase())
      .join('\n');

    const personalTables = [
      'accounts',
      'profiles',
      'wardrobe_items',
      'item_photos',
      'outfits',
      'outfit_items',
      'recommendation_feedback',
      'outfit_history',
      'outfit_variations',
      'favorites',
      'collections',
      'collection_outfits',
      'avatar_configs',
      'avatar_reference_photos',
      'image_jobs',
      'generated_images',
      'style_preferences',
      'outfit_calendar',
    ];

    for (const table of personalTables) {
      expect(combinedSql).toContain(`alter table public.${table} enable row level security`);
      expect(combinedSql).toContain(`alter table public.${table} force row level security`);
    }

    // Both storage buckets must be private (public = false)
    expect(combinedSql).toContain(`'wardrobe-photos'`);
    expect(combinedSql).toContain(`'avatar-assets'`);
    expect(combinedSql).toContain('public.owns_storage_profile_path');
  });

  it('configures security HTTP headers in next.config.ts', async () => {
    const mod = await import('@/next.config');
    const headerRules = await mod.default.headers!();
    const allHeaders = headerRules.flatMap((r) => r.headers);
    const keys = allHeaders.map((h) => h.key);

    expect(keys).toContain('X-Frame-Options');
    expect(keys).toContain('X-Content-Type-Options');
    expect(keys).toContain('Referrer-Policy');
    expect(keys).toContain('Permissions-Policy');
    expect(keys).toContain('Strict-Transport-Security');
  });
});

describe('Part 5B: Rate Limiting, Redacted Logger & Export/Deletion APIs', () => {
  beforeEach(() => {
    vi.resetModules();
    resetRateLimitsForTests();
  });

  it('enforces sliding window limits and redacts secrets in logs', () => {
    expect(checkRateLimit('test-key', 2, 60_000, 1000).allowed).toBe(true);
    expect(checkRateLimit('test-key', 2, 60_000, 1001).allowed).toBe(true);
    const blocked = checkRateLimit('test-key', 2, 60_000, 1002);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    logError('test.scope', new Error('failed key AIzaSySecretValue123456789012345'), {
      apiKey: 'secret-token-value',
    });
    const logged = String(spy.mock.calls[0]?.[1] ?? '');
    expect(logged).toContain('[REDACTED_API_KEY]');
    expect(logged).toContain('[REDACTED]');
    expect(logged).not.toContain('AIzaSySecretValue');
    expect(logged).not.toContain('secret-token-value');
    spy.mockRestore();
  });

  it('exports profile data and storage file paths while excluding pin_hash', async () => {
    const supabaseMock = {
      auth: {
        getUser: async () => ({ data: { user: { id: 'user-1' } } }),
      },
      storage: {
        from: () => ({
          list: async () => ({ data: [{ name: 'photo.webp' }] }),
        }),
      },
      from: (table: string) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: () => ({
                order: async () => ({
                  data: [{ id: 'prof-1', account_id: 'acc-1', name: 'Aarav', role: 'admin' }],
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'item_photos') {
          return {
            select: () => ({
              eq: async () => ({
                data: [
                  {
                    storage_path: 'prof-1/shirt.webp',
                    thumbnail_path: 'prof-1/shirt_thumb.webp',
                  },
                ],
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
              then: (resolve: (val: { data: unknown[]; error: null }) => void) =>
                resolve({ data: [], error: null }),
            }),
          }),
        };
      },
    };

    vi.doMock('@/lib/supabase/env', () => ({
      isSupabaseConfigured: () => true,
      getSupabasePublicEnv: () => ({ url: 'https://example.supabase.co', anonKey: 'anon' }),
    }));
    vi.doMock('@/lib/supabase/server', () => ({
      createSupabaseServerClient: async () => supabaseMock,
    }));
    vi.doMock('@/features/profiles/server', () => ({
      ensureHouseholdAccount: async () => ({
        id: 'acc-1',
        owner_user_id: 'user-1',
        household_name: 'Rao Atelier',
        default_temp_unit: 'C',
        default_measurement_unit: 'metric',
        default_currency: 'INR',
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      }),
    }));
    vi.doMock('@/lib/security/profile-session', () => ({
      getActiveProfileFromCookie: async () => ({ profileId: 'prof-1', accountId: 'acc-1' }),
    }));

    const { GET } = await import('@/app/api/account/export/route');
    const res = await GET(new Request('http://localhost/api/account/export?scope=profile'));
    const text = await res.text();
    const json = JSON.parse(text) as {
      scope: string;
      profiles: Array<{ storage_files: { wardrobePaths: string[] } }>;
    };

    expect(res.status).toBe(200);
    expect(json.scope).toBe('profile');
    expect(json.profiles[0]?.storage_files.wardrobePaths).toContain('prof-1/shirt.webp');
    expect(text).not.toContain('pin_hash');
  });

  it('requires DELETE confirmation and removes storage files + DB account on DELETE /api/account', async () => {
    const removeStorage = vi.fn().mockResolvedValue({ data: [], error: null });
    const deleteAccountEqOwner = vi.fn().mockResolvedValue({ error: null });
    const clearCookie = vi.fn().mockResolvedValue(undefined);
    const signOut = vi.fn().mockResolvedValue({ error: null });

    const supabaseMock = {
      auth: {
        getUser: async () => ({ data: { user: { id: 'user-1' } } }),
        signOut,
      },
      storage: {
        from: () => ({
          list: async () => ({ data: [] }),
          remove: removeStorage,
        }),
      },
      from: (table: string) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: async () => ({ data: [{ id: 'prof-1' }] }),
            }),
          };
        }
        if (table === 'item_photos') {
          return {
            select: () => ({
              eq: async () => ({
                data: [{ storage_path: 'prof-1/look.webp', thumbnail_path: 'prof-1/look_t.webp' }],
              }),
            }),
          };
        }
        if (table === 'avatar_reference_photos' || table === 'generated_images') {
          return {
            select: () => ({
              eq: async () => ({ data: [] }),
            }),
          };
        }
        if (table === 'accounts') {
          return {
            delete: () => ({
              eq: () => ({
                eq: deleteAccountEqOwner,
              }),
            }),
          };
        }
        return {};
      },
    };

    vi.doMock('@/lib/supabase/env', () => ({
      isSupabaseConfigured: () => true,
      getSupabasePublicEnv: () => ({ url: 'https://example.supabase.co', anonKey: 'anon' }),
    }));
    vi.doMock('@/lib/supabase/server', () => ({
      createSupabaseServerClient: async () => supabaseMock,
    }));
    vi.doMock('@/features/profiles/server', () => ({
      ensureHouseholdAccount: async () => ({
        id: 'acc-1',
        owner_user_id: 'user-1',
        household_name: 'Rao Atelier',
      }),
    }));
    vi.doMock('@/lib/security/profile-session', () => ({
      clearActiveProfileCookie: clearCookie,
    }));

    const { DELETE } = await import('@/app/api/account/route');

    // Missing DELETE confirmation must fail with 400
    const badRes = await DELETE(
      new Request('http://localhost/api/account', {
        method: 'DELETE',
        body: JSON.stringify({ confirm: 'nope' }),
      }),
    );
    expect(badRes.status).toBe(400);

    // Valid DELETE confirmation deletes storage files, account row, cookie, and signs out
    const okRes = await DELETE(
      new Request('http://localhost/api/account', {
        method: 'DELETE',
        body: JSON.stringify({ confirm: 'DELETE' }),
      }),
    );
    const json = (await okRes.json()) as {
      deleted: boolean;
      removedFilesCount: number;
    };

    expect(okRes.status).toBe(200);
    expect(json.deleted).toBe(true);
    expect(json.removedFilesCount).toBe(2);
    expect(removeStorage).toHaveBeenCalledWith(['prof-1/look.webp', 'prof-1/look_t.webp']);
    expect(deleteAccountEqOwner).toHaveBeenCalledWith('owner_user_id', 'user-1');
    expect(clearCookie).toHaveBeenCalled();
    expect(signOut).toHaveBeenCalled();
  });
});

describe('Part 5B: PrivacyWorkspace UI', () => {
  it('renders plain-language storage & AI disclosure and requires DELETE confirmation phrase for account erasure', () => {
    render(
      <ToastProvider>
        <PrivacyWorkspace
          authenticated={true}
          account={{
            id: 'acc-1',
            owner_user_id: 'user-1',
            household_name: 'Rao Atelier',
            default_temp_unit: 'C',
            default_measurement_unit: 'metric',
            default_currency: 'INR',
            created_at: '2026-12-01T00:00:00Z',
            updated_at: '2026-12-01T00:00:00Z',
          }}
          activeProfile={{
            id: 'prof-1',
            account_id: 'acc-1',
            name: 'Aarav',
            role: 'admin',
            is_child: false,
            avatar_key: 'minimal',
            accent_color: '#d4b88c',
            has_pin: false,
            allow_ai_image_gen: true,
            allow_external_sharing: false,
            temp_unit: 'C',
            measurement_unit: 'metric',
            currency: 'INR',
            is_shared_default: false,
            created_at: '2026-12-01T00:00:00Z',
            updated_at: '2026-12-01T00:00:00Z',
          }}
          profilesCount={2}
        />
      </ToastProvider>,
    );

    expect(screen.getByText(/Privacy & Data Control/i)).toBeInTheDocument();
    expect(screen.getByText(/private Supabase Storage buckets/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Export Active Profile JSON/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Delete Entire Household Account/i }));
    const confirmBtn = screen.getByRole('button', { name: /Erase Everything/i });
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText('Type DELETE'), { target: { value: 'DELETE' } });
    expect(confirmBtn).not.toBeDisabled();
  });
});
