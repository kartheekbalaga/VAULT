import type { SupabaseClient } from '@supabase/supabase-js';
import { listWardrobeItemsForProfile } from '@/features/wardrobe/server';
import type { WardrobeItem } from '@/features/wardrobe/types';
import type {
  OutfitCollection,
  OutfitHistoryRecord,
  OutfitSlot,
  OutfitSlotHealth,
  SavedOutfit,
  SavedOutfitItemSlot,
  SavedOutfitSlotSnapshot,
} from './types';

interface RawOutfitItemRow {
  id: string;
  outfit_id: string;
  profile_id: string;
  wardrobe_item_id: string | null;
  slot: OutfitSlot;
  sort_order: number;
  is_missing: boolean;
  item_snapshot: SavedOutfitSlotSnapshot | null;
}

interface RawOutfitRow {
  id: string;
  profile_id: string;
  name: string;
  occasion: string | null;
  mood: string | null;
  notes: string | null;
  is_shared: boolean;
  created_at: string;
  updated_at: string;
  outfit_items: RawOutfitItemRow[] | null;
}

export function resolveOutfitSlotHealth(
  row: Pick<RawOutfitItemRow, 'wardrobe_item_id' | 'is_missing'>,
  item: WardrobeItem | null,
): OutfitSlotHealth {
  if (!row.wardrobe_item_id || row.is_missing || !item) {
    return 'missing';
  }
  if (item.archived_at) {
    return 'archived';
  }
  return 'ok';
}

interface HydrationExtras {
  favoriteIds: Set<string>;
  parentByVariationId: Map<string, string | null>;
  outfitNameById: Map<string, string>;
  collectionIdsByOutfitId: Map<string, string[]>;
}

function hydrateOutfitRows(
  rows: RawOutfitRow[],
  itemsById: Map<string, WardrobeItem>,
  extras?: HydrationExtras,
): SavedOutfit[] {
  return rows.map((row) => {
    const slots: SavedOutfitItemSlot[] = [...(row.outfit_items ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((slotRow) => {
        const linkedItem = slotRow.wardrobe_item_id
          ? (itemsById.get(slotRow.wardrobe_item_id) ?? null)
          : null;
        const health = resolveOutfitSlotHealth(slotRow, linkedItem);

        return {
          id: slotRow.id,
          outfit_id: slotRow.outfit_id,
          profile_id: slotRow.profile_id,
          wardrobe_item_id: slotRow.wardrobe_item_id,
          slot: slotRow.slot,
          sort_order: slotRow.sort_order,
          is_missing: slotRow.is_missing || health === 'missing',
          item_snapshot: slotRow.item_snapshot ?? {},
          health,
          item: linkedItem,
        };
      });

    const parentId = extras?.parentByVariationId.get(row.id) ?? null;

    return {
      id: row.id,
      profile_id: row.profile_id,
      name: row.name,
      occasion: row.occasion,
      mood: row.mood,
      notes: row.notes,
      is_shared: row.is_shared,
      is_favorite: extras ? extras.favoriteIds.has(row.id) : false,
      parent_outfit_id: parentId,
      parent_outfit_name: parentId ? (extras?.outfitNameById.get(parentId) ?? null) : null,
      collection_ids: extras?.collectionIdsByOutfitId.get(row.id) ?? [],
      created_at: row.created_at,
      updated_at: row.updated_at,
      items: slots,
    };
  });
}

const OUTFIT_SELECT = `
  id,
  profile_id,
  name,
  occasion,
  mood,
  notes,
  is_shared,
  created_at,
  updated_at,
  outfit_items (
    id,
    outfit_id,
    profile_id,
    wardrobe_item_id,
    slot,
    sort_order,
    is_missing,
    item_snapshot
  )
`;

async function loadProfileOutfitExtras(
  supabase: SupabaseClient,
  profileId: string,
  allOutfitRows: RawOutfitRow[],
): Promise<HydrationExtras> {
  const [{ data: favs }, { data: vars }, { data: colLinks }] = await Promise.all([
    supabase.from('favorites').select('outfit_id').eq('profile_id', profileId),
    supabase
      .from('outfit_variations')
      .select('variation_outfit_id, parent_outfit_id')
      .eq('profile_id', profileId),
    supabase
      .from('collection_outfits')
      .select('collection_id, outfit_id')
      .eq('profile_id', profileId),
  ]);

  const favoriteIds = new Set((favs ?? []).map((f: { outfit_id: string }) => f.outfit_id));
  const parentByVariationId = new Map<string, string | null>();
  for (const v of (vars ?? []) as {
    variation_outfit_id: string;
    parent_outfit_id: string | null;
  }[]) {
    parentByVariationId.set(v.variation_outfit_id, v.parent_outfit_id);
  }

  const outfitNameById = new Map(allOutfitRows.map((o) => [o.id, o.name]));
  const collectionIdsByOutfitId = new Map<string, string[]>();
  for (const link of (colLinks ?? []) as { collection_id: string; outfit_id: string }[]) {
    const arr = collectionIdsByOutfitId.get(link.outfit_id) ?? [];
    arr.push(link.collection_id);
    collectionIdsByOutfitId.set(link.outfit_id, arr);
  }

  return {
    favoriteIds,
    parentByVariationId,
    outfitNameById,
    collectionIdsByOutfitId,
  };
}

export async function listSavedOutfitsForProfile(
  supabase: SupabaseClient,
  profileId: string,
  preloadedItems?: WardrobeItem[],
): Promise<SavedOutfit[]> {
  const [{ data, error }, wardrobeItems] = await Promise.all([
    supabase
      .from('outfits')
      .select(OUTFIT_SELECT)
      .eq('profile_id', profileId)
      .order('created_at', { ascending: false }),
    preloadedItems
      ? Promise.resolve(preloadedItems)
      : listWardrobeItemsForProfile(supabase, profileId),
  ]);

  if (error) {
    throw new Error(`Failed to load saved outfits: ${error.message}`);
  }

  const rows = (data ?? []) as RawOutfitRow[];
  const extras = await loadProfileOutfitExtras(supabase, profileId, rows);
  const itemsById = new Map(wardrobeItems.map((i) => [i.id, i]));
  return hydrateOutfitRows(rows, itemsById, extras);
}

export async function getSavedOutfitByIdForProfile(
  supabase: SupabaseClient,
  outfitId: string,
  profileId: string,
): Promise<SavedOutfit | null> {
  const { data, error } = await supabase
    .from('outfits')
    .select(OUTFIT_SELECT)
    .eq('id', outfitId)
    .eq('profile_id', profileId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load saved outfit: ${error.message}`);
  }
  if (!data) return null;

  const row = data as RawOutfitRow;
  const itemIds = [
    ...new Set(
      (row.outfit_items ?? [])
        .map((s) => s.wardrobe_item_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const [extras, allWardrobe] = await Promise.all([
    loadProfileOutfitExtras(supabase, profileId, [row]),
    itemIds.length > 0
      ? listWardrobeItemsForProfile(supabase, profileId, { signUrls: true })
      : Promise.resolve([]),
  ]);

  const itemsById = new Map(allWardrobe.map((i) => [i.id, i]));
  return hydrateOutfitRows([row], itemsById, extras)[0] ?? null;
}

export async function listOutfitHistoryForProfile(
  supabase: SupabaseClient,
  profileId: string,
  limit = 40,
): Promise<OutfitHistoryRecord[]> {
  const { data, error } = await supabase
    .from('outfit_history')
    .select('id, profile_id, outfit_id, outfit_name, item_ids, worn_date, created_at')
    .eq('profile_id', profileId)
    .order('worn_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Failed to load outfit wear history: ${error.message}`);
  }

  return (data ?? []) as OutfitHistoryRecord[];
}

export async function listCollectionsForProfile(
  supabase: SupabaseClient,
  profileId: string,
): Promise<OutfitCollection[]> {
  const [{ data: collections, error }, { data: links }] = await Promise.all([
    supabase
      .from('collections')
      .select('id, profile_id, name, description, created_at, updated_at')
      .eq('profile_id', profileId)
      .order('created_at', { ascending: false }),
    supabase
      .from('collection_outfits')
      .select('collection_id, outfit_id, sort_order')
      .eq('profile_id', profileId)
      .order('sort_order', { ascending: true }),
  ]);

  if (error) {
    throw new Error(`Failed to load collections: ${error.message}`);
  }

  const outfitIdsByCol = new Map<string, string[]>();
  for (const link of (links ?? []) as { collection_id: string; outfit_id: string }[]) {
    const arr = outfitIdsByCol.get(link.collection_id) ?? [];
    arr.push(link.outfit_id);
    outfitIdsByCol.set(link.collection_id, arr);
  }

  return ((collections ?? []) as Omit<OutfitCollection, 'outfit_ids'>[]).map((c) => ({
    ...c,
    outfit_ids: outfitIdsByCol.get(c.id) ?? [],
  }));
}
