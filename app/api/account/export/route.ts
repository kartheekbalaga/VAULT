import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { getActiveProfileFromCookie } from '@/lib/security/profile-session';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { listProfileStoragePaths } from '@/lib/security/storage-cleanup';
import { logError } from '@/lib/logger';
import { ensureHouseholdAccount } from '@/features/profiles/server';

export async function GET(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rate = checkRateLimit(`export:${user.id}`, 5, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Export rate limit reached. Try again in ${rate.retryAfterSeconds}s.` },
        { status: 429 },
      );
    }

    const { searchParams } = new URL(request.url);
    const scopeParam = searchParams.get('scope') === 'account' ? 'account' : 'profile';

    const account = await ensureHouseholdAccount(supabase, user.id);
    const activeSession = await getActiveProfileFromCookie();

    const { data: allProfiles, error: profErr } = await supabase
      .from('profiles')
      .select(
        'id, account_id, name, role, is_child, avatar_key, accent_color, allow_ai_image_gen, allow_external_sharing, temp_unit, measurement_unit, currency, created_at, updated_at',
      )
      .eq('account_id', account.id)
      .order('created_at', { ascending: true });

    if (profErr) {
      return NextResponse.json({ error: profErr.message }, { status: 400 });
    }

    const profiles = (allProfiles ?? []) as { id: string; name: string }[];
    const targetProfiles =
      scopeParam === 'profile' && activeSession
        ? profiles.filter((p) => p.id === activeSession.profileId)
        : profiles;

    if (scopeParam === 'profile' && targetProfiles.length === 0) {
      return NextResponse.json(
        { error: 'Select an active profile to export profile data, or choose Account scope.' },
        { status: 400 },
      );
    }

    const exportedProfiles = await Promise.all(
      targetProfiles.map(async (profile) => {
        const pid = profile.id;
        const [
          wardrobeItems,
          outfits,
          favorites,
          collections,
          history,
          calendar,
          stylePrefs,
          avatarConfig,
          refPhotos,
          imageJobs,
          generatedImages,
          storageFiles,
        ] = await Promise.all([
          supabase.from('wardrobe_items').select('*').eq('profile_id', pid),
          supabase.from('outfits').select('*, outfit_items(*)').eq('profile_id', pid),
          supabase.from('favorites').select('*').eq('profile_id', pid),
          supabase.from('collections').select('*, collection_outfits(*)').eq('profile_id', pid),
          supabase.from('outfit_history').select('*').eq('profile_id', pid),
          supabase.from('outfit_calendar').select('*').eq('profile_id', pid),
          supabase.from('style_preferences').select('*').eq('profile_id', pid).maybeSingle(),
          supabase.from('avatar_configs').select('*').eq('profile_id', pid).maybeSingle(),
          supabase.from('avatar_reference_photos').select('*').eq('profile_id', pid),
          supabase.from('image_jobs').select('*').eq('profile_id', pid),
          supabase.from('generated_images').select('*').eq('profile_id', pid),
          listProfileStoragePaths(supabase, pid),
        ]);

        return {
          profile,
          wardrobe_items: wardrobeItems.data ?? [],
          outfits: outfits.data ?? [],
          favorites: favorites.data ?? [],
          collections: collections.data ?? [],
          outfit_history: history.data ?? [],
          outfit_calendar: calendar.data ?? [],
          style_preferences: stylePrefs.data ?? null,
          avatar_config: avatarConfig.data ?? null,
          avatar_reference_photos: refPhotos.data ?? [],
          image_jobs: imageJobs.data ?? [],
          generated_images: generatedImages.data ?? [],
          storage_files: storageFiles,
        };
      }),
    );

    const payload = {
      exported_at: new Date().toISOString(),
      scope: scopeParam,
      account: {
        id: account.id,
        household_name: account.household_name,
        default_temp_unit: account.default_temp_unit,
        default_measurement_unit: account.default_measurement_unit,
        default_currency: account.default_currency,
        created_at: account.created_at,
      },
      profiles: exportedProfiles,
    };

    const filename = `vault-${scopeParam}-export-${new Date().toISOString().slice(0, 10)}.json`;
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    logError('api.account.export', err);
    const message = err instanceof Error ? err.message : 'Failed to export VAULT data';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
