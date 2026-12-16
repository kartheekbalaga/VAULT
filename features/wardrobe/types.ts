export type ItemStatus = 'clean' | 'worn' | 'laundry';
export type WardrobeSort = 'newest' | 'name' | 'category' | 'color';

export interface WardrobeCategory {
  id: string;
  slug: string;
  name: string;
  sort_order: number;
}

export interface WardrobeSubcategory {
  id: string;
  category_id: string;
  slug: string;
  name: string;
  sort_order: number;
}

export interface ItemPhoto {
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
  signed_url: string | null;
  thumbnail_url: string | null;
}

export interface WardrobeItem {
  id: string;
  profile_id: string;
  name: string;
  category_id: string;
  subcategory_id: string;
  category_slug: string;
  category_name: string;
  subcategory_slug: string;
  subcategory_name: string;
  primary_color: string;
  secondary_color: string | null;
  style: string;
  pattern: string;
  occasions: string[];
  seasons: string[];
  material: string | null;
  fit: string | null;
  purchase_price?: number | null;
  status: ItemStatus;
  is_favorite: boolean;
  is_shared: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  photos: ItemPhoto[];
}

export interface WardrobeFilters {
  q: string;
  category: string; // category slug or 'all'
  subcategory: string; // subcategory slug or 'all'
  color: string; // color name or 'all'
  occasion: string; // occasion or 'all'
  season: string; // season or 'all'
  status: 'all' | ItemStatus;
  favorite: boolean;
  archived: boolean;
  sort: WardrobeSort;
}
