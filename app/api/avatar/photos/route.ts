import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { checkRateLimit } from '@/lib/security/rate-limit';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_COMPRESSED_UPLOAD_BYTES,
  type AllowedImageMimeType,
} from '@/features/wardrobe/image-pipeline';
import { requireActiveWardrobeContext } from '@/features/wardrobe/server';
import { REFERENCE_CONSENT_TEXT } from '@/features/avatar/constants';
import { AVATAR_BUCKET, listReferencePhotosForProfile } from '@/features/avatar/server';
import type { ReferencePhotoSlot } from '@/features/avatar/types';

const VALID_SLOTS = new Set<ReferencePhotoSlot>(['front', 'side', 'full_body']);

const EXT_BY_MIME: Record<AllowedImageMimeType, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const rate = checkRateLimit(`avatar-photo:${ctx.activeProfile.id}`, 12, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Upload rate limit reached. Try again in ${rate.retryAfterSeconds}s.` },
        { status: 429 },
      );
    }

    const formData = await request.formData();
    const consentAccepted = formData.get('consentAccepted') === 'true';
    const consentText =
      (formData.get('consentText') as string | null)?.trim() || REFERENCE_CONSENT_TEXT;

    if (!consentAccepted) {
      return NextResponse.json(
        { error: 'Explicit consent is required before uploading a reference photograph.' },
        { status: 400 },
      );
    }

    const slot = formData.get('slot') as ReferencePhotoSlot;
    const file = formData.get('photo');

    if (!VALID_SLOTS.has(slot)) {
      return NextResponse.json({ error: 'Invalid reference photo slot.' }, { status: 400 });
    }

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Photo file is required.' }, { status: 400 });
    }

    const mimeType = file.type as AllowedImageMimeType;
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(mimeType)) {
      return NextResponse.json(
        { error: 'Only JPG, PNG, and WebP images are supported.' },
        { status: 400 },
      );
    }

    if (file.size <= 0 || file.size > MAX_COMPRESSED_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'Reference photo must be between 1 byte and 5 MB.' },
        { status: 400 },
      );
    }

    const { data: previous } = await ctx.supabase
      .from('avatar_reference_photos')
      .select('id, storage_path')
      .eq('profile_id', ctx.activeProfile.id)
      .eq('slot', slot)
      .maybeSingle();

    const ext = EXT_BY_MIME[mimeType];
    const storagePath = `${ctx.activeProfile.id}/refs/${slot}_${randomUUID()}.${ext}`;
    const buf = Buffer.from(await file.arrayBuffer());

    const { error: uploadErr } = await ctx.supabase.storage
      .from(AVATAR_BUCKET)
      .upload(storagePath, buf, { contentType: mimeType, upsert: false });

    if (uploadErr) {
      return NextResponse.json({ error: uploadErr.message }, { status: 400 });
    }

    const { error: upsertErr } = await ctx.supabase.from('avatar_reference_photos').upsert(
      {
        profile_id: ctx.activeProfile.id,
        slot,
        storage_path: storagePath,
        consent_granted_at: new Date().toISOString(),
        consent_text: consentText.slice(0, 300),
      },
      { onConflict: 'profile_id,slot' },
    );

    if (upsertErr) {
      await ctx.supabase.storage.from(AVATAR_BUCKET).remove([storagePath]);
      return NextResponse.json({ error: upsertErr.message }, { status: 400 });
    }

    if (previous?.storage_path) {
      await ctx.supabase.storage.from(AVATAR_BUCKET).remove([previous.storage_path]);
    }

    const photos = await listReferencePhotosForProfile(ctx.supabase, ctx.activeProfile.id);
    return NextResponse.json(
      { photos },
      { status: 201, headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to upload reference photo';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const rate = checkRateLimit(`avatar-photo:${ctx.activeProfile.id}`, 12, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Upload rate limit reached. Try again in ${rate.retryAfterSeconds}s.` },
        { status: 429 },
      );
    }

    const { searchParams } = new URL(request.url);
    const idParam = searchParams.get('id');
    const slotParam = searchParams.get('slot') as ReferencePhotoSlot | null;

    let query = ctx.supabase
      .from('avatar_reference_photos')
      .select('id, storage_path')
      .eq('profile_id', ctx.activeProfile.id);

    if (idParam) {
      query = query.eq('id', idParam);
    } else if (slotParam && VALID_SLOTS.has(slotParam)) {
      query = query.eq('slot', slotParam);
    } else {
      return NextResponse.json({ error: 'Photo id or slot is required.' }, { status: 400 });
    }

    const { data: row, error: fetchErr } = await query.maybeSingle();
    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 400 });
    }
    if (!row) {
      return NextResponse.json({ error: 'Reference photo not found' }, { status: 404 });
    }

    await ctx.supabase
      .from('avatar_reference_photos')
      .delete()
      .eq('id', row.id)
      .eq('profile_id', ctx.activeProfile.id);

    await ctx.supabase.storage.from(AVATAR_BUCKET).remove([row.storage_path]);

    const photos = await listReferencePhotosForProfile(ctx.supabase, ctx.activeProfile.id);
    return NextResponse.json({ photos }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to remove reference photo';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
