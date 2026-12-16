'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { motion } from 'motion/react';
import { Archive, Heart, Plus, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { Button, Modal, useToast } from '@/components/ui';
import { FASHION_COLORS, OCCASION_OPTIONS, SEASON_OPTIONS } from '@/features/wardrobe/constants';
import {
  countActiveFilterCriteria,
  DEFAULT_WARDROBE_FILTERS,
  filterAndSortWardrobeItems,
  parseFiltersFromSearchParams,
  serializeFiltersToSearchParams,
} from '@/features/wardrobe/filters';
import type {
  ItemStatus,
  WardrobeCategory,
  WardrobeFilters,
  WardrobeItem,
  WardrobeSort,
  WardrobeSubcategory,
} from '@/features/wardrobe/types';
import { cn } from '@/lib/utils';
import { WardrobeCard } from './wardrobe-card';
import { ItemDetailModal } from './item-detail-modal';
import { ItemEditorModal } from './item-editor-modal';

interface MyVaultWorkspaceProps {
  profileName: string;
  initialItems: WardrobeItem[];
  categories: WardrobeCategory[];
  subcategories: WardrobeSubcategory[];
  aiEnabled: boolean;
}

const NEXT_STATUS: Record<ItemStatus, ItemStatus> = {
  clean: 'worn',
  worn: 'laundry',
  laundry: 'clean',
};

export function MyVaultWorkspace({
  profileName,
  initialItems,
  categories,
  subcategories,
  aiEnabled,
}: MyVaultWorkspaceProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { pushToast } = useToast();

  const [items, setItems] = useState<WardrobeItem[]>(initialItems);
  const [filters, setFilters] = useState<WardrobeFilters>(() =>
    parseFiltersFromSearchParams(searchParams),
  );
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<WardrobeItem | null>(null);
  const [detailItemId, setDetailItemId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WardrobeItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [patchingIds, setPatchingIds] = useState<Set<string>>(new Set());
  const urlSyncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  useEffect(() => {
    return () => {
      if (urlSyncTimerRef.current !== null) {
        window.clearTimeout(urlSyncTimerRef.current);
      }
    };
  }, []);

  const syncUrlParams = useCallback(
    (next: WardrobeFilters, immediate = false) => {
      if (typeof window === 'undefined') return;
      const writeUrl = () => {
        const qs = serializeFiltersToSearchParams(next).toString();
        const nextUrl = qs ? `${pathname}?${qs}` : pathname;
        window.history.replaceState(window.history.state, '', nextUrl);
      };
      if (urlSyncTimerRef.current !== null) {
        window.clearTimeout(urlSyncTimerRef.current);
        urlSyncTimerRef.current = null;
      }
      if (immediate) {
        writeUrl();
      } else {
        urlSyncTimerRef.current = window.setTimeout(writeUrl, 220);
      }
    },
    [pathname],
  );

  const updateFilters = useCallback(
    (patch: Partial<WardrobeFilters>) => {
      setFilters((prev) => {
        const next: WardrobeFilters = { ...prev, ...patch };
        if (patch.category !== undefined && patch.category !== prev.category) {
          next.subcategory = 'all';
        }
        syncUrlParams(next, patch.q === undefined);
        return next;
      });
    },
    [syncUrlParams],
  );

  const resetAllFilters = useCallback(() => {
    setFilters(DEFAULT_WARDROBE_FILTERS);
    syncUrlParams(DEFAULT_WARDROBE_FILTERS, true);
  }, [syncUrlParams]);

  const filteredItems = useMemo(() => filterAndSortWardrobeItems(items, filters), [items, filters]);

  const subcategoryOptions = useMemo(() => {
    if (filters.category === 'all') return subcategories;
    const cat = categories.find((c) => c.slug === filters.category);
    if (!cat) return subcategories;
    return subcategories.filter((s) => s.category_id === cat.id);
  }, [categories, subcategories, filters.category]);

  const activeCount = useMemo(() => items.filter((item) => !item.archived_at).length, [items]);
  const archivedCount = useMemo(
    () => items.filter((item) => Boolean(item.archived_at)).length,
    [items],
  );
  const detailItem = useMemo(
    () => items.find((item) => item.id === detailItemId) ?? null,
    [items, detailItemId],
  );

  const activeCriteriaCount = countActiveFilterCriteria(filters);

  async function patchItem(
    item: WardrobeItem,
    patch: Record<string, unknown>,
    toastTitle?: string,
  ) {
    if (patchingIds.has(item.id)) return;
    setPatchingIds((prev) => new Set(prev).add(item.id));
    try {
      const res = await fetch(`/api/wardrobe/items/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const json = (await res.json()) as { item?: WardrobeItem; error?: string };
      if (!res.ok || !json.item) {
        pushToast({ tone: 'error', title: json.error ?? 'Update failed' });
        return;
      }
      setItems((prev) => prev.map((row) => (row.id === json.item!.id ? json.item! : row)));
      if (toastTitle) {
        pushToast({ tone: 'success', title: toastTitle });
      }
    } catch {
      pushToast({ tone: 'error', title: 'Network error while updating piece' });
    } finally {
      setPatchingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/wardrobe/items/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const json = (await res.json()) as { deletedId?: string; error?: string };
      if (!res.ok) {
        pushToast({ tone: 'error', title: json.error ?? 'Delete failed' });
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      if (detailItemId === deleteTarget.id) {
        setDetailItemId(null);
      }
      pushToast({
        tone: 'info',
        title: `${deleteTarget.name} permanently deleted`,
        description: 'Database record and stored photographs removed.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Editorial Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-[var(--border-subtle)] pb-8 md:flex-row md:items-end">
        <div>
          <p className="text-xs tracking-[0.24em] text-[var(--accent-champagne)] uppercase">
            {profileName}&rsquo;s Digital Wardrobe
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-medium tracking-tight text-[var(--text-primary)] sm:text-6xl">
            My Vault
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            {activeCount} {activeCount === 1 ? 'piece' : 'pieces'} curated · {archivedCount}{' '}
            archived
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Active / Archived View Switch */}
          <div className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
            <button
              type="button"
              onClick={() => updateFilters({ archived: false })}
              className={cn(
                'cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium tracking-wider uppercase transition-colors',
                !filters.archived
                  ? 'bg-[var(--accent-champagne)] text-[var(--text-on-accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              Active ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => updateFilters({ archived: true })}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium tracking-wider uppercase transition-colors',
                filters.archived
                  ? 'bg-[var(--accent-champagne)] text-[var(--text-on-accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <Archive className="h-3 w-3" />
              Archived ({archivedCount})
            </button>
          </div>

          <Button
            onClick={() => {
              setEditingItem(null);
              setEditorOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Piece
          </Button>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[{ slug: 'all', name: 'All Pieces' }, ...categories].map((tab) => {
          const active = filters.category === tab.slug;
          return (
            <button
              key={tab.slug}
              type="button"
              onClick={() => updateFilters({ category: tab.slug })}
              className={cn(
                'relative shrink-0 cursor-pointer rounded-full border px-4 py-2 text-xs font-medium tracking-[0.14em] uppercase transition-colors',
                active
                  ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
              )}
            >
              {tab.name}
            </button>
          );
        })}
      </div>

      {/* Search, Filter & Sort Controls */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              aria-label="Search wardrobe pieces"
              placeholder="Search by piece name, fabric, or category…"
              value={filters.q}
              onChange={(e) => updateFilters({ q: e.target.value })}
              className="h-11 w-full rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] pr-4 pl-11 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-champagne)] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => updateFilters({ favorite: !filters.favorite })}
              className={cn(
                'inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-xs font-medium tracking-wider uppercase transition-colors',
                filters.favorite
                  ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
              )}
            >
              <Heart className={cn('h-3.5 w-3.5', filters.favorite && 'fill-current')} />
              Favorites
            </button>

            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              className={cn(
                'inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-xs font-medium tracking-wider uppercase transition-colors',
                filtersOpen || activeCriteriaCount > 0
                  ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters{activeCriteriaCount > 0 ? ` (${activeCriteriaCount})` : ''}
            </button>

            <select
              aria-label="Sort wardrobe items"
              value={filters.sort}
              onChange={(e) => updateFilters({ sort: e.target.value as WardrobeSort })}
              className="h-11 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-xs font-medium tracking-wider text-[var(--text-primary)] uppercase"
            >
              <option value="newest">Sort: Newest</option>
              <option value="name">Sort: Name</option>
              <option value="category">Sort: Category</option>
              <option value="color">Sort: Color</option>
            </select>
          </div>
        </div>

        {/* Expanded Filter Bar */}
        {filtersOpen ? (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div>
              <label className="mb-1 block text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                Subcategory
              </label>
              <select
                aria-label="Filter by subcategory"
                value={filters.subcategory}
                onChange={(e) => updateFilters({ subcategory: e.target.value })}
                className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)]"
              >
                <option value="all">All Subcategories</option>
                {subcategoryOptions.map((sub) => (
                  <option key={sub.id} value={sub.slug}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                Color
              </label>
              <select
                aria-label="Filter by color"
                value={filters.color}
                onChange={(e) => updateFilters({ color: e.target.value })}
                className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)]"
              >
                <option value="all">All Colors</option>
                {FASHION_COLORS.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                Occasion
              </label>
              <select
                aria-label="Filter by occasion"
                value={filters.occasion}
                onChange={(e) => updateFilters({ occasion: e.target.value })}
                className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)]"
              >
                <option value="all">All Occasions</option>
                {OCCASION_OPTIONS.map((occ) => (
                  <option key={occ} value={occ}>
                    {occ}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                Season
              </label>
              <select
                aria-label="Filter by season"
                value={filters.season}
                onChange={(e) => updateFilters({ season: e.target.value })}
                className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)]"
              >
                <option value="all">All Seasons</option>
                {SEASON_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                Status
              </label>
              <div className="flex gap-2">
                <select
                  aria-label="Filter by availability status"
                  value={filters.status}
                  onChange={(e) => updateFilters({ status: e.target.value as 'all' | ItemStatus })}
                  className="h-10 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)]"
                >
                  <option value="all">All Statuses</option>
                  <option value="clean">Clean</option>
                  <option value="worn">Worn</option>
                  <option value="laundry">Laundry</option>
                </select>
                {activeCriteriaCount > 0 ? (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    aria-label="Clear filters"
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            </div>
          </motion.div>
        ) : null}
      </div>

      {/* Editorial Grid or Guiding Empty State */}
      {filteredItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--border-strong)]/50 bg-[var(--bg-surface)] px-6 py-20 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--border-strong)] text-[var(--accent-champagne)]">
            <Sparkles className="h-6 w-6" />
          </span>
          <h2 className="font-editorial mt-5 text-3xl font-medium text-[var(--text-primary)]">
            {filters.archived
              ? 'No archived pieces'
              : items.length === 0
                ? 'Begin curating your Vault'
                : 'No pieces match your current filters'}
          </h2>
          <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
            {filters.archived
              ? 'Items you archive from your active wardrobe will appear here safely and can be restored anytime.'
              : items.length === 0
                ? `Add your clothing, footwear, watches, bags, and accessories to build ${profileName}'s private digital wardrobe.`
                : 'Try adjusting your search, category, color, or occasion filters to see more pieces.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {items.length > 0 && (activeCriteriaCount > 0 || filters.category !== 'all') ? (
              <Button variant="secondary" onClick={resetAllFilters}>
                Clear All Filters
              </Button>
            ) : null}
            {!filters.archived ? (
              <Button
                onClick={() => {
                  setEditingItem(null);
                  setEditorOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Add First Piece
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredItems.map((item, idx) => (
            <WardrobeCard
              key={item.id}
              item={item}
              index={idx}
              onOpenDetail={(selected) => setDetailItemId(selected.id)}
              onToggleFavorite={(selected) =>
                void patchItem(selected, { is_favorite: !selected.is_favorite })
              }
              onCycleStatus={(selected) =>
                void patchItem(
                  selected,
                  { status: NEXT_STATUS[selected.status] },
                  `${selected.name} marked ${NEXT_STATUS[selected.status]}`,
                )
              }
            />
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      <ItemEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        categories={categories}
        subcategories={subcategories}
        editingItem={editingItem}
        aiEnabled={aiEnabled}
        onSaved={(saved, mode) => {
          setItems((prev) =>
            mode === 'create'
              ? [saved, ...prev]
              : prev.map((row) => (row.id === saved.id ? saved : row)),
          );
        }}
      />

      {/* Detail / Gallery Modal */}
      <ItemDetailModal
        item={detailItem}
        onClose={() => setDetailItemId(null)}
        onEdit={(selected) => {
          setDetailItemId(null);
          setEditingItem(selected);
          setEditorOpen(true);
        }}
        onToggleFavorite={(selected) =>
          void patchItem(selected, { is_favorite: !selected.is_favorite })
        }
        onChangeStatus={(selected, nextStatus) =>
          void patchItem(selected, { status: nextStatus }, `${selected.name} marked ${nextStatus}`)
        }
        onToggleArchive={(selected) => {
          const archiving = !selected.archived_at;
          void patchItem(
            selected,
            { archived: archiving },
            archiving ? `${selected.name} archived` : `${selected.name} restored to active vault`,
          );
          setDetailItemId(null);
        }}
        onRequestDelete={(selected) => setDeleteTarget(selected)}
      />

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Wardrobe Piece?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.name}" and all stored photographs from private storage? This cannot be undone.`
            : ''
        }
      >
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button type="button" variant="danger" isLoading={deleting} onClick={handleConfirmDelete}>
            Delete Permanently
          </Button>
        </div>
      </Modal>
    </div>
  );
}
