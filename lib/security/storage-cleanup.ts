import type { SupabaseClient } from '@supabase/supabase-js';
import { AVATAR_BUCKET } from '@/features/avatar/server';
import { WARDROBE_BUCKET } from '@/features/wardrobe/server';

export const WARDROBE_STORAGE_BUCKET = WARDROBE_BUCKET;
export const AVATAR_STORAGE_BUCKET = AVATAR_BUCKET;

export interface ProfileStorageInventory {
  wardrobePaths: string[];
  avatarPaths: string[];
}

export async function listProfileStoragePaths(
  supabase: SupabaseClient,
  profileId: string,
): Promise<ProfileStorageInventory> {
  const [{ data: itemPhotos }, { data: refPhotos }, { data: genImages }] = await Promise.all([
    supabase
      .from('item_photos')
      .select('storage_path, thumbnail_path')
      .eq('profile_id', profileId),
    supabase.from('avatar_reference_photos').select('storage_path').eq('profile_id', profileId),
    supabase.from('generated_images').select('storage_path').eq('profile_id', profileId),
  ]);

  const wardrobeSet = new Set<string>();
  for (const row of (itemPhotos ?? []) as { storage_path?: string; thumbnail_path?: string }[]) {
    if (row.storage_path) wardrobeSet.add(row.storage_path);
    if (row.thumbnail_path) wardrobeSet.add(row.thumbnail_path);
  }

  const avatarSet = new Set<string>();
  for (const row of (refPhotos ?? []) as { storage_path?: string }[]) {
    if (row.storage_path) avatarSet.add(row.storage_path);
  }
  for (const row of (genImages ?? []) as { storage_path?: string }[]) {
    if (row.storage_path) avatarSet.add(row.storage_path);
  }

  // Also check top-level folder listing inside private buckets for any stray files under profileId/
  for (const [bucket, targetSet] of [
    [WARDROBE_STORAGE_BUCKET, wardrobeSet],
    [AVATAR_STORAGE_BUCKET, avatarSet],
  ] as const) {
    try {
      const { data: listed } = await supabase.storage.from(bucket).list(profileId, { limit: 100 });
      if (Array.isArray(listed)) {
        for (const obj of listed) {
          if (obj.name && !obj.name.startsWith('.')) {
            targetSet.add(`${profileId}/${obj.name}`);
          }
        }
      }
    } catch {
      // Non-fatal if bucket list fails
    }
  }

  return {
    wardrobePaths: [...wardrobeSet],
    avatarPaths: [...avatarSet],
  };
}

/**
 * Deletes every file belonging to a profile from both private Storage buckets.
 * Must run BEFORE deleting the profile row so Storage RLS policies still validate ownership.
 */
export async function deleteProfileStorageFiles(
  supabase: SupabaseClient,
  profileId: string,
): Promise<ProfileStorageInventory> {
  const inventory = await listProfileStoragePaths(supabase, profileId);

  if (inventory.wardrobePaths.length > 0) {
    await supabase.storage.from(WARDROBE_STORAGE_BUCKET).remove(inventory.wardrobePaths);
  }
  if (inventory.avatarPaths.length > 0) {
    await supabase.storage.from(AVATAR_STORAGE_BUCKET).remove(inventory.avatarPaths);
  }

  return inventory;
}
