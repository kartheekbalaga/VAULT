'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Archive,
  BookmarkCheck,
  CalendarCheck,
  Columns2,
  Heart,
  RefreshCw,
  Repeat,
  Shirt,
  Shuffle,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Wand2,
} from 'lucide-react';
import { Button, Card, CardContent, Input, Modal, useToast } from '@/components/ui';
import type { TempUnit } from '@/features/profiles/types';
import type { WardrobeItem } from '@/features/wardrobe/types';
import {
  MOOD_OPTIONS,
  SLOT_LABELS,
  type OutfitHistoryRecord,
  type OutfitSlot,
  type SavedOutfit,
  type SavedOutfitItemSlot,
} from '@/features/outfits/types';
import { mapWardrobeItemToSlot } from '@/features/outfits/engine/slot-mapper';
import type {
  OutfitRecommendation,
  RecommendationResult,
  StylingPreferences,
} from '@/features/outfits/engine/types';
import { cn } from '@/lib/utils';
import { OutfitCompareModal } from './outfit-compare-modal';
import { OutfitRemixModal } from './outfit-remix-modal';
import { StylingQuestionnaire } from './styling-questionnaire';

interface OutfitStudioWorkspaceProps {
  profileName: string;
  tempUnit?: TempUnit;
  learningActive?: boolean;
  initialWardrobeItems: WardrobeItem[];
  initialSavedOutfits: SavedOutfit[];
  initialHistory: OutfitHistoryRecord[];
  initialRecommendationResult: RecommendationResult;
}

function getItemThumbnail(item: WardrobeItem | null): string | null {
  if (!item || item.photos.length === 0) return null;
  const primary = item.photos.find((p) => p.is_primary) ?? item.photos[0];
  return primary?.thumbnail_url ?? primary?.signed_url ?? null;
}

export function OutfitStudioWorkspace({
  profileName,
  tempUnit = 'C',
  learningActive = false,
  initialWardrobeItems,
  initialSavedOutfits,
  initialHistory,
  initialRecommendationResult,
}: OutfitStudioWorkspaceProps) {
  const { pushToast } = useToast();

  const [activeTab, setActiveTab] = useState<'studio' | 'saved'>('studio');
  const [preferences, setPreferences] = useState<StylingPreferences>({
    occasion: 'Office',
    priority: 'balanced',
    shuffleSeed: 0,
  });

  const [recommendations, setRecommendations] = useState<OutfitRecommendation[]>(
    initialRecommendationResult.recommendations,
  );
  const [missingHints, setMissingHints] = useState<string[]>(
    initialRecommendationResult.missingHints,
  );
  const [generating, setGenerating] = useState(false);

  const [savedOutfits, setSavedOutfits] = useState<SavedOutfit[]>(initialSavedOutfits);
  const [history, setHistory] = useState<OutfitHistoryRecord[]>(initialHistory);

  // Replace slot modal (works for both generated recommendations and saved outfits)
  const [replaceTarget, setReplaceTarget] = useState<
    | { mode: 'rec'; recId: string; slotIndex: number; slot: OutfitSlot; currentItemId: string }
    | { mode: 'saved'; outfitId: string; slotRow: SavedOutfitItemSlot }
    | null
  >(null);

  // Save outfit modal
  const [saveTarget, setSaveTarget] = useState<OutfitRecommendation | null>(null);
  const [saveName, setSaveName] = useState('');
  const [saveNotes, setSaveNotes] = useState('');
  const [savingOutfit, setSavingOutfit] = useState(false);

  // Feedback state per recommendation card
  const [feedbackGiven, setFeedbackGiven] = useState<Record<string, 'like' | 'reject'>>({});

  // Part 3B Remix & Compare inside Studio
  const [remixTarget, setRemixTarget] = useState<SavedOutfit | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareLeftId, setCompareLeftId] = useState<string | null>(null);

  const eligibleWardrobeItems = useMemo(
    () => initialWardrobeItems.filter((item) => !item.archived_at && item.status !== 'laundry'),
    [initialWardrobeItems],
  );

  const replacementCandidates = useMemo(() => {
    if (!replaceTarget) return [];
    const targetSlot =
      replaceTarget.mode === 'rec' ? replaceTarget.slot : replaceTarget.slotRow.slot;
    const sameSlot = eligibleWardrobeItems.filter(
      (item) => mapWardrobeItemToSlot(item) === targetSlot,
    );
    return sameSlot.length > 0 ? sameSlot : eligibleWardrobeItems;
  }, [replaceTarget, eligibleWardrobeItems]);

  async function runRecommendation(nextPrefs: StylingPreferences, toastMsg?: string) {
    setGenerating(true);
    try {
      const res = await fetch('/api/outfits/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferences: nextPrefs, limit: 5 }),
      });
      const json = (await res.json()) as RecommendationResult & { error?: string };
      if (!res.ok) {
        pushToast({ tone: 'error', title: json.error ?? 'Could not generate outfits' });
        return;
      }
      setRecommendations(json.recommendations);
      setMissingHints(json.missingHints);
      if (toastMsg) {
        pushToast({ tone: 'info', title: toastMsg });
      }
    } catch {
      pushToast({ tone: 'error', title: 'Network error generating outfits' });
    } finally {
      setGenerating(false);
    }
  }

  function handleShuffle() {
    const nextPrefs = {
      ...preferences,
      shuffleSeed: (preferences.shuffleSeed ?? 0) + 1,
    };
    setPreferences(nextPrefs);
    void runRecommendation(nextPrefs, 'Shuffled outfit combinations');
  }

  function handleAlternativeStyle() {
    const currentIdx = MOOD_OPTIONS.indexOf(
      (preferences.mood as (typeof MOOD_OPTIONS)[number]) ?? 'Minimal',
    );
    const nextMood = MOOD_OPTIONS[(currentIdx + 1) % MOOD_OPTIONS.length];
    const nextPrefs = {
      ...preferences,
      mood: nextMood,
      shuffleSeed: (preferences.shuffleSeed ?? 0) + 1,
    };
    setPreferences(nextPrefs);
    void runRecommendation(nextPrefs, `Explored ${nextMood} styling`);
  }

  async function handleFeedback(rec: OutfitRecommendation, type: 'like' | 'reject') {
    setFeedbackGiven((prev) => ({ ...prev, [rec.id]: type }));
    try {
      await fetch('/api/outfits/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          occasion: preferences.occasion ?? null,
          mood: preferences.mood ?? null,
          feedback_type: type,
          outfit_snapshot: {
            title: rec.title,
            slots: rec.slots.map((s) => ({ slot: s.slot, itemId: s.item.id, name: s.item.name })),
          },
          item_ids: rec.slots.map((s) => s.item.id),
        }),
      });
      pushToast({
        tone: 'info',
        title: type === 'like' ? 'Feedback noted (liked)' : 'Feedback noted (skipped)',
      });
    } catch {
      // Non-blocking feedback
    }
  }

  async function handleWornToday(params: {
    outfitId?: string | null;
    outfitName: string;
    itemIds: string[];
  }) {
    try {
      const res = await fetch('/api/outfits/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outfit_id: params.outfitId ?? null,
          outfit_name: params.outfitName,
          item_ids: params.itemIds,
        }),
      });
      const json = (await res.json()) as {
        historyEntry?: OutfitHistoryRecord;
        error?: string;
      };
      if (!res.ok || !json.historyEntry) {
        pushToast({ tone: 'error', title: json.error ?? 'Could not log wear history' });
        return;
      }
      setHistory((prev) => [json.historyEntry!, ...prev]);
      pushToast({
        tone: 'success',
        title: `Logged "${params.outfitName}" as worn today`,
        description: 'Future recommendations will apply a recently-worn cooldown.',
      });
    } catch {
      pushToast({ tone: 'error', title: 'Network error logging wear date' });
    }
  }

  async function handleSaveOutfit(e: FormEvent) {
    e.preventDefault();
    if (!saveTarget || !saveName.trim()) return;

    setSavingOutfit(true);
    try {
      const res = await fetch('/api/outfits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: saveName.trim(),
          occasion: preferences.occasion ?? null,
          mood: preferences.mood ?? saveTarget.styleTag,
          notes: saveNotes.trim() || null,
          slots: saveTarget.slots.map((s) => ({
            slot: s.slot,
            wardrobe_item_id: s.item.id,
          })),
        }),
      });
      const json = (await res.json()) as { outfit?: SavedOutfit; error?: string };
      if (!res.ok || !json.outfit) {
        pushToast({ tone: 'error', title: json.error ?? 'Could not save outfit' });
        return;
      }

      setSavedOutfits((prev) => [json.outfit!, ...prev]);
      setSaveTarget(null);
      setSaveName('');
      setSaveNotes('');
      pushToast({
        tone: 'success',
        title: `"${json.outfit.name}" saved`,
        description: 'Available anytime under Saved Outfits.',
      });
    } catch {
      pushToast({ tone: 'error', title: 'Failed to save outfit' });
    } finally {
      setSavingOutfit(false);
    }
  }

  async function handleConfirmReplaceSlot(newItem: WardrobeItem) {
    if (!replaceTarget) return;

    if (replaceTarget.mode === 'rec') {
      setRecommendations((prev) =>
        prev.map((rec) => {
          if (rec.id !== replaceTarget.recId) return rec;
          const nextSlots = rec.slots.map((s, idx) =>
            idx === replaceTarget.slotIndex ? { ...s, item: newItem } : s,
          );
          return { ...rec, slots: nextSlots };
        }),
      );
      setReplaceTarget(null);
      pushToast({ tone: 'info', title: `Replaced slot with ${newItem.name}` });
      return;
    }

    // Saved outfit slot replacement persisted to DB
    const res = await fetch(
      `/api/outfits/${replaceTarget.outfitId}/slots/${replaceTarget.slotRow.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wardrobe_item_id: newItem.id }),
      },
    );
    const json = (await res.json()) as { outfit?: SavedOutfit; error?: string };
    if (!res.ok || !json.outfit) {
      pushToast({ tone: 'error', title: json.error ?? 'Could not replace outfit item' });
      return;
    }

    setSavedOutfits((prev) => prev.map((o) => (o.id === json.outfit!.id ? json.outfit! : o)));
    setReplaceTarget(null);
    pushToast({ tone: 'success', title: `Updated slot with ${newItem.name}` });
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-[var(--border-subtle)] pb-8 md:flex-row md:items-end">
        <div>
          <p className="text-xs tracking-[0.24em] text-[var(--accent-champagne)] uppercase">
            {profileName}&rsquo;s Personal Stylist
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-medium tracking-tight text-[var(--text-primary)] sm:text-6xl">
            Outfit Studio
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Rules-based styling built strictly from your active wardrobe ·{' '}
            {eligibleWardrobeItems.length} available pieces
          </p>
          {learningActive ? (
            <p className="mt-1.5 text-xs text-[var(--accent-champagne)]">
              Personalized with your My Style weights ·{' '}
              <Link href="/style" className="underline hover:opacity-80">
                Adjust or turn off
              </Link>
            </p>
          ) : null}
        </div>

        <div className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className={cn(
              'cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium tracking-wider uppercase transition-colors',
              activeTab === 'studio'
                ? 'bg-[var(--accent-champagne)] text-[var(--text-on-accent)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            Stylist Studio
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('saved')}
            className={cn(
              'cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium tracking-wider uppercase transition-colors',
              activeTab === 'saved'
                ? 'bg-[var(--accent-champagne)] text-[var(--text-on-accent)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            Saved Outfits ({savedOutfits.length})
          </button>
        </div>
      </div>

      {activeTab === 'studio' ? (
        <div className="space-y-8">
          <StylingQuestionnaire
            preferences={preferences}
            eligibleItems={eligibleWardrobeItems}
            tempUnit={tempUnit}
            onChange={setPreferences}
            onGenerate={() => void runRecommendation(preferences)}
            generating={generating}
          />

          {/* Missing Hints for Small Wardrobes */}
          {missingHints.length > 0 ? (
            <div className="rounded-2xl border border-[var(--border-strong)]/60 bg-[var(--accent-champagne-soft)] p-5">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-champagne)]" />
                <div className="space-y-1 text-sm">
                  <p className="font-medium text-[var(--text-primary)]">
                    Wardrobe completeness tips
                  </p>
                  <ul className="list-disc space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
                    {missingHints.map((hint) => (
                      <li key={hint}>{hint}</li>
                    ))}
                  </ul>
                  <Link
                    href="/vault"
                    className="mt-2 inline-block text-xs font-medium tracking-wider text-[var(--accent-champagne)] uppercase hover:underline"
                  >
                    Open My Vault to add pieces →
                  </Link>
                </div>
              </div>
            </div>
          ) : null}

          {/* Recommendation Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-3xl font-medium">
                Curated Suggestions ({recommendations.length})
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Scored by color harmony, pairing rules, occasion, season, and recent wear history.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={handleShuffle} isLoading={generating}>
                <Shuffle className="h-3.5 w-3.5" />
                Shuffle
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleAlternativeStyle}
                isLoading={generating}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Alternative Style
              </Button>
            </div>
          </div>

          {/* Ranked Outfit Cards */}
          {recommendations.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center">
                <Sparkles className="mx-auto h-8 w-8 text-[var(--accent-champagne)]" />
                <h3 className="font-editorial mt-4 text-2xl font-medium">
                  Not enough eligible pieces yet
                </h3>
                <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-secondary)]">
                  Add clean clothing and footwear to My Vault, or relax your avoid-color/must-wear
                  filters above.
                </p>
                <Link href="/vault" className="mt-5 inline-block">
                  <Button variant="secondary">Go to My Vault</Button>
                </Link>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {recommendations.map((rec, idx) => {
                const fb = feedbackGiven[rec.id];
                return (
                  <motion.div
                    key={rec.id}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.35,
                      delay: Math.min(idx * 0.05, 0.25),
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="flex flex-col justify-between rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
                    style={{ boxShadow: 'var(--shadow-editorial)' }}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="inline-block rounded-full border border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] px-2.5 py-0.5 text-[10px] tracking-[0.16em] text-[var(--accent-champagne)] uppercase">
                            Look #{idx + 1} · {rec.styleTag}
                          </span>
                          <h3 className="font-editorial mt-2 text-2xl font-medium text-[var(--text-primary)]">
                            {rec.title}
                          </h3>
                        </div>
                        <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
                          Score {rec.score}
                        </span>
                      </div>

                      {/* Slots Visual Row */}
                      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {rec.slots.map((s, slotIndex) => {
                          const thumb = getItemThumbnail(s.item);
                          return (
                            <div
                              key={`${rec.id}-${s.slot}-${s.item.id}`}
                              className="group relative flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                            >
                              <div className="relative aspect-[3/4] w-full bg-[var(--bg-subtle)]">
                                {thumb ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={thumb}
                                    alt={s.item.name}
                                    loading="lazy"
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-[var(--accent-champagne)]">
                                    <Shirt className="h-6 w-6" />
                                  </div>
                                )}
                                <span className="absolute top-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-[9px] tracking-wider text-[#f5f0e8] uppercase">
                                  {SLOT_LABELS[s.slot]}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReplaceTarget({
                                      mode: 'rec',
                                      recId: rec.id,
                                      slotIndex,
                                      slot: s.slot,
                                      currentItemId: s.item.id,
                                    })
                                  }
                                  title={`Replace ${SLOT_LABELS[s.slot]}`}
                                  aria-label={`Replace ${s.item.name}`}
                                  className="absolute right-2 bottom-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-black/70 text-[#f5f0e8] transition-transform hover:scale-105"
                                >
                                  <Repeat className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <div className="p-2.5">
                                <p className="line-clamp-1 text-xs font-medium text-[var(--text-primary)]">
                                  {s.item.name}
                                </p>
                                <p className="text-[11px] text-[var(--text-muted)]">
                                  {s.item.primary_color}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Why this works */}
                      <div className="mt-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5">
                        <p className="text-[10px] tracking-[0.18em] text-[var(--accent-champagne)] uppercase">
                          Why this works
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {rec.reasons.join(' · ')}
                        </p>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleFeedback(rec, 'like')}
                          aria-label="Like suggestion"
                          className={cn(
                            'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs transition-colors',
                            fb === 'like'
                              ? 'border-[var(--status-success)] bg-[var(--status-success-soft)] text-[var(--status-success)]'
                              : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                          )}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                          Like
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleFeedback(rec, 'reject')}
                          aria-label="Reject suggestion"
                          className={cn(
                            'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs transition-colors',
                            fb === 'reject'
                              ? 'border-[var(--status-danger)] bg-[var(--status-danger-soft)] text-[var(--status-danger)]'
                              : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                          )}
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                          Skip
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            void handleWornToday({
                              outfitName: rec.title,
                              itemIds: rec.slots.map((s) => s.item.id),
                            })
                          }
                        >
                          <CalendarCheck className="h-3.5 w-3.5" />
                          Worn Today
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => {
                            setSaveTarget(rec);
                            setSaveName(rec.title);
                            setSaveNotes('');
                          }}
                        >
                          <BookmarkCheck className="h-3.5 w-3.5" />
                          Save Outfit
                        </Button>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Saved Outfits + Safe Slot Health + Wear History */
        <div className="space-y-8">
          {savedOutfits.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center">
                <BookmarkCheck className="mx-auto h-8 w-8 text-[var(--accent-champagne)]" />
                <h2 className="font-editorial mt-4 text-2xl font-medium">No saved outfits yet</h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-secondary)]">
                  Generate an outfit in Stylist Studio and click &ldquo;Save Outfit&rdquo; to build
                  your permanent look library.
                </p>
                <Button className="mt-5" onClick={() => setActiveTab('studio')}>
                  Open Stylist Studio
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {savedOutfits.map((outfit) => (
                <Card key={outfit.id} className="p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] tracking-[0.2em] text-[var(--accent-champagne)] uppercase">
                        {[outfit.occasion, outfit.mood].filter(Boolean).join(' · ') || 'Saved Look'}
                      </p>
                      <h3 className="font-editorial mt-1 text-2xl font-medium">{outfit.name}</h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const nextFav = !outfit.is_favorite;
                          setSavedOutfits((prev) =>
                            prev.map((o) =>
                              o.id === outfit.id ? { ...o, is_favorite: nextFav } : o,
                            ),
                          );
                          await fetch(`/api/outfits/${outfit.id}/favorite`, {
                            method: nextFav ? 'POST' : 'DELETE',
                          });
                        }}
                        aria-label={
                          outfit.is_favorite
                            ? `Unfavorite ${outfit.name}`
                            : `Favorite ${outfit.name}`
                        }
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]"
                      >
                        <Heart
                          className={cn(
                            'h-4 w-4',
                            outfit.is_favorite
                              ? 'fill-[var(--accent-champagne)] text-[var(--accent-champagne)]'
                              : 'text-[var(--text-secondary)]',
                          )}
                        />
                      </button>
                      <Button size="sm" onClick={() => setRemixTarget(outfit)}>
                        <Wand2 className="h-3.5 w-3.5" />
                        Remix
                      </Button>
                      <Link href={`/try-on?outfit=${outfit.id}`}>
                        <Button size="sm" variant="secondary">
                          <Sparkles className="h-3.5 w-3.5" />
                          Try On
                        </Button>
                      </Link>
                      {savedOutfits.length >= 2 ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setCompareLeftId(outfit.id);
                            setCompareOpen(true);
                          }}
                        >
                          <Columns2 className="h-3.5 w-3.5" />
                          Compare
                        </Button>
                      ) : null}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          void handleWornToday({
                            outfitId: outfit.id,
                            outfitName: outfit.name,
                            itemIds: outfit.items
                              .map((s) => s.wardrobe_item_id)
                              .filter((id): id is string => Boolean(id)),
                          })
                        }
                      >
                        <CalendarCheck className="h-3.5 w-3.5" />
                        Worn Today
                      </Button>
                    </div>
                  </div>

                  {outfit.notes ? (
                    <p className="mt-2 text-xs text-[var(--text-secondary)]">{outfit.notes}</p>
                  ) : null}

                  <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {outfit.items.map((slotRow) => {
                      const thumb = getItemThumbnail(slotRow.item);
                      const displayName =
                        slotRow.item?.name ?? slotRow.item_snapshot.name ?? 'Removed piece';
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
                                alt={displayName}
                                loading="lazy"
                                className={cn(
                                  'h-full w-full object-cover',
                                  (isArchived || isMissing) && 'opacity-50',
                                )}
                              />
                            ) : (
                              <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-3 text-center">
                                {isMissing ? (
                                  <AlertTriangle className="h-6 w-6 text-[var(--status-danger)]" />
                                ) : (
                                  <Archive className="h-6 w-6 text-[var(--accent-champagne)]" />
                                )}
                                <span className="text-[10px] tracking-wider text-[var(--text-muted)] uppercase">
                                  {isMissing ? 'Item deleted' : 'No photo'}
                                </span>
                              </div>
                            )}

                            <span className="absolute top-2 left-2 rounded-full bg-black/75 px-2 py-0.5 text-[9px] tracking-wider text-[#f5f0e8] uppercase">
                              {SLOT_LABELS[slotRow.slot]}
                            </span>

                            {isArchived ? (
                              <span className="absolute top-2 right-2 rounded-full bg-[var(--accent-champagne)] px-2 py-0.5 text-[9px] font-semibold tracking-wider text-[#0c0c0e] uppercase">
                                Archived
                              </span>
                            ) : null}

                            {isMissing ? (
                              <span className="absolute top-2 right-2 rounded-full bg-[var(--status-danger)] px-2 py-0.5 text-[9px] font-semibold tracking-wider text-white uppercase">
                                Missing
                              </span>
                            ) : null}
                          </div>

                          <div className="flex flex-1 flex-col justify-between gap-2 p-2.5">
                            <div>
                              <p className="line-clamp-1 text-xs font-medium text-[var(--text-primary)]">
                                {displayName}
                              </p>
                              <p className="text-[11px] text-[var(--text-muted)]">
                                {isMissing
                                  ? 'Deleted from vault'
                                  : isArchived
                                    ? 'Archived in vault'
                                    : slotRow.item?.primary_color}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setReplaceTarget({
                                  mode: 'saved',
                                  outfitId: outfit.id,
                                  slotRow,
                                })
                              }
                              className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[10px] font-medium tracking-wider text-[var(--text-primary)] uppercase transition-colors hover:border-[var(--border-strong)]"
                            >
                              Replace Item
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              ))}
            </div>
          )}

          {/* Recent Wear History */}
          {history.length > 0 ? (
            <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
              <h3 className="font-editorial text-2xl font-medium">Recent Wear History</h3>
              <div className="mt-4 divide-y divide-[var(--border-subtle)]">
                {history.slice(0, 8).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                  >
                    <span className="font-medium text-[var(--text-primary)]">
                      {entry.outfit_name}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">{entry.worn_date}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Save Outfit Modal */}
      <Modal
        open={Boolean(saveTarget)}
        onClose={() => setSaveTarget(null)}
        title="Save Outfit"
        description="Save this combination to your permanent database-backed outfit library."
      >
        <form onSubmit={handleSaveOutfit} className="space-y-4">
          <Input
            label="Outfit Name"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            maxLength={120}
            required
          />
          <Input
            label="Notes (Optional)"
            placeholder="e.g. Great for client meetings or cool evenings"
            value={saveNotes}
            onChange={(e) => setSaveNotes(e.target.value)}
            maxLength={500}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setSaveTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={savingOutfit}>
              Save Outfit
            </Button>
          </div>
        </form>
      </Modal>

      {/* Replace Individual Item Modal */}
      <Modal
        open={Boolean(replaceTarget)}
        onClose={() => setReplaceTarget(null)}
        title="Replace Outfit Item"
        description="Choose an active piece from your own wardrobe for this slot."
        className="max-h-[85vh] max-w-xl overflow-y-auto"
      >
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {replacementCandidates.map((cand) => (
            <button
              key={cand.id}
              type="button"
              onClick={() => void handleConfirmReplaceSlot(cand)}
              className="flex cursor-pointer items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-left transition-colors hover:border-[var(--border-strong)]"
            >
              <div className="h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-[var(--bg-subtle)]">
                {getItemThumbnail(cand) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={getItemThumbnail(cand)!}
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
                <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                  {cand.name}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {cand.subcategory_name} · {cand.primary_color}
                </p>
              </div>
            </button>
          ))}
        </div>
      </Modal>

      <OutfitRemixModal
        outfit={remixTarget}
        wardrobeItems={initialWardrobeItems}
        onClose={() => setRemixTarget(null)}
        onVariationCreated={(variation) => {
          setSavedOutfits((prev) => [variation, ...prev]);
        }}
        onOriginalOverwritten={(updated) => {
          setSavedOutfits((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
        }}
      />

      <OutfitCompareModal
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        outfits={savedOutfits}
        initialLeftId={compareLeftId}
      />
    </div>
  );
}
