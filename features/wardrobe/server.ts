import type { SupabaseClient } from '@supabase/supabase-js';
import { getAuthenticatedProfileWorkspace } from '@/features/profiles/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type {
  ItemPhoto,
  ItemStatus,
  WardrobeCategory,
  WardrobeItem,
  WardrobeSubcategory,
} from './types';

export const WARDROBE_BUCKET = 'wardrobe-photos';
const SIGNED_URL_TTL_SECONDS = 3600; // 1 hour

export async function requireActiveWardrobeContext() {
  const workspace = await getAuthenticatedProfileWorkspace();
  if (!workspace || !workspace.activeProfile) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  return {
    supabase,
    user: workspace.user,
    account: workspace.account,
    profiles: workspace.profiles,
    activeProfile: workspace.activeProfile,
  };
}

export async function getWardrobeTaxonomy(supabase: SupabaseClient): Promise<{
  categories: WardrobeCategory[];
  subcategories: WardrobeSubcategory[];
}> {
  const [{ data: categories, error: catErr }, { data: subcategories, error: subErr }] =
    await Promise.all([
      supabase.from('categories').select('id, slug, name, sort_order').order('sort_order'),
      supabase
        .from('subcategories')
        .select('id, category_id, slug, name, sort_order')
        .order('sort_order'),
    ]);

  if (catErr) throw new Error(`Failed to load categories: ${catErr.message}`);
  if (subErr) throw new Error(`Failed to load subcategories: ${subErr.message}`);

  return {
    categories: (categories ?? []) as WardrobeCategory[],
    subcategories: (subcategories ?? []) as WardrobeSubcategory[],
  };
}

interface RawItemPhotoRow {
  id: string;
  item_id: string;
  profile_id: string;
  storage_path: string;
  thumbnail_path: string;
  mime_type: 'image/jpeg' | 'image/png' | 'image/webp';
  byte_size: number;
  width: number | null;
  height: number | null;
  is_primary: boolean;
  sort_order: number;
  created_at: string;
}

interface RawWardrobeItemRow {
  id: string;
  profile_id: string;
  name: string;
  category_id: string;
  subcategory_id: string;
  primary_color: string;
  secondary_color: string | null;
  style: string;
  pattern: string;
  occasions: string[] | null;
  seasons: string[] | null;
  material: string | null;
  fit: string | null;
  purchase_price: number | string | null;
  status: ItemStatus;
  is_favorite: boolean;
  is_shared: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  categories: { slug: string; name: string } | { slug: string; name: string }[] | null;
  subcategories: { slug: string; name: string } | { slug: string; name: string }[] | null;
  item_photos: RawItemPhotoRow[] | null;
}

function unwrapJoin(
  val: { slug: string; name: string } | { slug: string; name: string }[] | null,
): { slug: string; name: string } {
  if (!val) return { slug: 'unknown', name: 'Unknown' };
  return Array.isArray(val) ? (val[0] ?? { slug: 'unknown', name: 'Unknown' }) : val;
}

export async function signWardrobePhotoPaths(
  supabase: SupabaseClient,
  paths: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (paths.length === 0) return map;

  const unique = [...new Set(paths)];
  const { data, error } = await supabase.storage
    .from(WARDROBE_BUCKET)
    .createSignedUrls(unique, SIGNED_URL_TTL_SECONDS);

  if (error || !data) {
    return map;
  }

  for (const entry of data) {
    if (entry.path && entry.signedUrl) {
      map.set(entry.path, entry.signedUrl);
    }
  }

  return map;
}

async function hydrateWardrobeRows(
  supabase: SupabaseClient,
  rows: RawWardrobeItemRow[],
  signUrls = true,
): Promise<WardrobeItem[]> {
  const allPaths: string[] = [];
  if (signUrls) {
    for (const row of rows) {
      for (const photo of row.item_photos ?? []) {
        allPaths.push(photo.storage_path, photo.thumbnail_path);
      }
    }
  }

  const signedMap = signUrls ? await signWardrobePhotoPaths(supabase, allPaths) : new Map<string, string>();

  return rows.map((row) => {
    const cat = unwrapJoin(row.categories);
    const subcat = unwrapJoin(row.subcategories);
    const photos: ItemPhoto[] = [...(row.item_photos ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((photo) => ({
        ...photo,
        signed_url: signedMap.get(photo.storage_path) ?? null,
        thumbnail_url: signedMap.get(photo.thumbnail_path) ?? null,
      }));

    return {
      id: row.id,
      profile_id: row.profile_id,
      name: row.name,
      category_id: row.category_id,
      subcategory_id: row.subcategory_id,
      category_slug: cat.slug,
      category_name: cat.name,
      subcategory_slug: subcat.slug,
      subcategory_name: subcat.name,
      primary_color: row.primary_color,
      secondary_color: row.secondary_color,
      style: row.style,
      pattern: row.pattern,
      occasions: row.occasions ?? [],
      seasons: row.seasons ?? [],
      material: row.material,
      fit: row.fit,
      purchase_price:
        row.purchase_price !== null &&
        row.purchase_price !== undefined &&
        row.purchase_price !== '' &&
        Number(row.purchase_price) > 0
          ? Number(row.purchase_price)
          : null,
      status: row.status,
      is_favorite: row.is_favorite,
      is_shared: row.is_shared,
      archived_at: row.archived_at,
      created_at: row.created_at,
      updated_at: row.updated_at,
      photos,
    };
  });
}

const WARDROBE_ITEM_SELECT = `
  id,
  profile_id,
  name,
  category_id,
  subcategory_id,
  primary_color,
  secondary_color,
  style,
  pattern,
  occasions,
  seasons,
  material,
  fit,
  purchase_price,
  status,
  is_favorite,
  is_shared,
  archived_at,
  created_at,
  updated_at,
  categories:category_id ( slug, name ),
  subcategories:subcategory_id ( slug, name ),
  item_photos (
    id,
    item_id,
    profile_id,
    storage_path,
    thumbnail_path,
    mime_type,
    byte_size,
    width,
    height,
    is_primary,
    sort_order,
    created_at
  )
`;

export async function listWardrobeItemsForProfile(
  supabase: SupabaseClient,
  profileId: string,
  options?: { signUrls?: boolean },
): Promise<WardrobeItem[]> {
  const signUrls = options?.signUrls ?? true;
  const { data, error } = await supabase
    .from('wardrobe_items')
    .select(WARDROBE_ITEM_SELECT)
    .eq('profile_id', profileId)
    .order('created_at', { ascending: false });

  if (error) {
    // Graceful fallback if migration 0006 (purchase_price) hasn't been applied in Supabase yet
    if (error.message.includes('purchase_price')) {
      const legacySelect = WARDROBE_ITEM_SELECT.replace('purchase_price,', '');
      const retry = await supabase
        .from('wardrobe_items')
        .select(legacySelect)
        .eq('profile_id', profileId)
        .order('created_at', { ascending: false });

      if (!retry.error) {
        return hydrateWardrobeRows(
          supabase,
          (retry.data ?? []) as unknown as RawWardrobeItemRow[],
          signUrls,
        );
      }
    }
    throw new Error(`Failed to load wardrobe items: ${error.message}`);
  }

  return hydrateWardrobeRows(supabase, (data ?? []) as RawWardrobeItemRow[], signUrls);
}

export async function getWardrobeItemByIdForProfile(
  supabase: SupabaseClient,
  itemId: string,
  profileId: string,
): Promise<WardrobeItem | null> {
  const { data, error } = await supabase
    .from('wardrobe_items')
    .select(WARDROBE_ITEM_SELECT)
    .eq('id', itemId)
    .eq('profile_id', profileId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load wardrobe item: ${error.message}`);
  }
  if (!data) return null;

  const hydrated = await hydrateWardrobeRows(supabase, [data as RawWardrobeItemRow]);
  return hydrated[0] ?? null;
}
