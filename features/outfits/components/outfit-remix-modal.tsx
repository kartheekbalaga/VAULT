'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CopyPlus, Plus, Repeat, Shirt, Sparkles, Trash2 } from 'lucide-react';
import { Button, Input, Modal, useToast } from '@/components/ui';
import type { WardrobeItem } from '@/features/wardrobe/types';
import { suggestComplementaryAccessories } from '@/features/outfits/engine/accessory-suggester';
import { mapWardrobeItemToSlot } from '@/features/outfits/engine/slot-mapper';
import { SLOT_LABELS, type OutfitSlot, type SavedOutfit } from '@/features/outfits/types';
import { cn } from '@/lib/utils';

interface OutfitRemixModalProps {
  outfit: SavedOutfit | null;
  wardrobeItems: WardrobeItem[];
  onClose: () => void;
  onVariationCreated: (variation: SavedOutfit) => void;
  onOriginalOverwritten: (updated: SavedOutfit) => void;
}

interface DraftSlot {
  draftId: string;
  slot: OutfitSlot;
  item: WardrobeItem;
}

function getThumb(item: WardrobeItem | null): string | null {
  if (!item || item.photos.length === 0) return null;
  const p = item.photos.find((ph) => ph.is_primary) ?? item.photos[0];
  return p?.thumbnail_url ?? p?.signed_url ?? null;
}

export function OutfitRemixModal({
  outfit,
  wardrobeItems,
  onClose,
  onVariationCreated,
  onOriginalOverwritten,
}: OutfitRemixModalProps) {
  const { pushToast } = useToast();

  const [draftSlots, setDraftSlots] = useState<DraftSlot[]>([]);
  const [variationName, setVariationName] = useState('');
  const [notes, setNotes] = useState('');
  const [pickingSlotIndex, setPickingSlotIndex] = useState<number | null>(null);
  const [addingSlotType, setAddingSlotType] = useState<OutfitSlot | null>(null);
  const [savingVariation, setSavingVariation] = useState(false);

  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);
  const [overwriting, setOverwriting] = useState(false);

  const eligibleItems = useMemo(
    () => wardrobeItems.filter((item) => !item.archived_at && item.status !== 'laundry'),
    [wardrobeItems],
  );

  useEffect(() => {
    if (!outfit) return;
    const validDrafts: DraftSlot[] = outfit.items
      .filter((s): s is typeof s & { item: WardrobeItem } => Boolean(s.item && !s.item.archived_at))
      .map((s, idx) => ({
        draftId: `${s.id}-${idx}`,
        slot: s.slot,
        item: s.item,
      }));
    setDraftSlots(validDrafts);
    setVariationName(`${outfit.name} (Remix)`);
    setNotes(outfit.notes ?? '');
    setPickingSlotIndex(null);
    setAddingSlotType(null);
    setConfirmOverwriteOpen(false);
  }, [outfit]);

  const currentItems = useMemo(() => draftSlots.map((d) => d.item), [draftSlots]);

  const complementaryAccessories = useMemo(
    () =>
      suggestComplementaryAccessories({
        currentItems,
        wardrobeItems: eligibleItems,
        occasion: outfit?.occasion ?? null,
        limit: 6,
      }),
    [currentItems, eligibleItems, outfit?.occasion],
  );

  const pickerCandidates = useMemo(() => {
    const targetSlot =
      pickingSlotIndex !== null ? draftSlots[pickingSlotIndex]?.slot : addingSlotType;
    if (!targetSlot) return [];

    const existingIds = new Set(draftSlots.map((d) => d.item.id));
    const slotMatches = eligibleItems.filter(
      (item) => mapWardrobeItemToSlot(item) === targetSlot && !existingIds.has(item.id),
    );
    return slotMatches.length > 0
      ? slotMatches
      : eligibleItems.filter((item) => !existingIds.has(item.id));
  }, [pickingSlotIndex, addingSlotType, draftSlots, eligibleItems]);

  if (!outfit) return null;

  function handleSelectReplacementOrAdd(item: WardrobeItem) {
    if (pickingSlotIndex !== null) {
      setDraftSlots((prev) =>
        prev.map((d, idx) => (idx === pickingSlotIndex ? { ...d, item } : d)),
      );
      setPickingSlotIndex(null);
      return;
    }

    if (addingSlotType) {
      setDraftSlots((prev) => [
        ...prev,
        {
          draftId: `add-${Date.now()}-${item.id}`,
          slot: addingSlotType,
          item,
        },
      ]);
      setAddingSlotType(null);
    }
  }

  function handleQuickAddSuggestion(item: WardrobeItem, slot: OutfitSlot) {
    if (draftSlots.some((d) => d.item.id === item.id)) return;
    setDraftSlots((prev) => [...prev, { draftId: `sug-${Date.now()}-${item.id}`, slot, item }]);
  }

  function handleRemoveSlot(draftId: string) {
    if (draftSlots.length <= 1) {
      pushToast({
        tone: 'error',
        title: 'Keep at least one piece',
        description: 'An outfit needs at least one garment or accessory.',
      });
      return;
    }
    setDraftSlots((prev) => prev.filter((d) => d.draftId !== draftId));
  }

  async function handleSaveAsNewVariation() {
    if (!outfit) return;
    setSavingVariation(true);
    try {
      const res = await fetch(`/api/outfits/${outfit.id}/remix`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: variationName.trim() || `${outfit.name} (Remix)`,
          notes: notes.trim() || null,
          slots: draftSlots.map((d) => ({
            slot: d.slot,
            wardrobe_item_id: d.item.id,
          })),
        }),
      });
      const json = (await res.json()) as { outfit?: SavedOutfit; error?: string };
      if (!res.ok || !json.outfit) {
        pushToast({ tone: 'error', title: json.error ?? 'Could not save remix variation' });
        return;
      }
      pushToast({
        tone: 'success',
        title: `Saved "${json.outfit.name}"`,
        description: `Original "${outfit.name}" remains unchanged.`,
      });
      onVariationCreated(json.outfit);
      onClose();
    } catch {
      pushToast({ tone: 'error', title: 'Network error saving remix variation' });
    } finally {
      setSavingVariation(false);
    }
  }

  async function handleConfirmedOverwrite() {
    if (!outfit) return;
    setOverwriting(true);
    try {
      const res = await fetch(`/api/outfits/${outfit.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notes: notes.trim() || null,
          confirmOverwrite: true,
          slots: draftSlots.map((d) => ({
            slot: d.slot,
            wardrobe_item_id: d.item.id,
          })),
        }),
      });
      const json = (await res.json()) as { outfit?: SavedOutfit; error?: string };
      if (!res.ok || !json.outfit) {
        pushToast({ tone: 'error', title: json.error ?? 'Could not overwrite original outfit' });
        return;
      }
      pushToast({
        tone: 'info',
        title: `Overwrote "${json.outfit.name}"`,
      });
      setConfirmOverwriteOpen(false);
      onOriginalOverwritten(json.outfit);
      onClose();
    } catch {
      pushToast({ tone: 'error', title: 'Network error overwriting outfit' });
    } finally {
      setOverwriting(false);
    }
  }

  return (
    <>
      <Modal
        open={Boolean(outfit)}
        onClose={onClose}
        title={`Remix "${outfit.name}"`}
        description="Swap garments or layer accessories from your own wardrobe. Your original outfit stays untouched unless you explicitly overwrite it."
        className="max-h-[92vh] max-w-4xl overflow-y-auto"
      >
        <div className="space-y-6">
          {/* Live Animated Assembly Preview */}
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium tracking-[0.18em] text-[var(--accent-champagne)] uppercase">
                Live Look Preview ({draftSlots.length} pieces)
              </p>

              <div className="flex flex-wrap gap-1.5">
                {(['accessory', 'belt', 'bag', 'outerwear'] as OutfitSlot[]).map((slotType) => (
                  <button
                    key={slotType}
                    type="button"
                    onClick={() => {
                      setPickingSlotIndex(null);
                      setAddingSlotType(slotType);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[10px] tracking-wider text-[var(--text-secondary)] uppercase transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    <Plus className="h-3 w-3 text-[var(--accent-champagne)]" />
                    {SLOT_LABELS[slotType]}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              <AnimatePresence mode="popLayout">
                {draftSlots.map((draft, idx) => {
                  const thumb = getThumb(draft.item);
                  return (
                    <motion.div
                      key={draft.draftId}
                      initial={{ opacity: 0, scale: 0.94, y: 8 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.92, y: -6 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                    >
                      <div className="relative aspect-[3/4] w-full bg-[var(--bg-subtle)]">
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumb}
                            alt={draft.item.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[var(--accent-champagne)]">
                            <Shirt className="h-6 w-6" />
                          </div>
                        )}
                        <span className="absolute top-2 left-2 rounded-full bg-black/75 px-2 py-0.5 text-[9px] tracking-wider text-[#f5f0e8] uppercase">
                          {SLOT_LABELS[draft.slot]}
                        </span>
                      </div>

                      <div className="flex flex-1 flex-col justify-between gap-2 p-2.5">
                        <div>
                          <p className="line-clamp-1 text-xs font-medium text-[var(--text-primary)]">
                            {draft.item.name}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {draft.item.primary_color}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setAddingSlotType(null);
                              setPickingSlotIndex(idx);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[10px] font-medium tracking-wider uppercase hover:border-[var(--border-strong)]"
                          >
                            <Repeat className="h-3 w-3" />
                            Swap
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRemoveSlot(draft.draftId)}
                            aria-label={`Remove ${draft.item.name}`}
                            className="cursor-pointer rounded-full p-1.5 text-[var(--status-danger)] hover:bg-[var(--status-danger-soft)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>

          {/* Slot Picker Drawer (when Swapping or Adding) */}
          {pickingSlotIndex !== null || addingSlotType !== null ? (
            <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-medium tracking-[0.16em] text-[var(--accent-champagne)] uppercase">
                  {pickingSlotIndex !== null
                    ? `Choose replacement ${SLOT_LABELS[draftSlots[pickingSlotIndex].slot]}`
                    : `Add ${SLOT_LABELS[addingSlotType!]}`}
                </p>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setPickingSlotIndex(null);
                    setAddingSlotType(null);
                  }}
                >
                  Close
                </Button>
              </div>
              {pickerCandidates.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  No additional eligible pieces found in your vault.
                </p>
              ) : (
                <div className="grid max-h-52 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                  {pickerCandidates.map((cand) => (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => handleSelectReplacementOrAdd(cand)}
                      className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-left transition-colors hover:border-[var(--border-strong)]"
                    >
                      <div className="h-12 w-10 shrink-0 overflow-hidden rounded-lg bg-[var(--bg-subtle)]">
                        {getThumb(cand) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={getThumb(cand)!}
                            alt={cand.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[var(--accent-champagne)]">
                            <Shirt className="h-4 w-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium">{cand.name}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {cand.subcategory_name} · {cand.primary_color}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {/* Complementary Wardrobe Accessory Suggestions */}
          {complementaryAccessories.length > 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-4">
              <p className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.16em] text-[var(--accent-champagne)] uppercase">
                <Sparkles className="h-3.5 w-3.5" />
                Suggested Accessories From Your Vault
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {complementaryAccessories.map(({ item, slot, reason }) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                        {item.name}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">{reason}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleQuickAddSuggestion(item, slot)}
                    >
                      <Plus className="h-3 w-3" />
                      Add
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Name & Notes for Saving */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Variation Name"
              value={variationName}
              onChange={(e) => setVariationName(e.target.value)}
              maxLength={120}
            />
            <Input
              label="Styling Notes (Optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={500}
            />
          </div>

          {/* Save Footer — Default is Save as New Variation; Overwrite is explicit & confirmed */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => setConfirmOverwriteOpen(true)}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Overwrite Original…
            </Button>

            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="button"
                isLoading={savingVariation}
                onClick={() => void handleSaveAsNewVariation()}
              >
                <CopyPlus className="h-4 w-4" />
                Save as New Variation
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Separate Explicit Overwrite Confirmation Dialog */}
      <Modal
        open={confirmOverwriteOpen}
        onClose={() => setConfirmOverwriteOpen(false)}
        title="Overwrite Original Outfit?"
        description={`Are you sure you want to permanently overwrite "${outfit.name}"? To keep the original intact, choose "Save as New Variation" instead.`}
      >
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={() => setConfirmOverwriteOpen(false)}>
            Keep Original
          </Button>
          <Button
            type="button"
            variant="danger"
            isLoading={overwriting}
            onClick={() => void handleConfirmedOverwrite()}
          >
            Confirm Overwrite Original
          </Button>
        </div>
      </Modal>
    </>
  );
}
