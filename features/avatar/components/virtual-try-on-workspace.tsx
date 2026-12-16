'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Archive,
  BookmarkPlus,
  Columns2,
  Plus,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { Button, Card, Input, Modal, useToast } from '@/components/ui';
import type { WardrobeItem } from '@/features/wardrobe/types';
import { mapWardrobeItemToSlot } from '@/features/outfits/engine/slot-mapper';
import type { OutfitSlot, SavedOutfit, SavedOutfitItemSlot } from '@/features/outfits/types';
import type { AvatarConfig, GeneratedImageRecord, TryOnSelection } from '@/features/avatar/types';
import { cn } from '@/lib/utils';
import { Avatar2DRig } from './avatar-2d-rig';
import { Avatar3DViewer } from './avatar-3d-viewer';

interface VirtualTryOnWorkspaceProps {
  profileName: string;
  avatarConfig: AvatarConfig;
  wardrobeItems: WardrobeItem[];
  savedOutfits: SavedOutfit[];
  generatedImages: GeneratedImageRecord[];
  initialOutfitId?: string | null;
}

interface LookState {
  baseOutfitId: string | null;
  top: WardrobeItem | null;
  bottom: WardrobeItem | null;
  footwear: WardrobeItem | null;
  outerwear: WardrobeItem | null;
  belt: WardrobeItem | null;
  bag: WardrobeItem | null;
  accessories: WardrobeItem[];
  slotWarnings: Array<{ slot: OutfitSlot; health: 'archived' | 'missing'; name: string }>;
}

function buildLookFromOutfit(outfit: SavedOutfit | null): LookState {
  const state: LookState = {
    baseOutfitId: outfit?.id ?? null,
    top: null,
    bottom: null,
    footwear: null,
    outerwear: null,
    belt: null,
    bag: null,
    accessories: [],
    slotWarnings: [],
  };

  if (!outfit) return state;

  for (const row of outfit.items as SavedOutfitItemSlot[]) {
    if (row.health === 'archived' || row.health === 'missing' || !row.item) {
      state.slotWarnings.push({
        slot: row.slot,
        health: row.health === 'archived' ? 'archived' : 'missing',
        name: row.item?.name ?? row.item_snapshot.name ?? 'Removed piece',
      });
      continue;
    }

    if (row.slot === 'accessory') {
      state.accessories.push(row.item);
    } else if (
      row.slot === 'top' ||
      row.slot === 'bottom' ||
      row.slot === 'footwear' ||
      row.slot === 'outerwear' ||
      row.slot === 'belt' ||
      row.slot === 'bag'
    ) {
      state[row.slot] = row.item;
    }
  }

  return state;
}

function lookToSelection(look: LookState): TryOnSelection {
  return {
    top: look.top,
    bottom: look.bottom,
    footwear: look.footwear,
    outerwear: look.outerwear,
    accessory: look.accessories[0] ?? null,
    belt: look.belt,
    bag: look.bag,
  };
}

export function VirtualTryOnWorkspace({
  profileName,
  avatarConfig,
  wardrobeItems,
  savedOutfits,
  generatedImages,
  initialOutfitId,
}: VirtualTryOnWorkspaceProps) {
  const { pushToast } = useToast();

  const initialOutfit =
    (initialOutfitId ? savedOutfits.find((o) => o.id === initialOutfitId) : null) ??
    savedOutfits[0] ??
    null;

  const [lookA, setLookA] = useState<LookState>(() => buildLookFromOutfit(initialOutfit));
  const [lookB, setLookB] = useState<LookState>(() =>
    buildLookFromOutfit(savedOutfits[1] ?? initialOutfit),
  );
  const [activeSide, setActiveSide] = useState<'A' | 'B'>('A');
  const [compareMode, setCompareMode] = useState(false);
  const [avatarView, setAvatarView] = useState<'2d' | '3d'>('2d');

  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saving, setSaving] = useState(false);

  const activeItems = useMemo(
    () => wardrobeItems.filter((i) => !i.archived_at && i.status !== 'laundry'),
    [wardrobeItems],
  );

  const itemsBySlot = useMemo(() => {
    const map: Record<
      'top' | 'bottom' | 'footwear' | 'outerwear' | 'belt' | 'bag' | 'accessory',
      WardrobeItem[]
    > = {
      top: [],
      bottom: [],
      footwear: [],
      outerwear: [],
      belt: [],
      bag: [],
      accessory: [],
    };
    for (const item of activeItems) {
      const slot = mapWardrobeItemToSlot(item);
      if (slot in map) {
        map[slot as keyof typeof map].push(item);
      }
    }
    return map;
  }, [activeItems]);

  const currentLook = activeSide === 'A' ? lookA : lookB;
  const setCurrentLook = activeSide === 'A' ? setLookA : setLookB;

  const outfitAiImages = useMemo(() => {
    if (!currentLook.baseOutfitId) return [];
    return generatedImages.filter((img) => img.outfit_id === currentLook.baseOutfitId);
  }, [generatedImages, currentLook.baseOutfitId]);

  function handleSelectSavedOutfit(outfitId: string) {
    if (!outfitId) {
      setCurrentLook(buildLookFromOutfit(null));
      return;
    }
    const found = savedOutfits.find((o) => o.id === outfitId) ?? null;
    setCurrentLook(buildLookFromOutfit(found));
  }

  function handleSlotChange(
    slot: 'top' | 'bottom' | 'footwear' | 'outerwear' | 'belt' | 'bag',
    itemId: string,
  ) {
    const found = itemsBySlot[slot].find((i) => i.id === itemId) ?? null;
    setCurrentLook((prev) => ({
      ...prev,
      [slot]: found,
      slotWarnings: prev.slotWarnings.filter((w) => w.slot !== slot),
    }));
  }

  function handleToggleAccessory(item: WardrobeItem) {
    setCurrentLook((prev) => {
      const exists = prev.accessories.some((a) => a.id === item.id);
      return {
        ...prev,
        accessories: exists
          ? prev.accessories.filter((a) => a.id !== item.id)
          : [...prev.accessories, item],
      };
    });
  }

  async function handleSaveVariation(e: FormEvent) {
    e.preventDefault();

    const slots: Array<{ slot: OutfitSlot; wardrobe_item_id: string }> = [];
    if (currentLook.top) slots.push({ slot: 'top', wardrobe_item_id: currentLook.top.id });
    if (currentLook.bottom) slots.push({ slot: 'bottom', wardrobe_item_id: currentLook.bottom.id });
    if (currentLook.footwear) {
      slots.push({ slot: 'footwear', wardrobe_item_id: currentLook.footwear.id });
    }
    if (currentLook.outerwear) {
      slots.push({ slot: 'outerwear', wardrobe_item_id: currentLook.outerwear.id });
    }
    if (currentLook.belt) slots.push({ slot: 'belt', wardrobe_item_id: currentLook.belt.id });
    if (currentLook.bag) slots.push({ slot: 'bag', wardrobe_item_id: currentLook.bag.id });
    for (const acc of currentLook.accessories) {
      slots.push({ slot: 'accessory', wardrobe_item_id: acc.id });
    }

    if (slots.length === 0) {
      pushToast({ tone: 'error', title: 'Select at least one active piece first' });
      return;
    }

    setSaving(true);
    try {
      const baseId = currentLook.baseOutfitId;
      const endpoint = baseId ? `/api/outfits/${baseId}/remix` : '/api/outfits';
      const baseOutfit = baseId ? savedOutfits.find((o) => o.id === baseId) : null;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name:
            saveName.trim() ||
            (baseOutfit ? `${baseOutfit.name} (Try-On Variation)` : `${profileName}'s Try-On Look`),
          notes: 'Saved from Virtual Try-On',
          slots,
        }),
      });

      const json = (await res.json()) as { outfit?: SavedOutfit; error?: string };
      if (!res.ok || !json.outfit) {
        pushToast({ tone: 'error', title: json.error ?? 'Could not save look' });
        return;
      }

      setSaveOpen(false);
      setSaveName('');
      pushToast({
        tone: 'success',
        title: baseId ? 'Saved as new outfit variation' : 'Look saved to Favorites',
        description: baseId
          ? 'Your original outfit remains unchanged.'
          : 'View anytime in Favorites & Collections.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-[var(--border-subtle)] pb-8 md:flex-row md:items-end">
        <div>
          <p className="text-xs tracking-[0.24em] text-[var(--accent-champagne)] uppercase">
            {profileName}&rsquo;s Fitting Room
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-medium tracking-tight text-[var(--text-primary)] sm:text-6xl">
            Virtual Try-On
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Preview saved outfits and swap individual pieces live on your 2D and 3D avatars.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/avatar">
            <Button variant="ghost" size="sm">
              <User className="h-3.5 w-3.5" />
              Avatar Studio
            </Button>
          </Link>

          <Button
            variant={compareMode ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setCompareMode((prev) => !prev)}
          >
            <Columns2 className="h-3.5 w-3.5" />
            {compareMode ? 'Comparing A vs B' : 'Compare Combinations'}
          </Button>

          <Button
            size="sm"
            onClick={() => {
              const baseOutfit = currentLook.baseOutfitId
                ? savedOutfits.find((o) => o.id === currentLook.baseOutfitId)
                : null;
              setSaveName(
                baseOutfit ? `${baseOutfit.name} (Variation)` : `${profileName}'s Try-On Look`,
              );
              setSaveOpen(true);
            }}
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            {currentLook.baseOutfitId ? 'Save as Variation' : 'Save Look'}
          </Button>
        </div>
      </div>

      {/* Main Split Stage */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Avatar Preview Stage */}
        <div className="space-y-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
              <button
                type="button"
                onClick={() => setAvatarView('2d')}
                className={cn(
                  'cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium tracking-wider uppercase transition-colors',
                  avatarView === '2d'
                    ? 'bg-[var(--accent-champagne)] text-[var(--text-on-accent)]'
                    : 'text-[var(--text-secondary)]',
                )}
              >
                2D Avatar
              </button>
              <button
                type="button"
                onClick={() => setAvatarView('3d')}
                className={cn(
                  'cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium tracking-wider uppercase transition-colors',
                  avatarView === '3d'
                    ? 'bg-[var(--accent-champagne)] text-[var(--text-on-accent)]'
                    : 'text-[var(--text-secondary)]',
                )}
              >
                3D Avatar (360°)
              </button>
            </div>

            {compareMode ? (
              <div className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
                {(['A', 'B'] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => setActiveSide(side)}
                    className={cn(
                      'cursor-pointer rounded-full px-3.5 py-1 text-xs font-medium',
                      activeSide === side
                        ? 'bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                        : 'text-[var(--text-secondary)]',
                    )}
                  >
                    Editing Look {side}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <Card className="p-6">
            {avatarView === '2d' ? (
              compareMode ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.25 }}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-center"
                  >
                    <p className="mb-2 text-[10px] tracking-[0.2em] text-[var(--accent-champagne)] uppercase">
                      Look A
                    </p>
                    <Avatar2DRig
                      config={avatarConfig}
                      selection={lookToSelection(lookA)}
                      accessories={lookA.accessories}
                      className="h-[360px]"
                    />
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.25 }}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-center"
                  >
                    <p className="mb-2 text-[10px] tracking-[0.2em] text-[var(--accent-silver)] uppercase">
                      Look B
                    </p>
                    <Avatar2DRig
                      config={avatarConfig}
                      selection={lookToSelection(lookB)}
                      accessories={lookB.accessories}
                      className="h-[360px]"
                    />
                  </motion.div>
                </div>
              ) : (
                <div className="flex min-h-[430px] items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-6">
                  <Avatar2DRig
                    config={avatarConfig}
                    selection={lookToSelection(currentLook)}
                    accessories={currentLook.accessories}
                    className="h-[400px] w-full"
                  />
                </div>
              )
            ) : (
              <Avatar3DViewer config={avatarConfig} selection={lookToSelection(currentLook)} />
            )}

            <p className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-center text-xs text-[var(--text-secondary)]">
              Preview only. Not a guarantee of real-world fit or fabric behavior.
            </p>
          </Card>

          {/* AI-generated images linked to this outfit (if any exist) */}
          {outfitAiImages.length > 0 ? (
            <Card className="p-6">
              <div className="mb-4 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--accent-champagne)]" />
                <h2 className="font-editorial text-2xl font-medium">
                  AI-Generated Images for This Outfit
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {outfitAiImages.map((img) => (
                  <div
                    key={img.id}
                    className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                  >
                    <span className="absolute top-2.5 left-2.5 z-10 rounded-full bg-black/80 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[#d4b88c] uppercase">
                      {img.label || 'AI-generated'}
                    </span>
                    {img.signed_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={img.signed_url}
                        alt="AI-generated outfit look"
                        loading="lazy"
                        className="aspect-[3/4] w-full object-cover"
                      />
                    ) : null}
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>

        {/* Right: Slot Customizer */}
        <div className="space-y-5 lg:col-span-5">
          <Card className="p-6">
            <div className="border-b border-[var(--border-subtle)] pb-4">
              <p className="text-[10px] tracking-[0.2em] text-[var(--accent-champagne)] uppercase">
                {compareMode ? `Configuring Look ${activeSide}` : 'Outfit & Garment Controls'}
              </p>
              <h2 className="font-editorial mt-1 text-2xl font-medium">
                Customize Your Combination
              </h2>
            </div>

            {/* Archived / Missing Warnings for Saved Outfits */}
            {currentLook.slotWarnings.length > 0 ? (
              <div className="mt-4 space-y-2 rounded-2xl border border-[var(--status-danger)]/40 bg-[var(--status-danger-soft)] p-3.5 text-xs">
                <p className="font-semibold text-[var(--text-primary)]">
                  Safe Outfit Notice ({currentLook.slotWarnings.length})
                </p>
                {currentLook.slotWarnings.map((w, idx) => (
                  <div
                    key={`${w.slot}-${idx}`}
                    className="flex items-center gap-2 text-[var(--text-secondary)]"
                  >
                    {w.health === 'archived' ? (
                      <Archive className="h-3.5 w-3.5 shrink-0 text-[var(--accent-champagne)]" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--status-danger)]" />
                    )}
                    <span>
                      <strong>{w.slot}:</strong> &ldquo;{w.name}&rdquo; is{' '}
                      <strong>{w.health}</strong>. Select an active replacement below.
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-[11px] font-medium tracking-[0.16em] text-[var(--text-secondary)] uppercase">
                  Pick Saved Outfit
                </label>
                <select
                  aria-label="Pick a saved outfit"
                  value={currentLook.baseOutfitId ?? ''}
                  onChange={(e) => handleSelectSavedOutfit(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"
                >
                  <option value="">Custom combination (no base outfit)</option>
                  {savedOutfits.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>

              {(
                [
                  { slot: 'top', label: 'Upper Wear' },
                  { slot: 'bottom', label: 'Lower Wear' },
                  { slot: 'footwear', label: 'Footwear' },
                  { slot: 'outerwear', label: 'Outerwear' },
                  { slot: 'belt', label: 'Belt' },
                  { slot: 'bag', label: 'Bag' },
                ] as const
              ).map(({ slot, label }) => (
                <div key={slot}>
                  <label className="mb-1 block text-[11px] font-medium tracking-[0.16em] text-[var(--text-secondary)] uppercase">
                    {label}
                  </label>
                  <select
                    aria-label={`Change ${label}`}
                    value={currentLook[slot]?.id ?? ''}
                    onChange={(e) => handleSlotChange(slot, e.target.value)}
                    className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)]"
                  >
                    <option value="">None ({itemsBySlot[slot].length} active)</option>
                    {itemsBySlot[slot].map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({item.primary_color})
                      </option>
                    ))}
                  </select>
                </div>
              ))}

              {/* Add / Remove Accessories */}
              <div>
                <p className="mb-2 text-[11px] font-medium tracking-[0.16em] text-[var(--text-secondary)] uppercase">
                  Accessories ({currentLook.accessories.length} active)
                </p>
                {itemsBySlot.accessory.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    No active accessories in My Vault yet.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {itemsBySlot.accessory.map((acc) => {
                      const active = currentLook.accessories.some((a) => a.id === acc.id);
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => handleToggleAccessory(acc)}
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors',
                            active
                              ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                          )}
                        >
                          {active ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                          {acc.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Save as Variation Modal */}
      <Modal
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        title={currentLook.baseOutfitId ? 'Save as New Outfit Variation' : 'Save Try-On Look'}
        description={
          currentLook.baseOutfitId
            ? 'Saves a brand-new variation and never overwrites your original saved outfit.'
            : 'Saves this combination to your database-backed outfit library.'
        }
      >
        <form onSubmit={handleSaveVariation} className="space-y-4">
          <Input
            label="Outfit Name"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            maxLength={120}
            required
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setSaveOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              {currentLook.baseOutfitId ? 'Save New Variation' : 'Save Outfit'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
