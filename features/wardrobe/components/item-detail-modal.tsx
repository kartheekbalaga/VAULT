'use client';

import { useEffect, useState } from 'react';
import { Archive, ArchiveRestore, Heart, Pencil, Shirt, Trash2 } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import { STATUS_LABELS } from '@/features/wardrobe/constants';
import type { ItemStatus, WardrobeItem } from '@/features/wardrobe/types';
import { cn } from '@/lib/utils';

interface ItemDetailModalProps {
  item: WardrobeItem | null;
  onClose: () => void;
  onEdit: (item: WardrobeItem) => void;
  onToggleFavorite: (item: WardrobeItem) => void;
  onChangeStatus: (item: WardrobeItem, status: ItemStatus) => void;
  onToggleArchive: (item: WardrobeItem) => void;
  onRequestDelete: (item: WardrobeItem) => void;
}

export function ItemDetailModal({
  item,
  onClose,
  onEdit,
  onToggleFavorite,
  onChangeStatus,
  onToggleArchive,
  onRequestDelete,
}: ItemDetailModalProps) {
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    const primary = item.photos.find((p) => p.is_primary) ?? item.photos[0];
    setSelectedPhotoId(primary?.id ?? null);
  }, [item]);

  if (!item) return null;

  const activePhoto = item.photos.find((p) => p.id === selectedPhotoId) ?? item.photos[0] ?? null;

  return (
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      title={item.name}
      description={`${item.category_name} · ${item.subcategory_name}`}
      className="max-h-[92vh] max-w-3xl overflow-y-auto"
    >
      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        {/* Gallery */}
        <div className="space-y-3 md:col-span-6">
          <div className="aspect-[3/4] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            {activePhoto?.signed_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={activePhoto.signed_url}
                alt={item.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-[var(--text-muted)]">
                <Shirt className="h-10 w-10 text-[var(--accent-champagne)]" />
                <span className="text-xs tracking-[0.2em] uppercase">No photograph</span>
              </div>
            )}
          </div>

          {item.photos.length > 1 ? (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {item.photos.map((photo, idx) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setSelectedPhotoId(photo.id)}
                  className={cn(
                    'h-16 w-14 shrink-0 cursor-pointer overflow-hidden rounded-lg border transition-colors',
                    activePhoto?.id === photo.id
                      ? 'border-[var(--accent-champagne)]'
                      : 'border-[var(--border-subtle)] opacity-70 hover:opacity-100',
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.thumbnail_url ?? photo.signed_url ?? ''}
                    alt={`${item.name} view ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Editorial Spec Details */}
        <div className="flex flex-col justify-between space-y-5 md:col-span-6">
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
              <div>
                <p className="text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                  Primary Color
                </p>
                <p className="mt-1 font-medium text-[var(--text-primary)]">{item.primary_color}</p>
              </div>
              <div>
                <p className="text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                  Secondary Color
                </p>
                <p className="mt-1 font-medium text-[var(--text-primary)]">
                  {item.secondary_color ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                  Style
                </p>
                <p className="mt-1 font-medium text-[var(--text-primary)]">{item.style}</p>
              </div>
              <div>
                <p className="text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                  Pattern
                </p>
                <p className="mt-1 font-medium text-[var(--text-primary)]">{item.pattern}</p>
              </div>
              <div>
                <p className="text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                  Material
                </p>
                <p className="mt-1 font-medium text-[var(--text-primary)]">
                  {item.material ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                  Fit
                </p>
                <p className="mt-1 font-medium text-[var(--text-primary)]">{item.fit ?? '—'}</p>
              </div>
              {item.purchase_price !== null && item.purchase_price !== undefined ? (
                <div>
                  <p className="text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                    Purchase Price
                  </p>
                  <p className="mt-1 font-medium text-[var(--text-primary)]">
                    {item.purchase_price.toLocaleString()}
                  </p>
                </div>
              ) : null}
            </div>

            {item.occasions.length > 0 ? (
              <div>
                <p className="mb-1.5 text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                  Occasions
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {item.occasions.map((occ) => (
                    <span
                      key={occ}
                      className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs text-[var(--text-secondary)]"
                    >
                      {occ}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {item.seasons.length > 0 ? (
              <div>
                <p className="mb-1.5 text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                  Seasons
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {item.seasons.map((s) => (
                    <span
                      key={s}
                      className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs text-[var(--text-secondary)]"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            <div>
              <p className="mb-1.5 text-[10px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
                Availability Status
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(['clean', 'worn', 'laundry'] as ItemStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onChangeStatus(item, st)}
                    className={cn(
                      'cursor-pointer rounded-xl border py-2 text-xs font-medium tracking-wider uppercase transition-colors',
                      item.status === st
                        ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
                    )}
                  >
                    {STATUS_LABELS[st]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-4">
            <Button variant="primary" size="sm" onClick={() => onEdit(item)}>
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>

            <Button variant="secondary" size="sm" onClick={() => onToggleFavorite(item)}>
              <Heart
                className={cn(
                  'h-3.5 w-3.5',
                  item.is_favorite &&
                    'fill-[var(--accent-champagne)] text-[var(--accent-champagne)]',
                )}
              />
              {item.is_favorite ? 'Favorited' : 'Favorite'}
            </Button>

            <Button variant="secondary" size="sm" onClick={() => onToggleArchive(item)}>
              {item.archived_at ? (
                <>
                  <ArchiveRestore className="h-3.5 w-3.5" />
                  Restore
                </>
              ) : (
                <>
                  <Archive className="h-3.5 w-3.5" />
                  Archive
                </>
              )}
            </Button>

            <Button variant="danger" size="sm" onClick={() => onRequestDelete(item)}>
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
