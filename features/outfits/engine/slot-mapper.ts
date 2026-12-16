import type { WardrobeItem } from '@/features/wardrobe/types';
import type { OutfitSlot } from '@/features/outfits/types';

const SUBCATEGORY_TO_SLOT: Record<string, OutfitSlot> = {
  // Clothing
  't-shirts': 'top',
  shirts: 'top',
  hoodies: 'top',
  'traditional-clothing': 'top',
  'formal-wear': 'top',
  dresses: 'top',
  jackets: 'outerwear',
  jeans: 'bottom',
  trousers: 'bottom',
  shorts: 'bottom',
  // Footwear
  sneakers: 'footwear',
  'formal-shoes': 'footwear',
  sandals: 'footwear',
  boots: 'footwear',
  slippers: 'footwear',
  // Accessories
  watches: 'accessory',
  sunglasses: 'accessory',
  bracelets: 'accessory',
  rings: 'accessory',
  necklaces: 'accessory',
  earrings: 'accessory',
  caps: 'accessory',
  hats: 'accessory',
  // Bags
  backpacks: 'bag',
  handbags: 'bag',
  'sling-bags': 'bag',
  'travel-bags': 'bag',
  // Other essentials
  belts: 'belt',
  wallets: 'other',
  'perfumes-and-personal-accessories': 'other',
};

export function mapWardrobeItemToSlot(
  item: Pick<WardrobeItem, 'subcategory_slug' | 'category_slug'>,
): OutfitSlot {
  const mapped = SUBCATEGORY_TO_SLOT[item.subcategory_slug];
  if (mapped) return mapped;

  switch (item.category_slug) {
    case 'footwear':
      return 'footwear';
    case 'accessories':
      return 'accessory';
    case 'bags':
      return 'bag';
    case 'clothing':
      return 'top';
    default:
      return 'other';
  }
}

export function isFullLengthGarment(item: Pick<WardrobeItem, 'subcategory_slug'>): boolean {
  return item.subcategory_slug === 'dresses';
}
