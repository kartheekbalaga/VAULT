import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';

export const maxDuration = 30;
import { checkRateLimit } from '@/lib/security/rate-limit';
import { getImageGenerator } from '@/lib/ai/gemini-image-gen';
import { requireActiveWardrobeContext } from '@/features/wardrobe/server';
import { DAILY_LOOKBOOK_QUOTA } from '@/features/avatar/constants';
import { countImageJobsLast24h, processImageJob } from '@/features/avatar/server';

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id: jobId } = await context.params;
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const burst = checkRateLimit(`avatar-job:${ctx.activeProfile.id}`, 5, 5 * 60 * 1000);
    if (!burst.allowed) {
      return NextResponse.json(
        { error: `Please wait ${burst.retryAfterSeconds}s before retrying.` },
        { status: 429 },
      );
    }

    if (ctx.activeProfile.is_child && !ctx.activeProfile.allow_ai_image_gen) {
      return NextResponse.json(
        { error: 'AI fashion image generation is disabled for child profiles.' },
        { status: 403 },
      );
    }

    const generator = getImageGenerator();
    if (!generator.isEnabled()) {
      return NextResponse.json({
        available: false,
        notice: 'Unavailable: AI image provider is not configured.',
      });
    }

    const used = await countImageJobsLast24h(ctx.supabase, ctx.activeProfile.id);
    if (used >= DAILY_LOOKBOOK_QUOTA) {
      return NextResponse.json(
        { error: `Daily rate limit reached (${DAILY_LOOKBOOK_QUOTA}/day).` },
        { status: 429 },
      );
    }

    const { data: job, error } = await ctx.supabase
      .from('image_jobs')
      .update({ status: 'pending', error_message: null })
      .eq('id', jobId)
      .eq('profile_id', ctx.activeProfile.id)
      .select('*')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (!job) {
      return NextResponse.json({ error: 'Image job not found' }, { status: 404 });
    }

    const finalJob =
      (await processImageJob(ctx.supabase, job.id, ctx.activeProfile.id, generator)) ?? job;

    return NextResponse.json(
      { available: true, job: finalJob },
      { status: 202, headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to retry image job';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
