import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { requireActiveWardrobeContext } from '@/features/wardrobe/server';
import { computeAndPersistStyleForProfile } from '@/features/intelligence/server';

export async function POST() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const updated = await computeAndPersistStyleForProfile(ctx.supabase, ctx.activeProfile.id);
    return NextResponse.json({ stored: true, preferences: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to recompute style signals';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
