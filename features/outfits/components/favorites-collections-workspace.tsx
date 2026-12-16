'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Archive,
  Columns2,
  FolderPlus,
  Heart,
  Pencil,
  Plus,
  Search,
  Shirt,
  Sparkles,
  Trash2,
  User,
  Wand2,
} from 'lucide-react';
import { Avatar2DRig } from '@/features/avatar/components/avatar-2d-rig';
import { createDefaultAvatarConfig } from '@/features/avatar/constants';
import type { AvatarConfig, TryOnSelection } from '@/features/avatar/types';
import { Button, Card, CardContent, Input, Modal, useToast } from '@/components/ui';
import type { WardrobeItem } from '@/features/wardrobe/types';
import {
  DEFAULT_COLLECTION_SUGGESTIONS,
  SLOT_LABELS,
  type OutfitCollection,
  type SavedOutfit,
} from '@/features/outfits/types';
import { cn } from '@/lib/utils';
import { OutfitCompareModal } from './outfit-compare-modal';
import { OutfitRemixModal } from './outfit-remix-modal';

interface FavoritesCollectionsWorkspaceProps {
  profileName: string;
  initialOutfits: SavedOutfit[];
  initialCollections: OutfitCollection[];
  wardrobeItems: WardrobeItem[];
  avatarConfig?: AvatarConfig;
}

function getSlotThumb(slot: SavedOutfit['items'][number]): string | null {
  const photos = slot.item?.photos ?? [];
  if (photos.length === 0) return null;
  const p = photos.find((ph) => ph.is_primary) ?? photos[0];
  return p?.thumbnail_url ?? p?.signed_url ?? null;
}

export function FavoritesCollectionsWorkspace({
  profileName,
  initialOutfits,
  initialCollections,
  wardrobeItems,
  avatarConfig,
}: FavoritesCollectionsWorkspaceProps) {
  const { pushToast } = useToast();
  const [avatarPreviewOutfit, setAvatarPreviewOutfit] = useState<SavedOutfit | null>(null);

  const [outfits, setOutfits] = useState<SavedOutfit[]>(initialOutfits);
  const [collections, setCollections] = useState<OutfitCollection[]>(initialCollections);

  const [activeFilter, setActiveFilter] = useState<string>('all'); // 'all' | 'favorites' | collectionId
  const [searchQuery, setSearchQuery] = useState('');

  // Remix & Compare
  const [remixTarget, setRemixTarget] = useState<SavedOutfit | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareLeftId, setCompareLeftId] = useState<string | null>(null);

  // Edit / Rename Outfit Modal
  const [editingOutfit, setEditingOutfit] = useState<SavedOutfit | null>(null);
  const [editName, setEditName] = useState('');
  const [editOccasion, setEditOccasion] = useState('');
  const [editMood, setEditMood] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete Outfit Modal
  const [deleteOutfitTarget, setDeleteOutfitTarget] = useState<SavedOutfit | null>(null);
  const [deletingOutfit, setDeletingOutfit] = useState(false);

  // Create / Rename Collection Modal
  const [collectionModalOpen, setCollectionModalOpen] = useState(false);
  const [editingCollection, setEditingCollection] = useState<OutfitCollection | null>(null);
  const [colName, setColName] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [savingCollection, setSavingCollection] = useState(false);

  // Delete Collection Modal
  const [deleteCollectionTarget, setDeleteCollectionTarget] = useState<OutfitCollection | null>(
    null,
  );
  const [deletingCollection, setDeletingCollection] = useState(false);

  const favoritesCount = useMemo(() => outfits.filter((o) => o.is_favorite).length, [outfits]);

  const visibleOutfits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return outfits.filter((outfit) => {
      if (activeFilter === 'favorites' && !outfit.is_favorite) return false;
      if (activeFilter !== 'all' && activeFilter !== 'favorites') {
        if (!(outfit.collection_ids ?? []).includes(activeFilter)) return false;
      }
      if (q) {
        const hay = `${outfit.name} ${outfit.occasion ?? ''} ${outfit.mood ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [outfits, activeFilter, searchQuery]);

  async function toggleFavorite(outfit: SavedOutfit) {
    const nextFav = !outfit.is_favorite;
    setOutfits((prev) =>
      prev.map((o) => (o.id === outfit.id ? { ...o, is_favorite: nextFav } : o)),
    );

    const res = await fetch(`/api/outfits/${outfit.id}/favorite`, {
      method: nextFav ? 'POST' : 'DELETE',
    });

    if (!res.ok) {
      setOutfits((prev) =>
        prev.map((o) => (o.id === outfit.id ? { ...o, is_favorite: !nextFav } : o)),
      );
      pushToast({ tone: 'error', title: 'Could not update favorite status' });
    }
  }

  async function toggleCollectionMembership(outfit: SavedOutfit, collection: OutfitCollection) {
    const isMember = (outfit.collection_ids ?? []).includes(collection.id);

    const res = await fetch(`/api/collections/${collection.id}/outfits`, {
      method: isMember ? 'DELETE' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ outfit_id: outfit.id }),
    });

    if (!res.ok) {
      pushToast({ tone: 'error', title: 'Could not update collection membership' });
      return;
    }

    setOutfits((prev) =>
      prev.map((o) => {
        if (o.id !== outfit.id) return o;
        const current = o.collection_ids ?? [];
        const nextIds = isMember
          ? current.filter((id) => id !== collection.id)
          : [...current, collection.id];
        return { ...o, collection_ids: nextIds };
      }),
    );

    setCollections((prev) =>
      prev.map((c) => {
        if (c.id !== collection.id) return c;
        const nextOutfitIds = isMember
          ? c.outfit_ids.filter((id) => id !== outfit.id)
          : [...c.outfit_ids, outfit.id];
        return { ...c, outfit_ids: nextOutfitIds };
      }),
    );
  }

  async function handleSaveOutfitEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingOutfit || !editName.trim()) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/outfits/${editingOutfit.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          occasion: editOccasion.trim() || null,
          mood: editMood.trim() || null,
          notes: editNotes.trim() || null,
        }),
      });
      const json = (await res.json()) as { outfit?: SavedOutfit; error?: string };
      if (!res.ok || !json.outfit) {
        pushToast({ tone: 'error', title: json.error ?? 'Could not update outfit' });
        return;
      }
      setOutfits((prev) => prev.map((o) => (o.id === json.outfit!.id ? json.outfit! : o)));
      setEditingOutfit(null);
      pushToast({ tone: 'success', title: `Updated "${json.outfit.name}"` });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDeleteOutfit() {
    if (!deleteOutfitTarget) return;
    setDeletingOutfit(true);
    try {
      const res = await fetch(`/api/outfits/${deleteOutfitTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        pushToast({ tone: 'error', title: 'Could not delete outfit' });
        return;
      }
      const deletedId = deleteOutfitTarget.id;
      setOutfits((prev) => prev.filter((o) => o.id !== deletedId));
      setCollections((prev) =>
        prev.map((c) => ({
          ...c,
          outfit_ids: c.outfit_ids.filter((id) => id !== deletedId),
        })),
      );
      setDeleteOutfitTarget(null);
      pushToast({ tone: 'info', title: `${deleteOutfitTarget.name} deleted` });
    } finally {
      setDeletingOutfit(false);
    }
  }

  async function handleSaveCollection(e: FormEvent) {
    e.preventDefault();
    if (!colName.trim()) return;
    setSavingCollection(true);
    try {
      const res = await fetch(
        editingCollection ? `/api/collections/${editingCollection.id}` : '/api/collections',
        {
          method: editingCollection ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: colName.trim(),
            description: colDesc.trim() || null,
          }),
        },
      );
      const json = (await res.json()) as { collection?: OutfitCollection; error?: string };
      if (!res.ok || !json.collection) {
        pushToast({ tone: 'error', title: json.error ?? 'Could not save collection' });
        return;
      }

      const saved = json.collection;
      if (editingCollection) {
        setCollections((prev) => prev.map((c) => (c.id === saved.id ? saved : c)));
        pushToast({ tone: 'success', title: `Renamed collection to "${saved.name}"` });
      } else {
        setCollections((prev) => [saved, ...prev]);
        setActiveFilter(saved.id);
        pushToast({ tone: 'success', title: `Created "${saved.name}" collection` });
      }
      setCollectionModalOpen(false);
    } finally {
      setSavingCollection(false);
    }
  }

  async function handleConfirmDeleteCollection() {
    if (!deleteCollectionTarget) return;
    setDeletingCollection(true);
    try {
      const res = await fetch(`/api/collections/${deleteCollectionTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        pushToast({ tone: 'error', title: 'Could not delete collection' });
        return;
      }
      const deletedId = deleteCollectionTarget.id;
      setCollections((prev) => prev.filter((c) => c.id !== deletedId));
      setOutfits((prev) =>
        prev.map((o) => ({
          ...o,
          collection_ids: (o.collection_ids ?? []).filter((id) => id !== deletedId),
        })),
      );
      if (activeFilter === deletedId) {
        setActiveFilter('all');
      }
      setDeleteCollectionTarget(null);
      pushToast({
        tone: 'info',
        title: `Collection "${deleteCollectionTarget.name}" removed`,
        description: 'All outfits inside it were kept safely.',
      });
    } finally {
      setDeletingCollection(false);
    }
  }

  const activeCollection = collections.find((c) => c.id === activeFilter) ?? null;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-[var(--border-subtle)] pb-8 md:flex-row md:items-end">
        <div>
          <p className="text-xs tracking-[0.24em] text-[var(--accent-champagne)] uppercase">
            {profileName}&rsquo;s Saved Wardrobe Looks
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-medium tracking-tight text-[var(--text-primary)] sm:text-6xl">
            Favorites &amp; Collections
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            {outfits.length} saved {outfits.length === 1 ? 'outfit' : 'outfits'} · {favoritesCount}{' '}
            favorited · {collections.length} collections
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {outfits.length >= 2 ? (
            <Button
              variant="secondary"
              onClick={() => {
                setCompareLeftId(outfits[0]?.id ?? null);
                setCompareOpen(true);
              }}
            >
              <Columns2 className="h-4 w-4" />
              Compare Outfits
            </Button>
          ) : null}

          <Button
            onClick={() => {
              setEditingCollection(null);
              setColName('');
              setColDesc('');
              setCollectionModalOpen(true);
            }}
          >
            <FolderPlus className="h-4 w-4" />
            New Collection
          </Button>
        </div>
      </div>

      {/* Filter Tabs + Search */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className={cn(
              'cursor-pointer rounded-full border px-4 py-2 text-xs font-medium tracking-wider uppercase transition-colors',
              activeFilter === 'all'
                ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne)] text-[var(--text-on-accent)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
            )}
          >
            All Saved ({outfits.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveFilter('favorites')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium tracking-wider uppercase transition-colors',
              activeFilter === 'favorites'
                ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne)] text-[var(--text-on-accent)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
            )}
          >
            <Heart className={cn('h-3.5 w-3.5', activeFilter === 'favorites' && 'fill-current')} />
            Favorites ({favoritesCount})
          </button>

          {collections.map((col) => {
            const active = activeFilter === col.id;
            return (
              <div key={col.id} className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveFilter(col.id)}
                  className={cn(
                    'cursor-pointer rounded-full border px-4 py-2 text-xs font-medium tracking-wider uppercase transition-colors',
                    active
                      ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                  )}
                >
                  {col.name} ({col.outfit_ids.length})
                </button>
              </div>
            );
          })}
        </div>

        {/* Active collection actions + search */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-md flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              aria-label="Search saved outfits"
              placeholder="Search saved outfits by name, occasion, or mood…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-11 w-full rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] pr-4 pl-11 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-champagne)] focus:outline-none"
            />
          </div>

          {activeCollection ? (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setEditingCollection(activeCollection);
                  setColName(activeCollection.name);
                  setColDesc(activeCollection.description ?? '');
                  setCollectionModalOpen(true);
                }}
              >
                <Pencil className="h-3.5 w-3.5" />
                Rename Collection
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => setDeleteCollectionTarget(activeCollection)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Collection
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Outfits Grid or Empty State */}
      {visibleOutfits.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-[var(--accent-champagne)]" />
            <h2 className="font-editorial mt-4 text-3xl font-medium">
              {outfits.length === 0
                ? 'No saved outfits yet'
                : activeFilter === 'favorites'
                  ? 'No favorited outfits yet'
                  : 'No outfits match this view'}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-secondary)]">
              {outfits.length === 0
                ? 'Generate and save outfits in Outfit Studio, then favorite and organize them into collections here.'
                : 'Mark outfits with the heart icon or assign them to this collection.'}
            </p>
            <Link href="/studio" className="mt-6 inline-block">
              <Button>Open Outfit Studio</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {visibleOutfits.map((outfit) => (
            <Card key={outfit.id} className="flex flex-col justify-between p-6">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] tracking-[0.2em] text-[var(--accent-champagne)] uppercase">
                        {[outfit.occasion, outfit.mood].filter(Boolean).join(' · ') || 'Saved Look'}
                      </span>
                      {outfit.parent_outfit_name ? (
                        <span className="rounded-full border border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] px-2 py-0.5 text-[10px] text-[var(--accent-champagne)]">
                          Variation of {outfit.parent_outfit_name}
                        </span>
                      ) : null}
                    </div>
                    <h3 className="font-editorial mt-1 text-2xl font-medium text-[var(--text-primary)]">
                      {outfit.name}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => void toggleFavorite(outfit)}
                    aria-label={
                      outfit.is_favorite ? `Unfavorite ${outfit.name}` : `Favorite ${outfit.name}`
                    }
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] transition-colors hover:border-[var(--border-strong)]"
                  >
                    <Heart
                      className={cn(
                        'h-4 w-4 transition-colors',
                        outfit.is_favorite
                          ? 'fill-[var(--accent-champagne)] text-[var(--accent-champagne)]'
                          : 'text-[var(--text-secondary)]',
                      )}
                    />
                  </button>
                </div>

                {outfit.notes ? (
                  <p className="mt-2 text-xs text-[var(--text-secondary)]">{outfit.notes}</p>
                ) : null}

                {/* Slot Gallery */}
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {outfit.items.map((slotRow) => {
                    const thumb = getSlotThumb(slotRow);
                    const label =
                      slotRow.item?.name ?? slotRow.item_snapshot.name ?? 'Missing piece';
                    const isArchived = slotRow.health === 'archived';
                    const isMissing = slotRow.health === 'missing';

                    return (
                      <div
                        key={slotRow.id}
                        className={cn(
                          'flex flex-col overflow-hidden rounded-2xl border bg-[var(--bg-elevated)]',
                          isMissing
                            ? 'border-[var(--status-danger)]/50'
                            : isArchived
                              ? 'border-[var(--accent-champagne)]/60'
                              : 'border-[var(--border-subtle)]',
                        )}
                      >
                        <div className="relative aspect-[3/4] w-full bg-[var(--bg-subtle)]">
                          {thumb ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={thumb}
                              alt={label}
                              loading="lazy"
                              className={cn(
                                'h-full w-full object-cover',
                                (isArchived || isMissing) && 'opacity-50',
                              )}
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[var(--accent-champagne)]">
                              {isMissing ? (
                                <AlertTriangle className="h-5 w-5 text-[var(--status-danger)]" />
                              ) : isArchived ? (
                                <Archive className="h-5 w-5" />
                              ) : (
                                <Shirt className="h-5 w-5" />
                              )}
                            </div>
                          )}
                          <span className="absolute top-2 left-2 rounded-full bg-black/75 px-2 py-0.5 text-[9px] tracking-wider text-[#f5f0e8] uppercase">
                            {SLOT_LABELS[slotRow.slot]}
                          </span>
                          {isArchived || isMissing ? (
                            <span
                              className={cn(
                                'absolute top-2 right-2 rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase',
                                isMissing
                                  ? 'bg-[var(--status-danger)] text-white'
                                  : 'bg-[var(--accent-champagne)] text-[#0c0c0e]',
                              )}
                            >
                              {isMissing ? 'Missing' : 'Archived'}
                            </span>
                          ) : null}
                        </div>
                        <div className="p-2">
                          <p className="line-clamp-1 text-xs font-medium">{label}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Collection Tags */}
                {collections.length > 0 ? (
                  <div className="mt-4">
                    <p className="mb-1.5 text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                      Collections
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {collections.map((col) => {
                        const inCol = (outfit.collection_ids ?? []).includes(col.id);
                        return (
                          <button
                            key={col.id}
                            type="button"
                            onClick={() => void toggleCollectionMembership(outfit, col)}
                            className={cn(
                              'inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition-colors',
                              inCol
                                ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                            )}
                          >
                            {inCol ? null : <Plus className="h-3 w-3" />}
                            {col.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Actions */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={() => setRemixTarget(outfit)}>
                    <Wand2 className="h-3.5 w-3.5" />
                    Remix
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setAvatarPreviewOutfit(outfit)}
                  >
                    <User className="h-3.5 w-3.5" />
                    2D Avatar
                  </Button>
                  <Link href={`/try-on?outfit=${outfit.id}`}>
                    <Button size="sm" variant="secondary">
                      <Sparkles className="h-3.5 w-3.5" />
                      Try On
                    </Button>
                  </Link>
                  {outfits.length >= 2 ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setCompareLeftId(outfit.id);
                        setCompareOpen(true);
                      }}
                    >
                      <Columns2 className="h-3.5 w-3.5" />
                      Compare
                    </Button>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditingOutfit(outfit);
                      setEditName(outfit.name);
                      setEditOccasion(outfit.occasion ?? '');
                      setEditMood(outfit.mood ?? '');
                      setEditNotes(outfit.notes ?? '');
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => setDeleteOutfitTarget(outfit)}>
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Remix Modal */}
      <OutfitRemixModal
        outfit={remixTarget}
        wardrobeItems={wardrobeItems}
        onClose={() => setRemixTarget(null)}
        onVariationCreated={(variation) => {
          setOutfits((prev) => [variation, ...prev]);
        }}
        onOriginalOverwritten={(updated) => {
          setOutfits((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
        }}
      />

      {/* Compare Modal */}
      <OutfitCompareModal
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        outfits={outfits}
        initialLeftId={compareLeftId}
      />

      {/* Reusable 2D Avatar Outfit Preview Modal */}
      <Modal
        open={Boolean(avatarPreviewOutfit)}
        onClose={() => setAvatarPreviewOutfit(null)}
        title={
          avatarPreviewOutfit ? `${avatarPreviewOutfit.name} · 2D Avatar` : '2D Avatar Preview'
        }
        description="Lightweight 2D avatar preview styled with this saved outfit."
      >
        {avatarPreviewOutfit ? (
          <div className="flex min-h-[380px] items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-6">
            <Avatar2DRig
              config={avatarConfig ?? createDefaultAvatarConfig(avatarPreviewOutfit.profile_id)}
              selection={avatarPreviewOutfit.items.reduce<Partial<TryOnSelection>>((acc, s) => {
                if (s.item && !s.item.archived_at && s.slot !== 'other') {
                  acc[s.slot as keyof TryOnSelection] = s.item;
                }
                return acc;
              }, {})}
              className="h-[350px] w-full"
            />
          </div>
        ) : null}
      </Modal>

      {/* Edit / Rename Outfit Modal */}
      <Modal
        open={Boolean(editingOutfit)}
        onClose={() => setEditingOutfit(null)}
        title="Edit Saved Outfit"
      >
        <form onSubmit={handleSaveOutfitEdit} className="space-y-4">
          <Input
            label="Outfit Name"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            maxLength={120}
            required
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Occasion"
              value={editOccasion}
              onChange={(e) => setEditOccasion(e.target.value)}
              maxLength={60}
            />
            <Input
              label="Mood"
              value={editMood}
              onChange={(e) => setEditMood(e.target.value)}
              maxLength={60}
            />
          </div>
          <Input
            label="Notes"
            value={editNotes}
            onChange={(e) => setEditNotes(e.target.value)}
            maxLength={500}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setEditingOutfit(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={savingEdit}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Outfit Confirmation Modal */}
      <Modal
        open={Boolean(deleteOutfitTarget)}
        onClose={() => setDeleteOutfitTarget(null)}
        title="Delete Saved Outfit?"
        description={
          deleteOutfitTarget
            ? `Delete "${deleteOutfitTarget.name}"? Your individual clothing items in My Vault will not be affected.`
            : ''
        }
      >
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={() => setDeleteOutfitTarget(null)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            isLoading={deletingOutfit}
            onClick={() => void handleConfirmDeleteOutfit()}
          >
            Delete Outfit
          </Button>
        </div>
      </Modal>

      {/* Create / Rename Collection Modal */}
      <Modal
        open={collectionModalOpen}
        onClose={() => setCollectionModalOpen(false)}
        title={editingCollection ? `Rename "${editingCollection.name}"` : 'New Outfit Collection'}
        description="Organize your favorite looks by occasion, season, or lifestyle."
      >
        <form onSubmit={handleSaveCollection} className="space-y-4">
          {!editingCollection ? (
            <div>
              <p className="mb-2 text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                Quick Suggestions
              </p>
              <div className="flex flex-wrap gap-1.5">
                {DEFAULT_COLLECTION_SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setColName(suggestion)}
                    className={cn(
                      'cursor-pointer rounded-full border px-3 py-1 text-xs transition-colors',
                      colName === suggestion
                        ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
                    )}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <Input
            label="Collection Name"
            placeholder="e.g. Office Looks"
            value={colName}
            onChange={(e) => setColName(e.target.value)}
            maxLength={80}
            required
          />
          <Input
            label="Description (Optional)"
            placeholder="Curated looks for workdays and client meetings"
            value={colDesc}
            onChange={(e) => setColDesc(e.target.value)}
            maxLength={240}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setCollectionModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={savingCollection}>
              {editingCollection ? 'Save Collection' : 'Create Collection'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Collection Confirmation Modal */}
      <Modal
        open={Boolean(deleteCollectionTarget)}
        onClose={() => setDeleteCollectionTarget(null)}
        title="Delete Collection?"
        description={
          deleteCollectionTarget
            ? `Deleting "${deleteCollectionTarget.name}" removes only the collection folder. All outfits inside it remain safely in your Saved Looks.`
            : ''
        }
      >
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={() => setDeleteCollectionTarget(null)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            isLoading={deletingCollection}
            onClick={() => void handleConfirmDeleteCollection()}
          >
            Delete Collection
          </Button>
        </div>
      </Modal>
    </div>
  );
}
