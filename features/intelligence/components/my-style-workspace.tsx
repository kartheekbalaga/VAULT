'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Download,
  RefreshCw,
  RotateCcw,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import { Button, Card, CardContent, Modal, useToast } from '@/components/ui';
import type { ComfortBias, LearnedStyleProfile, WeightMap } from '@/features/intelligence/types';
import type { WardrobeItem } from '@/features/wardrobe/types';
import { cn } from '@/lib/utils';

interface MyStyleWorkspaceProps {
  profileName: string;
  initialPreferences: LearnedStyleProfile;
  initialStored: boolean;
  items: WardrobeItem[];
}

export function MyStyleWorkspace({
  profileName,
  initialPreferences,
  initialStored,
  items,
}: MyStyleWorkspaceProps) {
  const { pushToast } = useToast();
  const [prefs, setPrefs] = useState<LearnedStyleProfile>(initialPreferences);
  const [stored, setStored] = useState<boolean>(initialStored);
  const [saving, setSaving] = useState(false);
  const [recomputing, setRecomputing] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const sliderSaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (sliderSaveTimerRef.current !== null) {
        window.clearTimeout(sliderSaveTimerRef.current);
      }
    };
  }, []);

  const itemsById = new Map(items.map((item) => [item.id, item]));

  async function patchPrefs(patch: Record<string, unknown>, toastTitle?: string) {
    setSaving(true);
    try {
      const res = await fetch('/api/style', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const json = (await res.json()) as {
        stored?: boolean;
        preferences?: LearnedStyleProfile;
        error?: string;
      };
      if (!res.ok || !json.preferences) {
        pushToast({ tone: 'error', title: json.error ?? 'Could not save style settings' });
        return;
      }
      setPrefs(json.preferences);
      setStored(Boolean(json.stored));
      if (toastTitle) pushToast({ tone: 'success', title: toastTitle });
    } catch {
      pushToast({ tone: 'error', title: 'Network error updating preferences' });
    } finally {
      setSaving(false);
    }
  }

  async function handleRecompute() {
    setRecomputing(true);
    try {
      const res = await fetch('/api/style/recompute', { method: 'POST' });
      const json = (await res.json()) as {
        stored?: boolean;
        preferences?: LearnedStyleProfile;
        error?: string;
      };
      if (!res.ok || !json.preferences) {
        pushToast({ tone: 'error', title: json.error ?? 'Failed to recompute signals' });
        return;
      }
      setPrefs(json.preferences);
      setStored(Boolean(json.stored));
      pushToast({
        tone: 'success',
        title: 'Style signals updated',
        description: 'Computed from your saved favorites, wear history, and feedback.',
      });
    } catch {
      pushToast({ tone: 'error', title: 'Network error recomputing style signals' });
    } finally {
      setRecomputing(false);
    }
  }

  async function handleDeleteAll() {
    setSaving(true);
    try {
      const res = await fetch('/api/style', { method: 'DELETE' });
      const json = (await res.json()) as {
        deleted?: boolean;
        preferences?: LearnedStyleProfile;
        error?: string;
      };
      if (!res.ok || !json.preferences) {
        pushToast({ tone: 'error', title: json.error ?? 'Could not delete style data' });
        return;
      }
      setPrefs(json.preferences);
      setStored(false);
      setConfirmDeleteOpen(false);
      pushToast({ tone: 'info', title: 'Learned style data deleted from database' });
    } catch {
      pushToast({ tone: 'error', title: 'Network error deleting style data' });
    } finally {
      setSaving(false);
    }
  }

  function handleRemoveWeightKey(
    field: 'color_weights' | 'style_weights' | 'item_weights' | 'accessory_weights',
    keyToRemove: string,
  ) {
    const nextMap: WeightMap = { ...prefs[field] };
    delete nextMap[keyToRemove];
    void patchPrefs({ [field]: nextMap }, `Removed ${field.replace('_weights', '')} preference`);
  }

  function handleRemovePair(itemAId: string, itemBId: string) {
    const nextPairs = prefs.combination_pairs.filter(
      (p) => !(p.itemAId === itemAId && p.itemBId === itemBId),
    );
    void patchPrefs({ combination_pairs: nextPairs }, 'Combination pair removed');
  }

  function handleExportJson() {
    const payload = JSON.stringify(prefs, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vault-style-preferences-${profileName.toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ tone: 'success', title: 'Exported style preferences JSON' });
  }

  const colorEntries = Object.entries(prefs.color_weights);
  const styleEntries = Object.entries(prefs.style_weights);
  const itemEntries = Object.entries(prefs.item_weights);
  const accessoryEntries = Object.entries(prefs.accessory_weights);

  const hasAnyWeights =
    colorEntries.length > 0 ||
    styleEntries.length > 0 ||
    itemEntries.length > 0 ||
    accessoryEntries.length > 0 ||
    prefs.combination_pairs.length > 0;

  return (
    <div className="space-y-8 pb-10">
      {/* Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-[var(--border-subtle)] pb-8 md:flex-row md:items-end">
        <div>
          <p className="text-xs tracking-[0.24em] text-[var(--accent-champagne)] uppercase">
            {profileName}&rsquo;s Transparent Taste Profile
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-medium tracking-tight text-[var(--text-primary)] sm:text-6xl">
            My Style
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--text-secondary)]">
            Deterministic preference weights counted from your favorited pieces, saved outfits,
            worn history, and recommendation likes/rejects. Not an AI model — every signal is
            editable or removable here.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            isLoading={recomputing}
            onClick={() => void handleRecompute()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh from History
          </Button>
          <Link href="/studio">
            <Button size="sm">
              Open Outfit Studio
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Control Panel */}
      <Card>
        <CardContent className="grid gap-6 p-6 md:grid-cols-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium tracking-[0.16em] text-[var(--text-secondary)] uppercase">
                Personal Learning
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.learning_enabled}
                disabled={saving}
                onClick={() =>
                  void patchPrefs(
                    { learning_enabled: !prefs.learning_enabled },
                    !prefs.learning_enabled
                      ? 'Personal style weights enabled'
                      : 'Personal style weights paused',
                  )
                }
                className={cn(
                  'inline-flex cursor-pointer items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  prefs.learning_enabled
                    ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne)] text-[var(--text-on-accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
                )}
              >
                {prefs.learning_enabled ? 'On' : 'Off'}
              </button>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              When Off, Outfit Studio ignores learned weights and ranks strictly by your current
              questionnaire answers and wardrobe rules.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="influence-slider"
                className="flex items-center gap-1.5 text-xs font-medium tracking-[0.16em] text-[var(--text-secondary)] uppercase"
              >
                <Sliders className="h-3.5 w-3.5 text-[var(--accent-champagne)]" />
                Influence Weight
              </label>
              <span className="text-xs font-semibold text-[var(--accent-champagne)]">
                {Math.round(prefs.influence_weight * 100)}%
              </span>
            </div>
            <input
              id="influence-slider"
              type="range"
              min={0}
              max={1.5}
              step={0.1}
              value={prefs.influence_weight}
              onChange={(e) => {
                const val = Number(e.target.value);
                setPrefs((prev) => ({ ...prev, influence_weight: val }));
                if (sliderSaveTimerRef.current !== null) {
                  window.clearTimeout(sliderSaveTimerRef.current);
                }
                sliderSaveTimerRef.current = window.setTimeout(() => {
                  void patchPrefs({ influence_weight: val });
                }, 350);
              }}
              className="w-full accent-[var(--accent-champagne)]"
            />
            <p className="text-xs text-[var(--text-muted)]">
              Slide to 0% for neutral rules or higher to prioritize familiar favorites.
            </p>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium tracking-[0.16em] text-[var(--text-secondary)] uppercase">
              Silhouette Preference
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(['comfort', 'balanced', 'appearance'] as ComfortBias[]).map((bias) => (
                <button
                  key={bias}
                  type="button"
                  disabled={saving}
                  onClick={() => void patchPrefs({ comfort_bias: bias }, 'Bias updated')}
                  className={cn(
                    'cursor-pointer rounded-xl border px-2.5 py-2 text-xs font-medium capitalize transition-colors',
                    prefs.comfort_bias === bias
                      ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
                  )}
                >
                  {bias}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Database status: {stored ? 'Saved in profile' : 'Default (no saved weights)'}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Weight Sections */}
      {!hasAnyWeights ? (
        <Card>
          <CardContent className="p-8 text-center">
            <h2 className="font-editorial text-2xl font-medium text-[var(--text-primary)]">
              No learned preferences recorded yet
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-[var(--text-secondary)]">
              Favorite items or outfits, log worn looks, or click &ldquo;Refresh from History&rdquo;
              above to compute your color, aesthetic, and pairing weights.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {/* Colors */}
          <Card>
            <CardContent className="space-y-4 p-6">
              <div>
                <h2 className="font-editorial text-2xl font-medium">Color Preferences</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Positive weights gently boost matching hues in Outfit Studio.
                </p>
              </div>
              {colorEntries.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No color signals stored.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {colorEntries.map(([color, weight]) => (
                    <span
                      key={color}
                      className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs"
                    >
                      <span className="font-medium text-[var(--text-primary)]">{color}</span>
                      <span
                        className={cn(
                          'text-[11px] font-semibold',
                          weight >= 0
                            ? 'text-[var(--accent-champagne)]'
                            : 'text-[var(--status-danger)]',
                        )}
                      >
                        {weight > 0 ? `+${weight}` : weight}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove color weight ${color}`}
                        onClick={() => handleRemoveWeightKey('color_weights', color)}
                        className="cursor-pointer rounded-full p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Styles */}
          <Card>
            <CardContent className="space-y-4 p-6">
              <div>
                <h2 className="font-editorial text-2xl font-medium">Style & Mood Weights</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Counted from your saved looks and item aesthetic tags.
                </p>
              </div>
              {styleEntries.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No style weights stored.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {styleEntries.map(([style, weight]) => (
                    <span
                      key={style}
                      className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs"
                    >
                      <span className="font-medium text-[var(--text-primary)]">{style}</span>
                      <span
                        className={cn(
                          'text-[11px] font-semibold',
                          weight >= 0
                            ? 'text-[var(--accent-champagne)]'
                            : 'text-[var(--status-danger)]',
                        )}
                      >
                        {weight > 0 ? `+${weight}` : weight}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove style weight ${style}`}
                        onClick={() => handleRemoveWeightKey('style_weights', style)}
                        className="cursor-pointer rounded-full p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Frequently Used Items & Accessories */}
          <Card>
            <CardContent className="space-y-4 p-6">
              <div>
                <h2 className="font-editorial text-2xl font-medium">Frequent Pieces & Accents</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Pieces frequently worn, favorited, or upvoted.
                </p>
              </div>
              {itemEntries.length === 0 && accessoryEntries.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No piece signals stored.</p>
              ) : (
                <div className="space-y-2">
                  {itemEntries.slice(0, 12).map(([itemId, weight]) => {
                    const item = itemsById.get(itemId);
                    return (
                      <div
                        key={itemId}
                        className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
                      >
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {item ? `${item.name} (${item.category_name})` : `Piece ${itemId.slice(0, 8)}`}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[var(--accent-champagne)]">
                            {weight > 0 ? `+${weight}` : weight}
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove piece weight ${item?.name ?? itemId}`}
                            onClick={() => handleRemoveWeightKey('item_weights', itemId)}
                            className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Combination Pairs */}
          <Card>
            <CardContent className="space-y-4 p-6">
              <div>
                <h2 className="font-editorial text-2xl font-medium">Favorite Combinations</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Item pairs worn or saved together cleanly.
                </p>
              </div>
              {prefs.combination_pairs.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No pair signals stored.</p>
              ) : (
                <div className="space-y-2">
                  {prefs.combination_pairs.slice(0, 10).map((pair) => {
                    const itemA = itemsById.get(pair.itemAId);
                    const itemB = itemsById.get(pair.itemBId);
                    return (
                      <div
                        key={`${pair.itemAId}-${pair.itemBId}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
                      >
                        <span className="truncate text-[var(--text-primary)]">
                          {itemA?.name ?? pair.itemAId.slice(0, 6)} +{' '}
                          {itemB?.name ?? pair.itemBId.slice(0, 6)}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[var(--accent-champagne)]">
                            {pair.weight > 0 ? `+${pair.weight}` : pair.weight}
                          </span>
                          <button
                            type="button"
                            aria-label="Remove combination pair"
                            onClick={() => handleRemovePair(pair.itemAId, pair.itemBId)}
                            className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Privacy & Data Control Footer */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="space-y-1">
            <p className="text-xs font-medium tracking-[0.16em] text-[var(--text-secondary)] uppercase">
              Data Ownership & Reset
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Export your learned data, clear weights back to default, or permanently delete the
              learned record from the database.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button type="button" variant="secondary" size="sm" onClick={handleExportJson}>
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={saving}
              onClick={() => void patchPrefs({ action: 'reset' }, 'Style weights reset to default')}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Weights
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={saving || !stored}
              onClick={() => setConfirmDeleteOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Learned Data
            </Button>
          </div>
        </CardContent>
      </Card>

      <Modal
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title="Delete Learned Style Data?"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            This permanently deletes {profileName}&rsquo;s learned weights row from the database. Your
            wardrobe items, saved outfits, and wear history are untouched.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setConfirmDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" isLoading={saving} onClick={() => void handleDeleteAll()}>
              Delete Permanently
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
