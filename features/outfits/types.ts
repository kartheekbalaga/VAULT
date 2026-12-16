import type { WardrobeItem } from '@/features/wardrobe/types';

export type OutfitSlot =
  'top' | 'bottom' | 'footwear' | 'outerwear' | 'accessory' | 'bag' | 'belt' | 'other';

export const OUTFIT_SLOTS: OutfitSlot[] = [
  'top',
  'bottom',
  'footwear',
  'outerwear',
  'accessory',
  'bag',
  'belt',
  'other',
];

export const SLOT_LABELS: Record<OutfitSlot, string> = {
  top: 'Top',
  bottom: 'Bottom',
  footwear: 'Footwear',
  outerwear: 'Outerwear',
  accessory: 'Accessory',
  bag: 'Bag',
  belt: 'Belt',
  other: 'Essential',
};

export interface SavedOutfitSlotSnapshot {
  name?: string;
  primary_color?: string;
  secondary_color?: string | null;
  style?: string;
  pattern?: string;
}

export type OutfitSlotHealth = 'ok' | 'archived' | 'missing';

export interface SavedOutfitItemSlot {
  id: string;
  outfit_id: string;
  profile_id: string;
  wardrobe_item_id: string | null;
  slot: OutfitSlot;
  sort_order: number;
  is_missing: boolean;
  item_snapshot: SavedOutfitSlotSnapshot;
  health: OutfitSlotHealth;
  item: WardrobeItem | null;
}

export interface SavedOutfit {
  id: string;
  profile_id: string;
  name: string;
  occasion: string | null;
  mood: string | null;
  notes: string | null;
  is_shared: boolean;
  is_favorite?: boolean;
  parent_outfit_id?: string | null;
  parent_outfit_name?: string | null;
  collection_ids?: string[];
  created_at: string;
  updated_at: string;
  items: SavedOutfitItemSlot[];
}

export interface OutfitCollection {
  id: string;
  profile_id: string;
  name: string;
  description: string | null;
  outfit_ids: string[];
  created_at: string;
  updated_at: string;
}

export const DEFAULT_COLLECTION_SUGGESTIONS = [
  'College Looks',
  'Office Looks',
  'Party Outfits',
  'Weekend Styles',
  'Travel Looks',
  'Traditional Wear',
  'Special Occasions',
] as const;

export interface OutfitHistoryRecord {
  id: string;
  profile_id: string;
  outfit_id: string | null;
  outfit_name: string;
  item_ids: string[];
  worn_date: string;
  created_at: string;
}

export type MoodOption = 'Minimal' | 'Classy' | 'Bold' | 'Sporty' | 'Elegant' | 'Streetwear';

export type FormalityOption = 'casual' | 'smart-casual' | 'formal' | 'traditional';
export type PriorityOption = 'comfort' | 'balanced' | 'appearance';

export const MOOD_OPTIONS: MoodOption[] = [
  'Minimal',
  'Classy',
  'Bold',
  'Sporty',
  'Elegant',
  'Streetwear',
];

export const FORMALITY_OPTIONS: { value: FormalityOption; label: string }[] = [
  { value: 'casual', label: 'Casual' },
  { value: 'smart-casual', label: 'Smart-Casual' },
  { value: 'formal', label: 'Formal' },
  { value: 'traditional', label: 'Traditional' },
];
