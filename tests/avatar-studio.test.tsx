import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@/lib/theme/theme-provider';
import { ToastProvider } from '@/components/ui';
import {
  cmToFeetInches,
  computeParametricBodyScale,
  feetInchesToCm,
  kgToLbs,
  lbsToKg,
} from '@/features/avatar/units';
import { createDefaultAvatarConfig } from '@/features/avatar/constants';
import { Avatar2DRig } from '@/features/avatar/components/avatar-2d-rig';
import { AvatarStudioWorkspace } from '@/features/avatar/components/avatar-studio-workspace';
import { GeminiImageGenerator } from '@/lib/ai/gemini-image-gen';
import type { WardrobeItem } from '@/features/wardrobe/types';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe('Phase 4B SQL migration & bundle isolation assertions', () => {
  it('enables and forces RLS on all 4 Part 4B tables and private avatar-assets bucket', () => {
    const sqlPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '0005_avatar_studio_and_lookbooks.sql',
    );
    const sql = fs.readFileSync(sqlPath, 'utf8').toLowerCase();

    for (const tbl of [
      'avatar_configs',
      'avatar_reference_photos',
      'image_jobs',
      'generated_images',
    ]) {
      expect(sql).toContain(`alter table public.${tbl} enable row level security`);
      expect(sql).toContain(`alter table public.${tbl} force row level security`);
    }
    expect(sql).toContain("'avatar-assets'");
    expect(sql).toContain('public = false');
    expect(sql).toContain('public.owns_storage_profile_path(name)');
  });

  it('keeps Three.js 3D scene isolated from non-avatar pages', () => {
    const nonAvatarPages = [
      'app/(workspace)/vault/page.tsx',
      'app/(workspace)/studio/page.tsx',
      'app/(workspace)/favorites/page.tsx',
      'app/profiles/page.tsx',
      'app/(auth)/login/page.tsx',
    ];
    for (const rel of nonAvatarPages) {
      const content = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
      expect(content).not.toContain('avatar-3d-scene');
      expect(content).not.toContain('@react-three/fiber');
      expect(content).not.toContain('three');
    }

    const viewerSrc = fs.readFileSync(
      path.join(process.cwd(), 'features/avatar/components/avatar-3d-viewer.tsx'),
      'utf8',
    );
    expect(viewerSrc).toContain('ssr: false');
    expect(viewerSrc).toContain('Stylized preview, not an exact body or fit.');
  });
});

describe('Parametric 3D measurement & unit helpers', () => {
  it('converts between metric and imperial cleanly', () => {
    expect(cmToFeetInches(178)).toEqual({ feet: 5, inches: 10 });
    expect(feetInchesToCm(5, 10)).toBeCloseTo(177.8, 1);
    expect(kgToLbs(70)).toBeCloseTo(154.3, 1);
    expect(lbsToKg(154.3)).toBeCloseTo(70, 0);
  });

  it('scales parametric body proportions according to height, weight, and build', () => {
    const slim = computeParametricBodyScale({
      height_cm: 160,
      weight_kg: 52,
      body_build: 'slim',
      shoulder_width_cm: null,
      waist_cm: null,
      hip_cm: null,
    });
    const broad = computeParametricBodyScale({
      height_cm: 190,
      weight_kg: 95,
      body_build: 'broad',
      shoulder_width_cm: null,
      waist_cm: null,
      hip_cm: null,
    });

    expect(broad.heightScale).toBeGreaterThan(slim.heightScale);
    expect(broad.shoulderScale).toBeGreaterThan(slim.shoulderScale);
    expect(broad.waistScale).toBeGreaterThan(slim.waistScale);
  });
});

describe('2D Animated Avatar Rig', () => {
  it('renders full and compact rigs with face shapes and layered garments', () => {
    const config = {
      ...createDefaultAvatarConfig('prof-1'),
      face_shape: 'heart' as const,
    };
    const shirt: WardrobeItem = {
      id: 'top-1',
      profile_id: 'prof-1',
      name: 'Navy Shirt',
      category_id: 'c1',
      subcategory_id: 's1',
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
      fit: 'Tailored',
      status: 'clean',
      is_favorite: false,
      is_shared: false,
      archived_at: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      photos: [],
    };

    const { rerender } = render(<Avatar2DRig config={config} selection={{ top: shirt }} />);
    expect(
      screen.getByRole('img', { name: /personalized 2d animated avatar/i }),
    ).toBeInTheDocument();

    rerender(<Avatar2DRig config={config} compact />);
    expect(screen.getByRole('img', { name: /2d avatar badge/i })).toBeInTheDocument();
  });
});

describe('ImageGenerator, Consent Enforcement, Storage Deletion & Job Queue', () => {
  const origKey = process.env.GEMINI_API_KEY;

  afterEach(() => {
    process.env.GEMINI_API_KEY = origKey;
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('degrades gracefully when unconfigured or network fails', async () => {
    const disabled = new GeminiImageGenerator({ apiKey: '' });
    expect(disabled.isEnabled()).toBe(false);
    expect(
      await disabled.generate({
        outfitDescription: 'Navy Shirt',
        pose: 'Standing',
        background: 'Studio',
      }),
    ).toBeNull();

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('timeout')));
    const enabled = new GeminiImageGenerator({ apiKey: 'test-key' });
    expect(
      await enabled.generate({
        outfitDescription: 'Navy Shirt',
        pose: 'Standing',
        background: 'Studio',
      }),
    ).toBeNull();
  });

  it('requires consent before reference photo upload and deletes file from storage on delete', async () => {
    const removeMock = vi.fn().mockResolvedValue({ data: [], error: null });

    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === 'avatar_reference_photos') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: { id: 'ref-1', storage_path: 'prof-1/refs/front_123.webp' },
                    error: null,
                  }),
                }),
              }),
            }),
            delete: () => ({
              eq: () => ({
                eq: async () => ({ error: null }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      }),
      storage: {
        from: vi.fn(() => ({ remove: removeMock })),
      },
    };

    vi.doMock('@/lib/supabase/env', () => ({
      isSupabaseConfigured: () => true,
    }));

    vi.doMock('@/features/wardrobe/server', () => ({
      requireActiveWardrobeContext: async () => ({
        supabase: mockSupabase,
        user: { id: 'u1', email: 'u1@vault.local' },
        account: { id: 'a1' },
        profiles: [],
        activeProfile: { id: 'prof-1', name: 'Karthik' },
      }),
    }));

    vi.doMock('@/features/avatar/server', () => ({
      AVATAR_BUCKET: 'avatar-assets',
      listReferencePhotosForProfile: async () => [],
    }));

    const { POST, DELETE } = await import('@/app/api/avatar/photos/route');

    // Upload without consentAccepted=true -> 400
    const fd = new FormData();
    fd.append('slot', 'front');
    fd.append('consentAccepted', 'false');
    fd.append('photo', new File([new Uint8Array([1, 2, 3])], 'front.webp', { type: 'image/webp' }));

    const noConsentReq = {
      url: 'http://localhost/api/avatar/photos',
      formData: async () => fd,
    } as unknown as Request;
    const noConsentRes = await POST(noConsentReq);
    expect(noConsentRes.status).toBe(400);

    // Delete reference photo -> removes from Storage bucket `avatar-assets`
    const delRes = await DELETE(
      new Request('http://localhost/api/avatar/photos?id=ref-1', { method: 'DELETE' }),
    );
    expect(delRes.status).toBe(200);
    expect(removeMock).toHaveBeenCalledWith(['prof-1/refs/front_123.webp']);
  });

  it('enforces child parental gate (403), rate limit (429), and unavailable fallback (200)', async () => {
    let mockIsChild = true;
    let mockAllowAi = false;
    let mockUsedCount = 0;

    vi.doMock('@/lib/supabase/env', () => ({
      isSupabaseConfigured: () => true,
    }));

    vi.doMock('@/features/wardrobe/server', () => ({
      requireActiveWardrobeContext: async () => ({
        supabase: {},
        user: { id: 'u1', email: 'u1@vault.local' },
        account: { id: 'a1' },
        profiles: [],
        activeProfile: {
          id: 'prof-1',
          name: 'Aarav',
          is_child: mockIsChild,
          allow_ai_image_gen: mockAllowAi,
        },
      }),
    }));

    vi.doMock('@/features/avatar/server', () => ({
      countImageJobsLast24h: async () => mockUsedCount,
      listImageJobsForProfile: async () => [],
      listGeneratedImagesForProfile: async () => [],
      processImageJob: async () => undefined,
    }));

    const { POST } = await import('@/app/api/avatar/jobs/route');

    // Child profile blocked -> 403
    const childRes = await POST(
      new Request('http://localhost/api/avatar/jobs', {
        method: 'POST',
        body: JSON.stringify({ outfitDescription: 'Navy Shirt' }),
      }),
    );
    expect(childRes.status).toBe(403);

    // Unconfigured AI -> graceful 200 Unavailable (never fake image)
    mockIsChild = false;
    mockAllowAi = true;
    process.env.GEMINI_API_KEY = '';
    const unconfRes = await POST(
      new Request('http://localhost/api/avatar/jobs', {
        method: 'POST',
        body: JSON.stringify({ outfitDescription: 'Navy Shirt' }),
      }),
    );
    expect(unconfRes.status).toBe(200);
    const unconfJson = (await unconfRes.json()) as { available: boolean; status: string };
    expect(unconfJson.available).toBe(false);
    expect(unconfJson.status).toBe('unavailable');

    // Configured AI but quota exhausted -> 429
    process.env.GEMINI_API_KEY = 'fake-test-key-for-quota-check';
    mockUsedCount = 5;
    const quotaRes = await POST(
      new Request('http://localhost/api/avatar/jobs', {
        method: 'POST',
        body: JSON.stringify({ outfitDescription: 'Navy Shirt' }),
      }),
    );
    expect(quotaRes.status).toBe(429);
  });
});

describe('AvatarStudioWorkspace UI (4B)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('persists avatar customization and shows Unavailable / Disabled for child profiles', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ config: createDefaultAvatarConfig('prof-adult') }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { rerender } = render(
      <ThemeProvider>
        <ToastProvider>
          <AvatarStudioWorkspace
            profileName="Karthik"
            isChild={false}
            allowAiImageGen={true}
            measurementUnit="metric"
            initialConfig={createDefaultAvatarConfig('prof-adult')}
            initialReferencePhotos={[]}
            initialJobs={[]}
            initialGeneratedImages={[]}
            initialRemainingQuota={5}
            aiAvailable={false}
            wardrobeItems={[]}
            savedOutfits={[]}
          />
        </ToastProvider>
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /save avatar profile/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/avatar/config',
        expect.objectContaining({ method: 'PUT' }),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /c\. ai fashion images/i }));
    expect(screen.getAllByText('Unavailable').length).toBeGreaterThan(0);

    // Child profile shows Disabled for Child Profiles
    rerender(
      <ThemeProvider>
        <ToastProvider>
          <AvatarStudioWorkspace
            profileName="Aarav"
            isChild={true}
            allowAiImageGen={false}
            measurementUnit="metric"
            initialConfig={createDefaultAvatarConfig('prof-child')}
            initialReferencePhotos={[]}
            initialJobs={[]}
            initialGeneratedImages={[]}
            initialRemainingQuota={5}
            aiAvailable={true}
            wardrobeItems={[]}
            savedOutfits={[]}
          />
        </ToastProvider>
      </ThemeProvider>,
    );
    expect(screen.getByText('Disabled for Child Profiles')).toBeInTheDocument();
  });
});
