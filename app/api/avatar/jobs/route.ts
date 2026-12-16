import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';

export const maxDuration = 30;
import { checkRateLimit } from '@/lib/security/rate-limit';
import { getImageGenerator } from '@/lib/ai/gemini-image-gen';
import { requireActiveWardrobeContext } from '@/features/wardrobe/server';
import { DAILY_LOOKBOOK_QUOTA } from '@/features/avatar/constants';
import {
  countImageJobsLast24h,
  listGeneratedImagesForProfile,
  listImageJobsForProfile,
  processImageJob,
} from '@/features/avatar/server';

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const burst = checkRateLimit(`avatar-job:${ctx.activeProfile.id}`, 5, 5 * 60 * 1000);
    if (!burst.allowed) {
      return NextResponse.json(
        { error: `Please wait ${burst.retryAfterSeconds}s before queuing another lookbook job.` },
        { status: 429 },
      );
    }

    const [jobs, images, used] = await Promise.all([
      listImageJobsForProfile(ctx.supabase, ctx.activeProfile.id),
      listGeneratedImagesForProfile(ctx.supabase, ctx.activeProfile.id),
      countImageJobsLast24h(ctx.supabase, ctx.activeProfile.id),
    ]);

    return NextResponse.json(
      {
        available: getImageGenerator().isEnabled(),
        remainingQuota: Math.max(0, DAILY_LOOKBOOK_QUOTA - used),
        dailyLimit: DAILY_LOOKBOOK_QUOTA,
        jobs,
        images,
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load image jobs';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const burst = checkRateLimit(`avatar-job:${ctx.activeProfile.id}`, 5, 5 * 60 * 1000);
    if (!burst.allowed) {
      return NextResponse.json(
        { error: `Please wait ${burst.retryAfterSeconds}s before queuing another lookbook job.` },
        { status: 429 },
      );
    }

    // Disable for child profiles unless explicitly enabled
    if (ctx.activeProfile.is_child && !ctx.activeProfile.allow_ai_image_gen) {
      return NextResponse.json(
        {
          error: 'AI fashion image generation is disabled for child profiles.',
        },
        { status: 403 },
      );
    }

    const generator = getImageGenerator();
    if (!generator.isEnabled()) {
      return NextResponse.json({
        available: false,
        status: 'unavailable',
        notice:
          'Unavailable: no AI image provider key is configured on the server. 2D and 3D avatar views work normally.',
      });
    }

    const used = await countImageJobsLast24h(ctx.supabase, ctx.activeProfile.id);
    if (used >= DAILY_LOOKBOOK_QUOTA) {
      return NextResponse.json(
        {
          error: `Daily rate limit reached (${DAILY_LOOKBOOK_QUOTA}/${DAILY_LOOKBOOK_QUOTA} used today).`,
        },
        { status: 429 },
      );
    }

    const body = (await request.json()) as {
      outfitDescription?: string;
      outfitId?: string | null;
      referencePhotoId?: string | null;
      pose?: string;
      background?: string;
    };

    const promptSummary = body.outfitDescription?.trim() || 'Minimalist dark editorial ensemble';
    const pose = body.pose?.trim() || 'Editorial three-quarter turn';
    const background = body.background?.trim() || 'Minimal charcoal studio';

    const { data: createdJob, error: insertErr } = await ctx.supabase
      .from('image_jobs')
      .insert({
        profile_id: ctx.activeProfile.id,
        outfit_id: body.outfitId || null,
        reference_photo_id: body.referencePhotoId || null,
        prompt_summary: promptSummary.slice(0, 400),
        pose,
        background,
        provider: generator.providerName,
        status: 'pending',
      })
      .select('*')
      .single();

    if (insertErr || !createdJob) {
      return NextResponse.json(
        { error: insertErr?.message ?? 'Could not enqueue image job.' },
        { status: 400 },
      );
    }

    // Execute inside the request lifecycle so Vercel Serverless does not freeze background work
    const finalJob =
      (await processImageJob(ctx.supabase, createdJob.id, ctx.activeProfile.id, generator)) ??
      createdJob;

    return NextResponse.json(
      {
        available: true,
        job: finalJob,
        remainingQuota: Math.max(0, DAILY_LOOKBOOK_QUOTA - (used + 1)),
      },
      { status: 202, headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to enqueue image job';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
