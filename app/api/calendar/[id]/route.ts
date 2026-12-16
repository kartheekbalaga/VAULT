import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { requireActiveWardrobeContext } from '@/features/wardrobe/server';

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const { id } = await context.params;
    const { data, error } = await ctx.supabase
      .from('outfit_calendar')
      .delete()
      .eq('id', id)
      .eq('profile_id', ctx.activeProfile.id)
      .select('id')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (!data) {
      return NextResponse.json({ error: 'Calendar entry not found' }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id: data.id });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to remove scheduled outfit';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
