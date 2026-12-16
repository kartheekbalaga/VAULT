import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { requireActiveWardrobeContext } from '@/features/wardrobe/server';

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const body = (await request.json()) as {
      occasion?: string | null;
      mood?: string | null;
      feedback_type?: 'like' | 'reject';
      reason?: string | null;
      outfit_snapshot?: Record<string, unknown>;
      item_ids?: string[];
    };

    if (body.feedback_type !== 'like' && body.feedback_type !== 'reject') {
      return NextResponse.json(
        { error: 'feedback_type must be "like" or "reject".' },
        { status: 400 },
      );
    }

    const { data, error } = await ctx.supabase
      .from('recommendation_feedback')
      .insert({
        profile_id: ctx.activeProfile.id,
        occasion: body.occasion?.trim() || null,
        mood: body.mood?.trim() || null,
        feedback_type: body.feedback_type,
        reason: body.reason?.trim() || null,
        outfit_snapshot: body.outfit_snapshot ?? {},
        item_ids: Array.isArray(body.item_ids) ? body.item_ids : [],
      })
      .select('id, feedback_type, created_at')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ feedback: data }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to store feedback';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
