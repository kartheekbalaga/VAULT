'use client';

import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, ImagePlus, Sparkles, Star, Trash2 } from 'lucide-react';
import { Button, Input, Modal, useToast } from '@/components/ui';
import {
  FASHION_COLORS,
  FIT_OPTIONS,
  OCCASION_OPTIONS,
  PATTERN_OPTIONS,
  SEASON_OPTIONS,
  STYLE_OPTIONS,
} from '@/features/wardrobe/constants';
import { extractDominantColorsFromFile } from '@/features/wardrobe/color-extractor';
import {
  MAX_PHOTOS_PER_ITEM,
  prepareWardrobePhoto,
  type PreparedWardrobePhoto,
} from '@/features/wardrobe/image-pipeline';
import type {
  ItemPhoto,
  ItemStatus,
  WardrobeCategory,
  WardrobeItem,
  WardrobeSubcategory,
} from '@/features/wardrobe/types';
import type { ItemRecognitionSuggestion } from '@/lib/ai/item-recognizer';
import { cn } from '@/lib/utils';

interface ItemEditorModalProps {
  open: boolean;
  onClose: () => void;
  categories: WardrobeCategory[];
  subcategories: WardrobeSubcategory[];
  editingItem: WardrobeItem | null;
  aiEnabled: boolean;
  onSaved: (item: WardrobeItem, mode: 'create' | 'edit') => void;
}

interface PendingPhoto extends PreparedWardrobePhoto {
  localId: string;
  isPrimary: boolean;
}

export function ItemEditorModal({
  open,
  onClose,
  categories,
  subcategories,
  editingItem,
  aiEnabled,
  onSaved,
}: ItemEditorModalProps) {
  const { pushToast } = useToast();

  const defaultCategoryId = categories[0]?.id ?? '';
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState(defaultCategoryId);
  const [subcategoryId, setSubcategoryId] = useState('');
  const [primaryColor, setPrimaryColor] = useState(FASHION_COLORS[0].name);
  const [secondaryColor, setSecondaryColor] = useState<string>('');
  const [style, setStyle] = useState<string>('Classic');
  const [pattern, setPattern] = useState<string>('Solid');
  const [occasions, setOccasions] = useState<string[]>([]);
  const [seasons, setSeasons] = useState<string[]>([]);
  const [material, setMaterial] = useState('');
  const [fit, setFit] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [status, setStatus] = useState<ItemStatus>('clean');
  const [isFavorite, setIsFavorite] = useState(false);

  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const [existingPhotos, setExistingPhotos] = useState<ItemPhoto[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [processingPhotos, setProcessingPhotos] = useState(false);

  const [aiSuggestedFields, setAiSuggestedFields] = useState<Set<string>>(new Set());
  const [localColorDetected, setLocalColorDetected] = useState(false);
  const [recognizing, setRecognizing] = useState(false);
  const [saving, setSaving] = useState(false);

  const availableSubcategories = useMemo(
    () => subcategories.filter((s) => s.category_id === categoryId),
    [subcategories, categoryId],
  );

  useEffect(() => {
    if (!open) return;

    if (editingItem) {
      setName(editingItem.name);
      setCategoryId(editingItem.category_id);
      setSubcategoryId(editingItem.subcategory_id);
      setPrimaryColor(editingItem.primary_color);
      setSecondaryColor(editingItem.secondary_color ?? '');
      setStyle(editingItem.style);
      setPattern(editingItem.pattern);
      setOccasions(editingItem.occasions);
      setSeasons(editingItem.seasons);
      setMaterial(editingItem.material ?? '');
      setFit(editingItem.fit ?? '');
      setPurchasePrice(
        editingItem.purchase_price !== null &&
          editingItem.purchase_price !== undefined &&
          Number(editingItem.purchase_price) > 0
          ? String(editingItem.purchase_price)
          : '',
      );
      setStatus(editingItem.status);
      setIsFavorite(editingItem.is_favorite);
      setExistingPhotos(editingItem.photos);
      setPendingPhotos([]);
    } else {
      const firstCatId = categories[0]?.id ?? '';
      const firstSub = subcategories.find((s) => s.category_id === firstCatId)?.id ?? '';
      setName('');
      setCategoryId(firstCatId);
      setSubcategoryId(firstSub);
      setPrimaryColor(FASHION_COLORS[0].name);
      setSecondaryColor('');
      setStyle('Classic');
      setPattern('Solid');
      setOccasions(['Casual outing']);
      setSeasons(['All-season']);
      setMaterial('');
      setFit('');
      setPurchasePrice('');
      setStatus('clean');
      setIsFavorite(false);
      setExistingPhotos([]);
      setPendingPhotos([]);
    }
    setPhotoError(null);
    setAiSuggestedFields(new Set());
    setLocalColorDetected(false);
  }, [open, editingItem, categories, subcategories]);

  function handleCategoryChange(nextCatId: string) {
    setCategoryId(nextCatId);
    const firstSub = subcategories.find((s) => s.category_id === nextCatId)?.id ?? '';
    setSubcategoryId(firstSub);
    setAiSuggestedFields((prev) => {
      const next = new Set(prev);
      next.delete('category');
      return next;
    });
  }

  function clearAiBadge(field: string) {
    setAiSuggestedFields((prev) => {
      if (!prev.has(field)) return prev;
      const next = new Set(prev);
      next.delete(field);
      return next;
    });
  }

  function toggleArrayValue(
    list: string[],
    value: string,
    setter: (v: string[]) => void,
    field?: string,
  ) {
    if (field) clearAiBadge(field);
    if (list.includes(value)) {
      setter(list.filter((item) => item !== value));
    } else {
      setter([...list, value]);
    }
  }

  async function handleFilesSelected(e: ChangeEvent<HTMLInputElement>) {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    setPhotoError(null);
    const currentTotal = existingPhotos.length + pendingPhotos.length;
    const files = Array.from(fileList);

    if (currentTotal + files.length > MAX_PHOTOS_PER_ITEM) {
      setPhotoError(`You can attach up to ${MAX_PHOTOS_PER_ITEM} photos per piece.`);
      e.target.value = '';
      return;
    }

    setProcessingPhotos(true);
    const nextPending: PendingPhoto[] = [];

    try {
      for (const file of files) {
        const prepared = await prepareWardrobePhoto(file);
        const isFirstEver = currentTotal === 0 && nextPending.length === 0;
        nextPending.push({
          ...prepared,
          localId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          isPrimary: isFirstEver,
        });
      }

      // Run free local dominant-color extraction on the first newly attached photo
      if (!editingItem && nextPending[0]) {
        const colors = await extractDominantColorsFromFile(nextPending[0].thumbBlob);
        if (colors) {
          setPrimaryColor(colors.primaryColor);
          setSecondaryColor(colors.secondaryColor ?? '');
          setLocalColorDetected(true);
        }
      }

      setPendingPhotos((prev) => [...prev, ...nextPending]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid photo upload.';
      setPhotoError(msg);
      pushToast({ tone: 'error', title: 'Photo rejected', description: msg });
    } finally {
      setProcessingPhotos(false);
      e.target.value = '';
    }
  }

  async function handleRunAiRecognition() {
    const sampleBlob = pendingPhotos[0]?.fullBlob;
    if (!sampleBlob) {
      pushToast({
        tone: 'info',
        title: 'Add a photo first',
        description: 'Attach a garment photograph to run AI suggestions.',
      });
      return;
    }

    setRecognizing(true);
    try {
      const formData = new FormData();
      formData.append(
        'photo',
        new File([sampleBlob], 'garment.webp', { type: pendingPhotos[0].mimeType }),
      );
      const res = await fetch('/api/wardrobe/recognize', {
        method: 'POST',
        body: formData,
      });
      const json = (await res.json()) as {
        enabled?: boolean;
        suggestion?: ItemRecognitionSuggestion | null;
        notice?: string;
        error?: string;
      };

      if (!json.suggestion) {
        pushToast({
          tone: 'info',
          title: 'Manual entry active',
          description: json.notice ?? json.error ?? 'AI recognition did not return suggestions.',
        });
        return;
      }

      const s = json.suggestion;
      const marked = new Set<string>();

      if (s.categorySlug) {
        const matchedCat = categories.find((c) => c.slug === s.categorySlug);
        if (matchedCat) {
          setCategoryId(matchedCat.id);
          const firstSub = subcategories.find((sc) => sc.category_id === matchedCat.id)?.id ?? '';
          setSubcategoryId(firstSub);
          marked.add('category');
        }
      }
      if (s.primaryColor) {
        setPrimaryColor(s.primaryColor);
        marked.add('primaryColor');
      }
      if (s.secondaryColor) {
        setSecondaryColor(s.secondaryColor);
        marked.add('secondaryColor');
      }
      if (s.pattern) {
        setPattern(s.pattern);
        marked.add('pattern');
      }
      if (s.occasions.length > 0) {
        setOccasions(s.occasions);
        marked.add('occasions');
      }

      setAiSuggestedFields(marked);
      pushToast({
        tone: 'success',
        title: 'AI suggestions applied',
        description: 'Review and edit any pre-filled fields before saving.',
      });
    } catch {
      pushToast({
        tone: 'info',
        title: 'AI unavailable',
        description: 'Continue entering details manually.',
      });
    } finally {
      setRecognizing(false);
    }
  }

  function setPendingPrimary(localId: string) {
    setPendingPhotos((prev) => prev.map((p) => ({ ...p, isPrimary: p.localId === localId })));
    setExistingPhotos((prev) => prev.map((p) => ({ ...p, is_primary: false })));
  }

  function movePendingPhoto(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= pendingPhotos.length) return;
    setPendingPhotos((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  function removePendingPhoto(localId: string) {
    setPendingPhotos((prev) => {
      const remaining = prev.filter((p) => p.localId !== localId);
      if (
        remaining.length > 0 &&
        !remaining.some((p) => p.isPrimary) &&
        !existingPhotos.some((p) => p.is_primary)
      ) {
        remaining[0] = { ...remaining[0], isPrimary: true };
      }
      return remaining;
    });
  }

  async function handleSetExistingPrimary(photoId: string) {
    if (!editingItem) return;
    const res = await fetch(`/api/wardrobe/items/${editingItem.id}/photos`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ primaryPhotoId: photoId }),
    });
    const json = (await res.json()) as { item?: WardrobeItem };
    if (res.ok && json.item) {
      setExistingPhotos(json.item.photos);
      onSaved(json.item, 'edit');
    }
  }

  async function handleMoveExistingPhoto(index: number, delta: -1 | 1) {
    if (!editingItem) return;
    const target = index + delta;
    if (target < 0 || target >= existingPhotos.length) return;

    const reordered = [...existingPhotos];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    setExistingPhotos(reordered);

    const res = await fetch(`/api/wardrobe/items/${editingItem.id}/photos`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ photoOrder: reordered.map((p) => p.id) }),
    });
    const json = (await res.json()) as { item?: WardrobeItem };
    if (res.ok && json.item) {
      setExistingPhotos(json.item.photos);
      onSaved(json.item, 'edit');
    }
  }

  async function handleDeleteExistingPhoto(photoId: string) {
    if (!editingItem) return;
    const res = await fetch(`/api/wardrobe/items/${editingItem.id}/photos/${photoId}`, {
      method: 'DELETE',
    });
    const json = (await res.json()) as { item?: WardrobeItem; error?: string };
    if (res.ok && json.item) {
      setExistingPhotos(json.item.photos);
      onSaved(json.item, 'edit');
      pushToast({ tone: 'info', title: 'Photo removed from storage' });
    } else {
      pushToast({ tone: 'error', title: json.error ?? 'Could not remove photo' });
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      pushToast({ tone: 'error', title: 'Item name is required' });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        category_id: categoryId,
        subcategory_id: subcategoryId,
        primary_color: primaryColor,
        secondary_color: secondaryColor || null,
        style,
        pattern,
        occasions,
        seasons,
        material: material.trim() || null,
        fit: fit || null,
        purchase_price:
          purchasePrice.trim() && Number(purchasePrice.trim()) > 0
            ? Number(purchasePrice.trim())
            : null,
        status,
        is_favorite: isFavorite,
      };

      const itemRes = await fetch(
        editingItem ? `/api/wardrobe/items/${editingItem.id}` : '/api/wardrobe/items',
        {
          method: editingItem ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );

      const itemJson = (await itemRes.json()) as { item?: WardrobeItem; error?: string };
      if (!itemRes.ok || !itemJson.item) {
        pushToast({
          tone: 'error',
          title: 'Could not save piece',
          description: itemJson.error,
        });
        return;
      }

      let latestItem = itemJson.item;

      for (const photo of pendingPhotos) {
        const fd = new FormData();
        fd.append('full', new File([photo.fullBlob], 'photo.webp', { type: photo.mimeType }));
        fd.append('thumb', new File([photo.thumbBlob], 'thumb.webp', { type: photo.mimeType }));
        fd.append('width', String(photo.width));
        fd.append('height', String(photo.height));
        fd.append('is_primary', String(photo.isPrimary));

        const uploadRes = await fetch(`/api/wardrobe/items/${latestItem.id}/photos`, {
          method: 'POST',
          body: fd,
        });
        const uploadJson = (await uploadRes.json()) as { item?: WardrobeItem; error?: string };
        if (!uploadRes.ok || !uploadJson.item) {
          pushToast({
            tone: 'error',
            title: 'Photo upload partial failure',
            description: uploadJson.error ?? 'Some photos could not be uploaded.',
          });
        } else {
          latestItem = uploadJson.item;
        }
      }

      pushToast({
        tone: 'success',
        title: editingItem ? `${latestItem.name} updated` : `${latestItem.name} added to My Vault`,
      });
      onSaved(latestItem, editingItem ? 'edit' : 'create');
      onClose();
    } catch {
      pushToast({ tone: 'error', title: 'Network error while saving piece' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingItem ? `Edit "${editingItem.name}"` : 'Add Wardrobe Piece'}
      description="Photographs are compressed client-side and stored privately under your profile."
      className="max-h-[90vh] max-w-2xl overflow-y-auto"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Photos Upload & Gallery Strip */}
        <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium tracking-[0.16em] text-[var(--text-secondary)] uppercase">
                Photographs ({existingPhotos.length + pendingPhotos.length}/{MAX_PHOTOS_PER_ITEM})
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                JPG, PNG, or WebP up to 10 MB. Local color detection runs automatically.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {pendingPhotos.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={!aiEnabled}
                  isLoading={recognizing}
                  onClick={handleRunAiRecognition}
                  title={
                    aiEnabled
                      ? 'Suggest category, colors, pattern, and occasions with AI'
                      : 'Unavailable: no server AI key is configured; manual entry stays active'
                  }
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-champagne)]" />
                  {aiEnabled ? 'Auto-tag with AI' : 'AI Unavailable'}
                </Button>
              ) : null}

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-champagne)] px-3.5 py-2 text-xs font-medium tracking-wider text-[var(--text-on-accent)] uppercase transition-colors hover:bg-[var(--accent-champagne-hover)]">
                <ImagePlus className="h-3.5 w-3.5" />
                <span>{processingPhotos ? 'Optimizing…' : 'Add Photos'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={processingPhotos}
                  onChange={handleFilesSelected}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {photoError ? (
            <p className="text-xs text-[var(--status-danger)]" role="alert">
              {photoError}
            </p>
          ) : null}

          {existingPhotos.length > 0 || pendingPhotos.length > 0 ? (
            <div className="grid grid-cols-3 gap-3 pt-1 sm:grid-cols-4">
              {existingPhotos.map((photo, idx) => (
                <div
                  key={photo.id}
                  className="relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.thumbnail_url ?? photo.signed_url ?? ''}
                    alt={`Uploaded view ${idx + 1}`}
                    className="aspect-[3/4] w-full object-cover"
                  />
                  {photo.is_primary ? (
                    <span className="absolute top-1.5 left-1.5 rounded-full bg-[var(--accent-champagne)] px-2 py-0.5 text-[9px] font-semibold tracking-wider text-[#0c0c0e] uppercase">
                      Primary
                    </span>
                  ) : null}
                  <div className="flex items-center justify-between gap-1 p-1.5">
                    <button
                      type="button"
                      onClick={() => void handleMoveExistingPhoto(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Move photo left"
                      className="cursor-pointer rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
                    >
                      <ArrowLeft className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSetExistingPrimary(photo.id)}
                      aria-label="Set as primary photo"
                      title="Set as primary"
                      className="cursor-pointer rounded p-1 text-[var(--accent-champagne)] hover:opacity-80"
                    >
                      <Star className={cn('h-3 w-3', photo.is_primary && 'fill-current')} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleMoveExistingPhoto(idx, 1)}
                      disabled={idx === existingPhotos.length - 1}
                      aria-label="Move photo right"
                      className="cursor-pointer rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteExistingPhoto(photo.id)}
                      aria-label="Remove photo"
                      className="cursor-pointer rounded p-1 text-[var(--status-danger)] hover:opacity-80"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}

              {pendingPhotos.map((photo, idx) => (
                <div
                  key={photo.localId}
                  className="relative overflow-hidden rounded-xl border border-[var(--border-strong)]/60 bg-[var(--bg-surface)]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.previewUrl}
                    alt={photo.fileName}
                    className="aspect-[3/4] w-full object-cover"
                  />
                  {photo.isPrimary ? (
                    <span className="absolute top-1.5 left-1.5 rounded-full bg-[var(--accent-champagne)] px-2 py-0.5 text-[9px] font-semibold tracking-wider text-[#0c0c0e] uppercase">
                      Primary
                    </span>
                  ) : null}
                  <div className="flex items-center justify-between gap-1 p-1.5">
                    <button
                      type="button"
                      onClick={() => movePendingPhoto(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Move photo left"
                      className="cursor-pointer rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
                    >
                      <ArrowLeft className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingPrimary(photo.localId)}
                      aria-label="Set as primary photo"
                      title="Set as primary"
                      className="cursor-pointer rounded p-1 text-[var(--accent-champagne)] hover:opacity-80"
                    >
                      <Star className={cn('h-3 w-3', photo.isPrimary && 'fill-current')} />
                    </button>
                    <button
                      type="button"
                      onClick={() => movePendingPhoto(idx, 1)}
                      disabled={idx === pendingPhotos.length - 1}
                      aria-label="Move photo right"
                      className="cursor-pointer rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removePendingPhoto(photo.localId)}
                      aria-label="Remove photo"
                      className="cursor-pointer rounded p-1 text-[var(--status-danger)] hover:opacity-80"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* Name */}
        <Input
          label="Piece Name"
          placeholder="e.g. Tailored Charcoal Wool Blazer"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          required
        />

        {/* Category & Subcategory */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                Category
              </label>
              {aiSuggestedFields.has('category') ? (
                <span className="rounded-full bg-[var(--accent-champagne-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-champagne)]">
                  AI suggestion
                </span>
              ) : null}
            </div>
            <select
              value={categoryId}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
              Subcategory
            </label>
            <select
              value={subcategoryId}
              onChange={(e) => setSubcategoryId(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
            >
              {availableSubcategories.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Colors */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                Primary Color
              </label>
              {aiSuggestedFields.has('primaryColor') ? (
                <span className="rounded-full bg-[var(--accent-champagne-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-champagne)]">
                  AI suggestion
                </span>
              ) : localColorDetected ? (
                <span className="rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                  Auto-detected
                </span>
              ) : null}
            </div>
            <select
              value={primaryColor}
              onChange={(e) => {
                setPrimaryColor(e.target.value);
                clearAiBadge('primaryColor');
                setLocalColorDetected(false);
              }}
              className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
            >
              {FASHION_COLORS.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                Secondary Color
              </label>
              {aiSuggestedFields.has('secondaryColor') ? (
                <span className="rounded-full bg-[var(--accent-champagne-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-champagne)]">
                  AI suggestion
                </span>
              ) : null}
            </div>
            <select
              value={secondaryColor}
              onChange={(e) => {
                setSecondaryColor(e.target.value);
                clearAiBadge('secondaryColor');
              }}
              className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
            >
              <option value="">None</option>
              {FASHION_COLORS.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Style, Pattern, Status */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
              Style
            </label>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
            >
              {STYLE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                Pattern
              </label>
              {aiSuggestedFields.has('pattern') ? (
                <span className="rounded-full bg-[var(--accent-champagne-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-champagne)]">
                  AI suggestion
                </span>
              ) : null}
            </div>
            <select
              value={pattern}
              onChange={(e) => {
                setPattern(e.target.value);
                clearAiBadge('pattern');
              }}
              className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
            >
              {PATTERN_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
              Availability
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ItemStatus)}
              className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
            >
              <option value="clean">Clean</option>
              <option value="worn">Worn</option>
              <option value="laundry">Laundry</option>
            </select>
          </div>
        </div>

        {/* Material, Fit & Optional Purchase Price */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            label="Material (Optional)"
            placeholder="e.g. Merino wool, Raw selvedge denim"
            value={material}
            onChange={(e) => setMaterial(e.target.value)}
            maxLength={60}
          />

          <div>
            <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
              Fit (Optional)
            </label>
            <select
              value={fit}
              onChange={(e) => setFit(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
            >
              <option value="">Not specified</option>
              {FIT_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Purchase Price (Optional)"
            type="number"
            min="0"
            step="0.01"
            placeholder="Used only for cost-per-wear"
            value={purchasePrice}
            onChange={(e) => setPurchasePrice(e.target.value)}
          />
        </div>

        {/* Occasions */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
              Suitable Occasions
            </span>
            {aiSuggestedFields.has('occasions') ? (
              <span className="rounded-full bg-[var(--accent-champagne-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-champagne)]">
                AI suggestion
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {OCCASION_OPTIONS.map((occ) => {
              const active = occasions.includes(occ);
              return (
                <button
                  key={occ}
                  type="button"
                  onClick={() => toggleArrayValue(occasions, occ, setOccasions, 'occasions')}
                  className={cn(
                    'cursor-pointer rounded-full border px-3 py-1.5 text-xs transition-colors',
                    active
                      ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                  )}
                >
                  {occ}
                </button>
              );
            })}
          </div>
        </div>

        {/* Seasons */}
        <div>
          <span className="mb-2 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
            Seasons
          </span>
          <div className="flex flex-wrap gap-2">
            {SEASON_OPTIONS.map((season) => {
              const active = seasons.includes(season);
              return (
                <button
                  key={season}
                  type="button"
                  onClick={() => toggleArrayValue(seasons, season, setSeasons)}
                  className={cn(
                    'cursor-pointer rounded-full border px-3 py-1.5 text-xs transition-colors',
                    active
                      ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                  )}
                >
                  {season}
                </button>
              );
            })}
          </div>
        </div>

        {/* Favorite */}
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={isFavorite}
            onChange={(e) => setIsFavorite(e.target.checked)}
            className="h-4 w-4 accent-[var(--accent-champagne)]"
          />
          Mark as a favorite wardrobe piece
        </label>

        <div className="flex justify-end gap-3 border-t border-[var(--border-subtle)] pt-4">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" isLoading={saving}>
            {editingItem ? 'Save Changes' : 'Add to Vault'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
