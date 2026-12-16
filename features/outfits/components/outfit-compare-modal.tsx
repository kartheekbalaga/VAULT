'use client';

import { useEffect, useState } from 'react';
import { Shirt } from 'lucide-react';
import { Modal } from '@/components/ui';
import { SLOT_LABELS, type SavedOutfit } from '@/features/outfits/types';
import { cn } from '@/lib/utils';

interface OutfitCompareModalProps {
  open: boolean;
  onClose: () => void;
  outfits: SavedOutfit[];
  initialLeftId?: string | null;
  initialRightId?: string | null;
}

function getSlotThumb(slot: SavedOutfit['items'][number]): string | null {
  const photos = slot.item?.photos ?? [];
  if (photos.length === 0) return null;
  const p = photos.find((ph) => ph.is_primary) ?? photos[0];
  return p?.thumbnail_url ?? p?.signed_url ?? null;
}

export function OutfitCompareModal({
  open,
  onClose,
  outfits,
  initialLeftId,
  initialRightId,
}: OutfitCompareModalProps) {
  const [leftId, setLeftId] = useState<string>('');
  const [rightId, setRightId] = useState<string>('');

  useEffect(() => {
    if (!open || outfits.length === 0) return;
    setLeftId(initialLeftId ?? outfits[0].id);
    setRightId(initialRightId ?? outfits[1]?.id ?? outfits[0].id);
  }, [open, outfits, initialLeftId, initialRightId]);

  const leftOutfit = outfits.find((o) => o.id === leftId) ?? outfits[0] ?? null;
  const rightOutfit = outfits.find((o) => o.id === rightId) ?? outfits[1] ?? outfits[0] ?? null;

  if (!open || !leftOutfit || !rightOutfit) return null;

  const leftItemIds = new Set(leftOutfit.items.map((s) => s.wardrobe_item_id).filter(Boolean));
  const rightItemIds = new Set(rightOutfit.items.map((s) => s.wardrobe_item_id).filter(Boolean));

  const renderColumn = (
    outfit: SavedOutfit,
    otherIds: Set<string | null>,
    selectedId: string,
    onSelect: (id: string) => void,
    label: string,
  ) => (
    <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
      <div>
        <label className="mb-1.5 block text-[10px] font-medium tracking-[0.18em] text-[var(--accent-champagne)] uppercase">
          {label}
        </label>
        <select
          aria-label={label}
          value={selectedId}
          onChange={(e) => onSelect(e.target.value)}
          className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
        >
          {outfits.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap gap-2 text-xs text-[var(--text-secondary)]">
        <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5">
          {outfit.occasion || 'Any occasion'}
        </span>
        <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5">
          {outfit.mood || 'Signature'}
        </span>
        <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5">
          {outfit.items.length} pieces
        </span>
      </div>

      <div className="space-y-2.5">
        {outfit.items.map((slot) => {
          const thumb = getSlotThumb(slot);
          const name = slot.item?.name ?? slot.item_snapshot.name ?? 'Missing piece';
          const isDifferent = !slot.wardrobe_item_id || !otherIds.has(slot.wardrobe_item_id);

          return (
            <div
              key={slot.id}
              className={cn(
                'flex items-center gap-3 rounded-xl border p-2.5',
                isDifferent
                  ? 'border-[var(--border-strong)] bg-[var(--accent-champagne-soft)]/50'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]',
              )}
            >
              <div className="h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-[var(--bg-subtle)]">
                {thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumb} alt={name} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[var(--accent-champagne)]">
                    <Shirt className="h-4 w-4" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] tracking-wider text-[var(--text-muted)] uppercase">
                  {SLOT_LABELS[slot.slot]} {isDifferent ? '· Unique' : '· Shared'}
                </p>
                <p className="truncate text-sm font-medium text-[var(--text-primary)]">{name}</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {slot.item?.primary_color ?? slot.item_snapshot.primary_color ?? '—'}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Compare Two Outfits"
      description="Side-by-side comparison highlighting shared pieces and unique swaps."
      className="max-h-[92vh] max-w-5xl overflow-y-auto"
    >
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {renderColumn(leftOutfit, rightItemIds, leftOutfit.id, setLeftId, 'Look A')}
        {renderColumn(rightOutfit, leftItemIds, rightOutfit.id, setRightId, 'Look B')}
      </div>
    </Modal>
  );
}
