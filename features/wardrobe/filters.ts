import type { ItemStatus, WardrobeFilters, WardrobeItem, WardrobeSort } from './types';

export const DEFAULT_WARDROBE_FILTERS: WardrobeFilters = {
  q: '',
  category: 'all',
  subcategory: 'all',
  color: 'all',
  occasion: 'all',
  season: 'all',
  status: 'all',
  favorite: false,
  archived: false,
  sort: 'newest',
};

const VALID_STATUSES = new Set<string>(['clean', 'worn', 'laundry']);
const VALID_SORTS = new Set<string>(['newest', 'name', 'category', 'color']);

export function parseFiltersFromSearchParams(
  params: URLSearchParams | Record<string, string | string[] | undefined>,
): WardrobeFilters {
  const getParam = (key: string): string => {
    if (params instanceof URLSearchParams) {
      return params.get(key) ?? '';
    }
    const raw = params[key];
    return Array.isArray(raw) ? (raw[0] ?? '') : (raw ?? '');
  };

  const statusRaw = getParam('status');
  const sortRaw = getParam('sort');

  return {
    q: getParam('q'),
    category: getParam('category') || 'all',
    subcategory: getParam('subcategory') || 'all',
    color: getParam('color') || 'all',
    occasion: getParam('occasion') || 'all',
    season: getParam('season') || 'all',
    status: VALID_STATUSES.has(statusRaw) ? (statusRaw as ItemStatus) : 'all',
    favorite: getParam('favorite') === '1' || getParam('favorite') === 'true',
    archived: getParam('archived') === '1' || getParam('archived') === 'true',
    sort: VALID_SORTS.has(sortRaw) ? (sortRaw as WardrobeSort) : 'newest',
  };
}

export function serializeFiltersToSearchParams(filters: WardrobeFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.category !== 'all') params.set('category', filters.category);
  if (filters.subcategory !== 'all') params.set('subcategory', filters.subcategory);
  if (filters.color !== 'all') params.set('color', filters.color);
  if (filters.occasion !== 'all') params.set('occasion', filters.occasion);
  if (filters.season !== 'all') params.set('season', filters.season);
  if (filters.status !== 'all') params.set('status', filters.status);
  if (filters.favorite) params.set('favorite', '1');
  if (filters.archived) params.set('archived', '1');
  if (filters.sort !== 'newest') params.set('sort', filters.sort);
  return params;
}

export function filterAndSortWardrobeItems(
  items: WardrobeItem[],
  filters: WardrobeFilters,
): WardrobeItem[] {
  const query = filters.q.trim().toLowerCase();
  const colorFilter = filters.color.toLowerCase();
  const occasionFilter = filters.occasion.toLowerCase();
  const seasonFilter = filters.season.toLowerCase();

  const filtered = items.filter((item) => {
    const isArchived = Boolean(item.archived_at);
    if (filters.archived !== isArchived) return false;

    if (query) {
      const hay =
        `${item.name} ${item.category_name} ${item.subcategory_name} ${item.material ?? ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }

    if (filters.category !== 'all' && item.category_slug !== filters.category) {
      return false;
    }

    if (filters.subcategory !== 'all' && item.subcategory_slug !== filters.subcategory) {
      return false;
    }

    if (filters.color !== 'all') {
      const pMatch = item.primary_color.toLowerCase() === colorFilter;
      const sMatch = (item.secondary_color ?? '').toLowerCase() === colorFilter;
      if (!pMatch && !sMatch) return false;
    }

    if (filters.occasion !== 'all') {
      const hasOccasion = item.occasions.some((occ) => occ.toLowerCase() === occasionFilter);
      if (!hasOccasion) return false;
    }

    if (filters.season !== 'all') {
      const hasSeason = item.seasons.some((s) => s.toLowerCase() === seasonFilter);
      if (!hasSeason) return false;
    }

    if (filters.status !== 'all' && item.status !== filters.status) {
      return false;
    }

    if (filters.favorite && !item.is_favorite) {
      return false;
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (filters.sort) {
      case 'name':
        return a.name.localeCompare(b.name);
      case 'category':
        return (
          a.category_name.localeCompare(b.category_name) ||
          a.subcategory_name.localeCompare(b.subcategory_name) ||
          a.name.localeCompare(b.name)
        );
      case 'color':
        return a.primary_color.localeCompare(b.primary_color) || a.name.localeCompare(b.name);
      case 'newest':
      default:
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    }
  });

  return sorted;
}

export function countActiveFilterCriteria(filters: WardrobeFilters): number {
  let count = 0;
  if (filters.q.trim()) count += 1;
  if (filters.subcategory !== 'all') count += 1;
  if (filters.color !== 'all') count += 1;
  if (filters.occasion !== 'all') count += 1;
  if (filters.season !== 'all') count += 1;
  if (filters.status !== 'all') count += 1;
  if (filters.favorite) count += 1;
  return count;
}
