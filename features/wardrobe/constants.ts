export interface TaxonomyEntry {
  slug: string;
  name: string;
  subcategories: { slug: string; name: string }[];
}

export const WARDROBE_TAXONOMY: TaxonomyEntry[] = [
  {
    slug: 'clothing',
    name: 'Clothing',
    subcategories: [
      { slug: 't-shirts', name: 'T-shirts' },
      { slug: 'shirts', name: 'Shirts' },
      { slug: 'jeans', name: 'Jeans' },
      { slug: 'trousers', name: 'Trousers' },
      { slug: 'shorts', name: 'Shorts' },
      { slug: 'dresses', name: 'Dresses' },
      { slug: 'jackets', name: 'Jackets' },
      { slug: 'hoodies', name: 'Hoodies' },
      { slug: 'traditional-clothing', name: 'Traditional clothing' },
      { slug: 'formal-wear', name: 'Formal wear' },
    ],
  },
  {
    slug: 'footwear',
    name: 'Footwear',
    subcategories: [
      { slug: 'sneakers', name: 'Sneakers' },
      { slug: 'formal-shoes', name: 'Formal shoes' },
      { slug: 'sandals', name: 'Sandals' },
      { slug: 'boots', name: 'Boots' },
      { slug: 'slippers', name: 'Slippers' },
    ],
  },
  {
    slug: 'accessories',
    name: 'Accessories',
    subcategories: [
      { slug: 'watches', name: 'Watches' },
      { slug: 'sunglasses', name: 'Sunglasses' },
      { slug: 'bracelets', name: 'Bracelets' },
      { slug: 'rings', name: 'Rings' },
      { slug: 'necklaces', name: 'Necklaces' },
      { slug: 'earrings', name: 'Earrings' },
      { slug: 'caps', name: 'Caps' },
      { slug: 'hats', name: 'Hats' },
    ],
  },
  {
    slug: 'bags',
    name: 'Bags',
    subcategories: [
      { slug: 'backpacks', name: 'Backpacks' },
      { slug: 'handbags', name: 'Handbags' },
      { slug: 'sling-bags', name: 'Sling bags' },
      { slug: 'travel-bags', name: 'Travel bags' },
    ],
  },
  {
    slug: 'other-essentials',
    name: 'Other fashion essentials',
    subcategories: [
      { slug: 'belts', name: 'Belts' },
      { slug: 'wallets', name: 'Wallets' },
      {
        slug: 'perfumes-and-personal-accessories',
        name: 'Perfumes and similar personal accessories',
      },
    ],
  },
];

export interface FashionColorOption {
  name: string;
  hex: string;
  rgb: [number, number, number];
}

export const FASHION_COLORS: FashionColorOption[] = [
  { name: 'Obsidian Black', hex: '#141416', rgb: [20, 20, 22] },
  { name: 'Charcoal', hex: '#37383E', rgb: [55, 56, 62] },
  { name: 'Silver Grey', hex: '#A7ACB5', rgb: [167, 172, 181] },
  { name: 'Warm Cream', hex: '#EFE8DA', rgb: [239, 232, 218] },
  { name: 'Ivory', hex: '#FBF8F1', rgb: [251, 248, 241] },
  { name: 'Champagne', hex: '#D4B88C', rgb: [212, 184, 140] },
  { name: 'Camel', hex: '#B98D5A', rgb: [185, 141, 90] },
  { name: 'Chocolate', hex: '#583B2B', rgb: [88, 59, 43] },
  { name: 'Navy', hex: '#1F2A44', rgb: [31, 42, 68] },
  { name: 'Denim Indigo', hex: '#3B5478', rgb: [59, 84, 120] },
  { name: 'Slate Blue', hex: '#6B829E', rgb: [107, 130, 158] },
  { name: 'Burgundy', hex: '#6D2432', rgb: [109, 36, 50] },
  { name: 'Crimson', hex: '#A62B35', rgb: [166, 43, 53] },
  { name: 'Blush Rose', hex: '#D6A8A1', rgb: [214, 168, 161] },
  { name: 'Olive', hex: '#5D6644', rgb: [93, 102, 68] },
  { name: 'Sage', hex: '#8FA191', rgb: [143, 161, 145] },
  { name: 'Emerald', hex: '#235E49', rgb: [35, 94, 73] },
  { name: 'Mustard', hex: '#C69737', rgb: [198, 151, 55] },
];

export const STYLE_OPTIONS = [
  'Minimal',
  'Classic',
  'Casual',
  'Smart-Casual',
  'Formal',
  'Streetwear',
  'Traditional',
  'Sporty',
  'Evening',
  'Bohemian',
] as const;

export const PATTERN_OPTIONS = [
  'Solid',
  'Striped',
  'Checked',
  'Textured',
  'Floral',
  'Graphic',
  'Embroidered',
  'Geometric',
  'Polka Dot',
] as const;

export const OCCASION_OPTIONS = [
  'College',
  'Office',
  'Party',
  'Wedding',
  'Date',
  'Travel',
  'Gym',
  'Casual outing',
  'Family function',
] as const;

export const SEASON_OPTIONS = [
  'Spring',
  'Summer',
  'Autumn',
  'Winter',
  'Monsoon',
  'All-season',
] as const;

export const FIT_OPTIONS = [
  'Tailored',
  'Slim',
  'Regular',
  'Relaxed',
  'Oversized',
  'Standard',
] as const;

export const STATUS_LABELS = {
  clean: 'Clean',
  worn: 'Worn',
  laundry: 'Laundry',
} as const;
