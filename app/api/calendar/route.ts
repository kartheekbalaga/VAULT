import { NextResponse } from 'next/server';
import { toFriendlyApiError } from '@/lib/errors';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import {
  listWardrobeItemsForProfile,
  requireActiveWardrobeContext,
} from '@/features/wardrobe/server';
import { listOutfitHistoryForProfile, listSavedOutfitsForProfile } from '@/features/outfits/server';
import { listCalendarEntriesForProfile } from '@/features/intelligence/server';
import { detectRepetitionWarnings } from '@/features/intelligence/calendar';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const [entries, history] = await Promise.all([
      listCalendarEntriesForProfile(ctx.supabase, ctx.activeProfile.id),
      listOutfitHistoryForProfile(ctx.supabase, ctx.activeProfile.id, 90),
    ]);

    return NextResponse.json(
      { entries, history },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load outfit calendar';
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

    const body = (await request.json()) as {
      planned_date?: string;
      outfit_id?: string | null;
      outfit_name?: string;
      item_ids?: string[];
      occasion?: string | null;
      notes?: string | null;
    };

    const plannedDate = body.planned_date?.trim() ?? '';
    if (!ISO_DATE_RE.test(plannedDate)) {
      return NextResponse.json(
        { error: 'Please provide a valid date in YYYY-MM-DD format.' },
        { status: 400 },
      );
    }

    let outfitName = body.outfit_name?.trim() ?? '';
    let itemIds = Array.isArray(body.item_ids)
      ? body.item_ids.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [];
    let occasion = body.occasion?.trim() || null;

    // Resolve saved outfit items & name if outfit_id was passed
    if (body.outfit_id) {
      const outfits = await listSavedOutfitsForProfile(ctx.supabase, ctx.activeProfile.id);
      const matched = outfits.find((o) => o.id === body.outfit_id);
      if (!matched) {
        return NextResponse.json(
          { error: 'Selected outfit was not found in this profile.' },
          { status: 404 },
        );
      }
      if (!outfitName) outfitName = matched.name;
      if (!occasion && matched.occasion) occasion = matched.occasion;
      if (itemIds.length === 0) {
        itemIds = matched.items
          .map((s) => s.wardrobe_item_id)
          .filter((id): id is string => Boolean(id));
      }
    }

    if (outfitName.length < 1 || outfitName.length > 120) {
      return NextResponse.json(
        { error: 'Outfit name must be between 1 and 120 characters.' },
        { status: 400 },
      );
    }

    const { data, error } = await ctx.supabase
      .from('outfit_calendar')
      .insert({
        profile_id: ctx.activeProfile.id,
        planned_date: plannedDate,
        outfit_id: body.outfit_id ?? null,
        outfit_name: outfitName,
        item_ids: itemIds,
        occasion,
        notes: body.notes?.trim().slice(0, 300) || null,
      })
      .select(
        'id, profile_id, planned_date, outfit_id, outfit_name, item_ids, occasion, notes, created_at, updated_at',
      )
      .single();

    if (error || !data) {
      return NextResponse.json(
        {
          error: toFriendlyApiError(
            'api.calendar.post',
            error,
            'Could not schedule outfit on that date.',
          ),
        },
        { status: 400 },
      );
    }

    const [items, history, entries] = await Promise.all([
      listWardrobeItemsForProfile(ctx.supabase, ctx.activeProfile.id, { signUrls: false }),
      listOutfitHistoryForProfile(ctx.supabase, ctx.activeProfile.id, 90),
      listCalendarEntriesForProfile(ctx.supabase, ctx.activeProfile.id),
    ]);

    const warnings = detectRepetitionWarnings({
      targetDate: plannedDate,
      itemIds,
      outfitId: body.outfit_id ?? null,
      excludeCalendarId: data.id,
      wearHistory: history,
      calendarEntries: entries,
      items,
    });

    return NextResponse.json({ entry: data, warnings }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to plan outfit';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
