import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_COMPRESSED_UPLOAD_BYTES,
  MAX_PHOTOS_PER_ITEM,
  type AllowedImageMimeType,
} from '@/features/wardrobe/image-pipeline';
import {
  WARDROBE_BUCKET,
  getWardrobeItemByIdForProfile,
  requireActiveWardrobeContext,
} from '@/features/wardrobe/server';

const EXT_BY_MIME: Record<AllowedImageMimeType, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id: itemId } = await context.params;
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const { data: existingItem, error: itemErr } = await ctx.supabase
      .from('wardrobe_items')
      .select('id')
      .eq('id', itemId)
      .eq('profile_id', ctx.activeProfile.id)
      .maybeSingle();

    if (itemErr || !existingItem) {
      return NextResponse.json({ error: 'Wardrobe item not found' }, { status: 404 });
    }

    const { data: existingPhotos, error: countErr } = await ctx.supabase
      .from('item_photos')
      .select('id, sort_order, is_primary')
      .eq('item_id', itemId)
      .eq('profile_id', ctx.activeProfile.id)
      .order('sort_order', { ascending: true });

    if (countErr) {
      return NextResponse.json({ error: countErr.message }, { status: 400 });
    }

    if ((existingPhotos?.length ?? 0) >= MAX_PHOTOS_PER_ITEM) {
      return NextResponse.json(
        { error: `Maximum of ${MAX_PHOTOS_PER_ITEM} photos per item reached.` },
        { status: 400 },
      );
    }

    const formData = await request.formData();
    const fullFile = formData.get('full');
    const thumbFile = formData.get('thumb');
    const widthRaw = Number(formData.get('width') ?? 0) || null;
    const heightRaw = Number(formData.get('height') ?? 0) || null;
    const requestedPrimary = formData.get('is_primary') === 'true';

    if (!(fullFile instanceof File)) {
      return NextResponse.json({ error: 'Photo file is required.' }, { status: 400 });
    }

    const mimeType = fullFile.type as AllowedImageMimeType;
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(mimeType)) {
      return NextResponse.json(
        { error: 'Only JPG, PNG, and WebP images are supported.' },
        { status: 400 },
      );
    }

    if (fullFile.size <= 0 || fullFile.size > MAX_COMPRESSED_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'Compressed image must be between 1 byte and 5 MB.' },
        { status: 400 },
      );
    }

    const thumbBlob = thumbFile instanceof File ? thumbFile : fullFile;
    const thumbMime = ALLOWED_IMAGE_MIME_TYPES.includes(thumbBlob.type as AllowedImageMimeType)
      ? (thumbBlob.type as AllowedImageMimeType)
      : mimeType;

    const photoId = randomUUID();
    const ext = EXT_BY_MIME[mimeType];
    const thumbExt = EXT_BY_MIME[thumbMime];
    const storagePath = `${ctx.activeProfile.id}/${itemId}/${photoId}.${ext}`;
    const thumbnailPath = `${ctx.activeProfile.id}/${itemId}/${photoId}_thumb.${thumbExt}`;

    const fullBuffer = Buffer.from(await fullFile.arrayBuffer());
    const thumbBuffer = Buffer.from(await thumbBlob.arrayBuffer());

    const [{ error: uploadFullErr }, { error: uploadThumbErr }] = await Promise.all([
      ctx.supabase.storage.from(WARDROBE_BUCKET).upload(storagePath, fullBuffer, {
        contentType: mimeType,
        upsert: false,
      }),
      ctx.supabase.storage.from(WARDROBE_BUCKET).upload(thumbnailPath, thumbBuffer, {
        contentType: thumbMime,
        upsert: false,
      }),
    ]);

    if (uploadFullErr || uploadThumbErr) {
      const toRemove = [
        ...(uploadFullErr ? [] : [storagePath]),
        ...(uploadThumbErr ? [] : [thumbnailPath]),
      ];
      if (toRemove.length > 0) {
        await ctx.supabase.storage.from(WARDROBE_BUCKET).remove(toRemove);
      }
      return NextResponse.json(
        { error: uploadFullErr?.message ?? uploadThumbErr?.message ?? 'Photo upload failed' },
        { status: 400 },
      );
    }

    const hasPrimary = (existingPhotos ?? []).some((p) => p.is_primary);
    const shouldBePrimary = requestedPrimary || !hasPrimary;

    if (shouldBePrimary && hasPrimary) {
      await ctx.supabase
        .from('item_photos')
        .update({ is_primary: false })
        .eq('item_id', itemId)
        .eq('profile_id', ctx.activeProfile.id)
        .eq('is_primary', true);
    }

    const nextSortOrder =
      (existingPhotos ?? []).reduce((max, p) => Math.max(max, p.sort_order), -1) + 1;

    const { error: insertErr } = await ctx.supabase.from('item_photos').insert({
      id: photoId,
      item_id: itemId,
      profile_id: ctx.activeProfile.id,
      storage_path: storagePath,
      thumbnail_path: thumbnailPath,
      mime_type: mimeType,
      byte_size: fullFile.size,
      width: widthRaw,
      height: heightRaw,
      is_primary: shouldBePrimary,
      sort_order: nextSortOrder,
    });

    if (insertErr) {
      await ctx.supabase.storage.from(WARDROBE_BUCKET).remove([storagePath, thumbnailPath]);
      return NextResponse.json({ error: insertErr.message }, { status: 400 });
    }

    const item = await getWardrobeItemByIdForProfile(ctx.supabase, itemId, ctx.activeProfile.id);
    return NextResponse.json(
      { item },
      { status: 201, headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to upload photo';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const { id: itemId } = await context.params;
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const body = (await request.json()) as {
      primaryPhotoId?: string;
      photoOrder?: string[];
    };

    if (Array.isArray(body.photoOrder) && body.photoOrder.length > 0) {
      for (let i = 0; i < body.photoOrder.length; i += 1) {
        const photoId = body.photoOrder[i];
        await ctx.supabase
          .from('item_photos')
          .update({ sort_order: i })
          .eq('id', photoId)
          .eq('item_id', itemId)
          .eq('profile_id', ctx.activeProfile.id);
      }
    }

    if (body.primaryPhotoId) {
      await ctx.supabase
        .from('item_photos')
        .update({ is_primary: false })
        .eq('item_id', itemId)
        .eq('profile_id', ctx.activeProfile.id)
        .eq('is_primary', true);

      const { error: setPrimaryErr } = await ctx.supabase
        .from('item_photos')
        .update({ is_primary: true })
        .eq('id', body.primaryPhotoId)
        .eq('item_id', itemId)
        .eq('profile_id', ctx.activeProfile.id);

      if (setPrimaryErr) {
        return NextResponse.json({ error: setPrimaryErr.message }, { status: 400 });
      }
    }

    const item = await getWardrobeItemByIdForProfile(ctx.supabase, itemId, ctx.activeProfile.id);
    if (!item) {
      return NextResponse.json({ error: 'Wardrobe item not found' }, { status: 404 });
    }

    return NextResponse.json({ item }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update photos';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
