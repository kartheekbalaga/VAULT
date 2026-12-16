import type { CurrencyCode } from '@/features/profiles/types';
import type { OutfitHistoryRecord } from '@/features/outfits/types';
import type { WardrobeItem } from '@/features/wardrobe/types';
import type {
  AnalyticsItemStat,
  CategoryAnalyticsCount,
  CostPerWearEntry,
  DuplicateHint,
  WardrobeAnalyticsReport,
} from '@/features/intelligence/types';

function primaryPhotoUrl(item: WardrobeItem): string | null {
  const primary = item.photos.find((p) => p.is_primary) ?? item.photos[0];
  return primary?.thumbnail_url ?? primary?.signed_url ?? null;
}

export function formatCurrencyAmount(amount: number, currency: CurrencyCode): string {
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: amount >= 100 ? 0 : 2,
  }).format(amount);
}

/**
 * Pure editorial wardrobe analytics computed strictly from actual items and wear history.
 */
export function computeWardrobeAnalytics(
  items: WardrobeItem[],
  wearHistory: OutfitHistoryRecord[],
  currency: CurrencyCode = 'INR',
): WardrobeAnalyticsReport {
  const activeItems = items.filter((item) => !item.archived_at);
  const archivedCount = items.length - activeItems.length;

  const wearCountMap = new Map<string, number>();
  for (const entry of wearHistory) {
    const uniqueInEntry = new Set(entry.item_ids);
    for (const id of uniqueInEntry) {
      wearCountMap.set(id, (wearCountMap.get(id) ?? 0) + 1);
    }
  }

  let favoriteCount = 0;
  const statusCounts = { clean: 0, worn: 0, laundry: 0 };
  const categoryMap = new Map<string, { slug: string; name: string; count: number }>();
  const subColorGroups = new Map<string, { subName: string; color: string; names: string[] }>();

  const itemStats: AnalyticsItemStat[] = [];
  const costPerWear: CostPerWearEntry[] = [];

  for (const item of activeItems) {
    if (item.is_favorite) favoriteCount += 1;
    statusCounts[item.status] += 1;

    const existingCat = categoryMap.get(item.category_slug);
    if (existingCat) {
      existingCat.count += 1;
    } else {
      categoryMap.set(item.category_slug, {
        slug: item.category_slug,
        name: item.category_name,
        count: 1,
      });
    }

    const wearCount = wearCountMap.get(item.id) ?? 0;

    itemStats.push({
      itemId: item.id,
      name: item.name,
      categoryName: item.category_name,
      subcategoryName: item.subcategory_name,
      primaryColor: item.primary_color,
      wearCount,
      photoUrl: primaryPhotoUrl(item),
    });

    const dupKey = `${item.subcategory_slug}::${item.primary_color.trim().toLowerCase()}`;
    const existingGroup = subColorGroups.get(dupKey);
    if (existingGroup) {
      existingGroup.names.push(item.name);
    } else {
      subColorGroups.set(dupKey, {
        subName: item.subcategory_name,
        color: item.primary_color,
        names: [item.name],
      });
    }

    if (
      item.purchase_price !== null &&
      item.purchase_price !== undefined &&
      item.purchase_price > 0
    ) {
      costPerWear.push({
        itemId: item.id,
        name: item.name,
        categoryName: item.category_name,
        purchasePrice: item.purchase_price,
        wearCount,
        costPerWear:
          wearCount > 0 ? Number((item.purchase_price / wearCount).toFixed(2)) : null,
        currency,
      });
    }
  }

  const categoryBreakdown: CategoryAnalyticsCount[] = [...categoryMap.values()]
    .sort((a, b) => b.count - a.count)
    .map((entry) => ({
      categorySlug: entry.slug,
      categoryName: entry.name,
      count: entry.count,
      percentage:
        activeItems.length > 0 ? Math.round((entry.count / activeItems.length) * 100) : 0,
    }));

  const mostWorn = [...itemStats]
    .filter((s) => s.wearCount > 0)
    .sort((a, b) => b.wearCount - a.wearCount || a.name.localeCompare(b.name))
    .slice(0, 5);

  const leastWorn = [...itemStats]
    .sort((a, b) => a.wearCount - b.wearCount || a.name.localeCompare(b.name))
    .slice(0, 5);

  const rarelyUsed = itemStats
    .filter((s) => s.wearCount <= 1)
    .sort((a, b) => a.wearCount - b.wearCount || a.name.localeCompare(b.name));

  // Detect simple wardrobe gaps
  const gaps: string[] = [];
  if (activeItems.length === 0) {
    gaps.push('Your active vault is empty — add pieces to unlock outfit pairing and analytics.');
  } else {
    const hasTops = activeItems.some(
      (i) =>
        i.category_slug === 'clothing' &&
        !['jeans', 'trousers', 'shorts', 'skirts', 'track-pants'].includes(i.subcategory_slug),
    );
    const hasBottoms = activeItems.some((i) =>
      ['jeans', 'trousers', 'shorts', 'skirts', 'track-pants'].includes(i.subcategory_slug),
    );
    const hasFootwear = activeItems.some((i) => i.category_slug === 'footwear');
    const hasOuterwear = activeItems.some((i) =>
      ['jackets', 'hoodies', 'sweaters'].includes(i.subcategory_slug),
    );
    const hasFormal = activeItems.some(
      (i) =>
        i.style.toLowerCase() === 'formal' ||
        i.occasions.some((o) => o.toLowerCase().includes('formal') || o.toLowerCase() === 'office'),
    );
    const hasAccessories = activeItems.some(
      (i) => i.category_slug === 'accessories' || i.category_slug === 'bags',
    );

    if (!hasTops) gaps.push('Add upper-wear pieces (shirts, t-shirts, or tops) for base outfits.');
    if (!hasBottoms) gaps.push('Add lower-wear pieces (jeans, trousers, or skirts) for pairing.');
    if (!hasFootwear) gaps.push('Add footwear to complete head-to-toe outfit recommendations.');
    if (!hasOuterwear) {
      gaps.push('No jackets, hoodies, or sweaters detected for cooler or rainy weather.');
    }
    if (!hasFormal) {
      gaps.push('Consider adding at least one tailored or office/formal piece for versatility.');
    }
    if (!hasAccessories) {
      gaps.push('Add watches, belts, sunglasses, or a bag to elevate outfit remixes.');
    }
  }

  const duplicateHints: DuplicateHint[] = [...subColorGroups.entries()]
    .filter(([, g]) => g.names.length >= 2)
    .sort((a, b) => b[1].names.length - a[1].names.length)
    .slice(0, 6)
    .map(([key, g]) => ({
      key,
      subcategoryName: g.subName,
      color: g.color,
      count: g.names.length,
      itemNames: g.names,
      message: `${g.names.length} ${g.color} ${g.subName} pieces (${g.names.slice(0, 3).join(', ')}) — check for near-duplicates.`,
    }));

  costPerWear.sort((a, b) => {
    if (a.costPerWear !== null && b.costPerWear !== null) {
      return a.costPerWear - b.costPerWear;
    }
    if (a.costPerWear !== null) return -1;
    if (b.costPerWear !== null) return 1;
    return b.purchasePrice - a.purchasePrice;
  });

  return {
    totalActiveItems: activeItems.length,
    totalArchivedItems: archivedCount,
    favoriteCount,
    totalWearsRecorded: wearHistory.length,
    statusCounts,
    categoryBreakdown,
    mostWorn,
    leastWorn,
    rarelyUsed,
    gaps,
    duplicateHints,
    costPerWear,
  };
}
