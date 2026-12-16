import { randomUUID } from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ImageGenerator } from '@/lib/ai/image-gen';
import { createDefaultAvatarConfig } from './constants';
import type {
  AvatarConfig,
  AvatarReferencePhoto,
  GeneratedImageRecord,
  ImageJobRecord,
} from './types';

export const AVATAR_BUCKET = 'avatar-assets';
const SIGNED_URL_TTL_SECONDS = 3600;

async function signAvatarPaths(
  supabase: SupabaseClient,
  paths: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = [...new Set(paths.filter(Boolean))];
  if (unique.length === 0) return map;

  const { data, error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .createSignedUrls(unique, SIGNED_URL_TTL_SECONDS);

  if (error || !data) return map;

  for (const entry of data) {
    if (entry.path && entry.signedUrl) {
      map.set(entry.path, entry.signedUrl);
    }
  }
  return map;
}

export async function getAvatarConfigForProfile(
  supabase: SupabaseClient,
  profileId: string,
): Promise<AvatarConfig> {
  const { data, error } = await supabase
    .from('avatar_configs')
    .select('*')
    .eq('profile_id', profileId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load avatar config: ${error.message}`);
  }

  if (!data) {
    const { data: created, error: insertErr } = await supabase
      .from('avatar_configs')
      .insert({ profile_id: profileId })
      .select('*')
      .single();

    if (insertErr || !created) {
      return createDefaultAvatarConfig(profileId);
    }
    return created as AvatarConfig;
  }

  const row = data as AvatarConfig;
  return {
    ...row,
    height_cm: row.height_cm !== null ? Number(row.height_cm) : null,
    weight_kg: row.weight_kg !== null ? Number(row.weight_kg) : null,
    shoulder_width_cm: row.shoulder_width_cm !== null ? Number(row.shoulder_width_cm) : null,
    chest_cm: row.chest_cm !== null ? Number(row.chest_cm) : null,
    waist_cm: row.waist_cm !== null ? Number(row.waist_cm) : null,
    hip_cm: row.hip_cm !== null ? Number(row.hip_cm) : null,
  };
}

export async function listReferencePhotosForProfile(
  supabase: SupabaseClient,
  profileId: string,
): Promise<AvatarReferencePhoto[]> {
  const { data, error } = await supabase
    .from('avatar_reference_photos')
    .select('*')
    .eq('profile_id', profileId)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(`Failed to load reference photos: ${error.message}`);
  }

  const rows = (data ?? []) as Omit<AvatarReferencePhoto, 'signed_url'>[];
  const signed = await signAvatarPaths(
    supabase,
    rows.map((r) => r.storage_path),
  );

  return rows.map((row) => ({
    ...row,
    signed_url: signed.get(row.storage_path) ?? null,
  }));
}

export async function listImageJobsForProfile(
  supabase: SupabaseClient,
  profileId: string,
  limit = 15,
): Promise<ImageJobRecord[]> {
  const { data, error } = await supabase
    .from('image_jobs')
    .select('*')
    .eq('profile_id', profileId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Failed to load image jobs: ${error.message}`);
  }

  return (data ?? []) as ImageJobRecord[];
}

export async function listGeneratedImagesForProfile(
  supabase: SupabaseClient,
  profileId: string,
  limit = 20,
): Promise<GeneratedImageRecord[]> {
  const { data, error } = await supabase
    .from('generated_images')
    .select('*')
    .eq('profile_id', profileId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Failed to load generated images: ${error.message}`);
  }

  const rows = (data ?? []) as Omit<GeneratedImageRecord, 'signed_url'>[];
  const signed = await signAvatarPaths(
    supabase,
    rows.map((r) => r.storage_path),
  );

  return rows.map((row) => ({
    ...row,
    signed_url: signed.get(row.storage_path) ?? null,
  }));
}

export async function countImageJobsLast24h(
  supabase: SupabaseClient,
  profileId: string,
): Promise<number> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error } = await supabase
    .from('image_jobs')
    .select('id', { count: 'exact', head: true })
    .eq('profile_id', profileId)
    .in('status', ['pending', 'processing', 'done'])
    .gte('created_at', since);

  if (error) return 0;
  return count ?? 0;
}

export async function processImageJob(
  supabase: SupabaseClient,
  jobId: string,
  profileId: string,
  generator: ImageGenerator,
): Promise<ImageJobRecord | null> {
  const { data: job, error: fetchErr } = await supabase
    .from('image_jobs')
    .select('*')
    .eq('id', jobId)
    .eq('profile_id', profileId)
    .maybeSingle();

  if (fetchErr || !job) return null;
  const typedJob = job as ImageJobRecord;

  await supabase
    .from('image_jobs')
    .update({
      status: 'processing',
      attempts: typedJob.attempts + 1,
      error_message: null,
    })
    .eq('id', jobId)
    .eq('profile_id', profileId);

  if (!generator.isEnabled()) {
    const { data: failedRow } = await supabase
      .from('image_jobs')
      .update({
        status: 'failed',
        error_message: 'Unavailable: no AI image provider is configured on this server.',
      })
      .eq('id', jobId)
      .eq('profile_id', profileId)
      .select('*')
      .maybeSingle();
    return (failedRow as ImageJobRecord | null) ?? null;
  }

  let referenceBase64: string | null = null;
  let referenceMime: 'image/jpeg' | 'image/png' | 'image/webp' | null = null;

  if (typedJob.reference_photo_id) {
    const { data: refRow } = await supabase
      .from('avatar_reference_photos')
      .select('storage_path')
      .eq('id', typedJob.reference_photo_id)
      .eq('profile_id', profileId)
      .maybeSingle();

    if (refRow?.storage_path) {
      const { data: downloaded } = await supabase.storage
        .from(AVATAR_BUCKET)
        .download(refRow.storage_path);
      if (downloaded) {
        referenceBase64 = Buffer.from(await downloaded.arrayBuffer()).toString('base64');
        referenceMime = refRow.storage_path.endsWith('.jpg')
          ? 'image/jpeg'
          : refRow.storage_path.endsWith('.png')
            ? 'image/png'
            : 'image/webp';
      }
    }
  }

  const output = await generator.generate({
    outfitDescription: typedJob.prompt_summary,
    pose: typedJob.pose,
    background: typedJob.background,
    referenceImageBase64: referenceBase64,
    referenceMimeType: referenceMime,
  });

  if (!output) {
    const providerMsg =
      generator.getLastError?.() ||
      'AI image provider failed, timed out, or rate-limited this request.';
    const { data: failedRow } = await supabase
      .from('image_jobs')
      .update({
        status: 'failed',
        error_message: providerMsg,
      })
      .eq('id', jobId)
      .eq('profile_id', profileId)
      .select('*')
      .maybeSingle();
    return (failedRow as ImageJobRecord | null) ?? null;
  }

  const ext =
    output.mimeType === 'image/jpeg' ? 'jpg' : output.mimeType === 'image/webp' ? 'webp' : 'png';
  const storagePath = `${profileId}/generated/${randomUUID()}.${ext}`;
  const buffer = Buffer.from(output.imageBase64, 'base64');

  const { error: uploadErr } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(storagePath, buffer, { contentType: output.mimeType, upsert: false });

  if (uploadErr) {
    const { data: failedRow } = await supabase
      .from('image_jobs')
      .update({
        status: 'failed',
        error_message: uploadErr.message,
      })
      .eq('id', jobId)
      .eq('profile_id', profileId)
      .select('*')
      .maybeSingle();
    return (failedRow as ImageJobRecord | null) ?? null;
  }

  const { error: insertErr } = await supabase.from('generated_images').insert({
    job_id: jobId,
    profile_id: profileId,
    outfit_id: typedJob.outfit_id,
    storage_path: storagePath,
    mime_type: output.mimeType,
    provider: output.provider,
    label: 'AI-generated',
  });

  if (insertErr) {
    await supabase.storage.from(AVATAR_BUCKET).remove([storagePath]);
    const { data: failedRow } = await supabase
      .from('image_jobs')
      .update({ status: 'failed', error_message: insertErr.message })
      .eq('id', jobId)
      .eq('profile_id', profileId)
      .select('*')
      .maybeSingle();
    return (failedRow as ImageJobRecord | null) ?? null;
  }

  const { data: doneRow } = await supabase
    .from('image_jobs')
    .update({ status: 'done', error_message: null })
    .eq('id', jobId)
    .eq('profile_id', profileId)
    .select('*')
    .maybeSingle();

  return (doneRow as ImageJobRecord | null) ?? null;
}
