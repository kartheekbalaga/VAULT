'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Plus,
  Trash2,
} from 'lucide-react';
import { Button, Card, CardContent, Input, useToast } from '@/components/ui';
import { detectRepetitionWarnings } from '@/features/intelligence/calendar';
import type { OutfitCalendarEntry, RepetitionWarning } from '@/features/intelligence/types';
import type { OutfitHistoryRecord, SavedOutfit } from '@/features/outfits/types';
import { OCCASION_OPTIONS } from '@/features/wardrobe/constants';
import type { WardrobeItem } from '@/features/wardrobe/types';

interface CalendarWorkspaceProps {
  profileName: string;
  initialEntries: OutfitCalendarEntry[];
  initialHistory: OutfitHistoryRecord[];
  savedOutfits: SavedOutfit[];
  items: WardrobeItem[];
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function CalendarWorkspace({
  profileName,
  initialEntries,
  initialHistory,
  savedOutfits,
  items,
}: CalendarWorkspaceProps) {
  const { pushToast } = useToast();
  const [entries, setEntries] = useState<OutfitCalendarEntry[]>(initialEntries);
  const [plannedDate, setPlannedDate] = useState(todayIso());
  const [selectedOutfitId, setSelectedOutfitId] = useState(savedOutfits[0]?.id ?? '');
  const [customName, setCustomName] = useState('');
  const [occasion, setOccasion] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedOutfit = useMemo(
    () => savedOutfits.find((o) => o.id === selectedOutfitId) ?? null,
    [savedOutfits, selectedOutfitId],
  );

  const selectedItemIds = useMemo(() => {
    if (!selectedOutfit) return [];
    return selectedOutfit.items
      .map((s) => s.wardrobe_item_id)
      .filter((id): id is string => Boolean(id));
  }, [selectedOutfit]);

  const liveWarnings: RepetitionWarning[] = useMemo(() => {
    if (!plannedDate) return [];
    return detectRepetitionWarnings({
      targetDate: plannedDate,
      itemIds: selectedItemIds,
      outfitId: selectedOutfit?.id ?? null,
      wearHistory: initialHistory,
      calendarEntries: entries,
      items,
    });
  }, [plannedDate, selectedItemIds, selectedOutfit, initialHistory, entries, items]);

  async function handlePlanSubmit(e: FormEvent) {
    e.preventDefault();
    const effectiveName = customName.trim() || selectedOutfit?.name || '';
    if (!effectiveName) {
      pushToast({
        tone: 'error',
        title: 'Choose a saved outfit or enter a look name',
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/calendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planned_date: plannedDate,
          outfit_id: selectedOutfit?.id ?? null,
          outfit_name: effectiveName,
          item_ids: selectedItemIds,
          occasion: occasion.trim() || selectedOutfit?.occasion || null,
          notes: notes.trim() || null,
        }),
      });
      const json = (await res.json()) as {
        entry?: OutfitCalendarEntry;
        warnings?: RepetitionWarning[];
        error?: string;
      };
      if (!res.ok || !json.entry) {
        pushToast({ tone: 'error', title: json.error ?? 'Could not schedule outfit' });
        return;
      }

      setEntries((prev) =>
        [...prev, json.entry!].sort((a, b) => a.planned_date.localeCompare(b.planned_date)),
      );
      setCustomName('');
      setNotes('');
      pushToast({
        tone: json.warnings && json.warnings.length > 0 ? 'info' : 'success',
        title: `Planned "${json.entry.outfit_name}" for ${json.entry.planned_date}`,
        description:
          json.warnings && json.warnings.length > 0
            ? `${json.warnings.length} repetition notice(s) detected.`
            : undefined,
      });
    } catch {
      pushToast({ tone: 'error', title: 'Network error planning outfit' });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteEntry(id: string) {
    try {
      const res = await fetch(`/api/calendar/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        pushToast({ tone: 'error', title: 'Could not remove scheduled entry' });
        return;
      }
      setEntries((prev) => prev.filter((entry) => entry.id !== id));
      pushToast({ tone: 'info', title: 'Removed from calendar' });
    } catch {
      pushToast({ tone: 'error', title: 'Network error removing entry' });
    }
  }

  return (
    <div className="space-y-8 pb-10">
      {/* Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-[var(--border-subtle)] pb-8 md:flex-row md:items-end">
        <div>
          <p className="text-xs tracking-[0.24em] text-[var(--accent-champagne)] uppercase">
            {profileName}&rsquo;s Look Schedule
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-medium tracking-tight text-[var(--text-primary)] sm:text-6xl">
            Outfit Calendar
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--text-secondary)]">
            Schedule saved looks onto upcoming dates, review what you wore by date, and catch
            back-to-back piece repetitions before dressing.
          </p>
        </div>

        <Link href="/studio">
          <Button variant="secondary" size="sm">
            Build New Outfit in Studio
          </Button>
        </Link>
      </div>

      {/* Plan Form */}
      <Card>
        <CardContent className="p-6">
          <form onSubmit={handlePlanSubmit} className="space-y-5">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[var(--accent-champagne)]" />
              <h2 className="font-editorial text-2xl font-medium">Schedule an Outfit</h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Date"
                type="date"
                value={plannedDate}
                onChange={(e) => setPlannedDate(e.target.value)}
                required
              />

              <div>
                <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                  Saved Outfit
                </label>
                <select
                  aria-label="Choose saved outfit"
                  value={selectedOutfitId}
                  onChange={(e) => setSelectedOutfitId(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                >
                  <option value="">Custom look name</option>
                  {savedOutfits.map((outfit) => (
                    <option key={outfit.id} value={outfit.id}>
                      {outfit.name}
                    </option>
                  ))}
                </select>
              </div>

              <Input
                label="Custom Name (Optional)"
                placeholder={selectedOutfit?.name ?? 'e.g. Friday Presentation'}
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                maxLength={120}
              />

              <div>
                <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                  Occasion
                </label>
                <select
                  aria-label="Planned occasion"
                  value={occasion}
                  onChange={(e) => setOccasion(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                >
                  <option value="">Auto / None</option>
                  {OCCASION_OPTIONS.map((occ) => (
                    <option key={occ} value={occ}>
                      {occ}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live Repetition Check */}
            {liveWarnings.length > 0 ? (
              <div
                role="alert"
                className="space-y-2 rounded-2xl border border-[var(--status-warning)]/40 bg-[var(--accent-champagne-soft)] p-4"
              >
                <p className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[var(--accent-champagne)] uppercase">
                  <AlertTriangle className="h-4 w-4" />
                  Repetition Warning (Within ±3 Days)
                </p>
                <ul className="list-disc space-y-1 pl-5 text-xs text-[var(--text-primary)]">
                  {liveWarnings.map((w, idx) => (
                    <li key={`${w.date}-${idx}`}>{w.message}</li>
                  ))}
                </ul>
              </div>
            ) : selectedOutfitId ? (
              <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-champagne)]" />
                No repetitions detected within 3 days of {plannedDate}.
              </p>
            ) : null}

            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="min-w-[220px] flex-1">
                <Input
                  label="Notes (Optional)"
                  placeholder="Carry umbrella, steam shirt night before..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={300}
                />
              </div>
              <Button type="submit" isLoading={saving}>
                <Plus className="h-4 w-4" />
                Add to Calendar
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Planned + Worn Columns */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-4 p-6">
            <h2 className="font-editorial text-2xl font-medium">
              Planned Outfits ({entries.length})
            </h2>

            {entries.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">
                No upcoming looks scheduled yet. Pick a date and saved outfit above.
              </p>
            ) : (
              <div className="space-y-3">
                {entries.map((entry) => {
                  const rowWarnings = detectRepetitionWarnings({
                    targetDate: entry.planned_date,
                    itemIds: entry.item_ids,
                    outfitId: entry.outfit_id,
                    excludeCalendarId: entry.id,
                    wearHistory: initialHistory,
                    calendarEntries: entries,
                    items,
                  });

                  return (
                    <div
                      key={entry.id}
                      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-medium tracking-[0.16em] text-[var(--accent-champagne)] uppercase">
                            {entry.planned_date}
                            {entry.occasion ? ` · ${entry.occasion}` : ''}
                          </p>
                          <p className="mt-1 font-medium text-[var(--text-primary)]">
                            {entry.outfit_name}
                          </p>
                          {entry.notes ? (
                            <p className="mt-1 text-xs text-[var(--text-secondary)]">
                              {entry.notes}
                            </p>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove planned look for ${entry.planned_date}`}
                          onClick={() => void handleDeleteEntry(entry.id)}
                          className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--status-danger)]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {rowWarnings.length > 0 ? (
                        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--status-warning)]">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          {rowWarnings[0].message}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-4 p-6">
            <h2 className="font-editorial text-2xl font-medium">
              Worn History ({initialHistory.length})
            </h2>

            {initialHistory.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">
                No worn history yet. Use &ldquo;Worn Today&rdquo; in Outfit Studio or Favorites.
              </p>
            ) : (
              <div className="space-y-2.5">
                {initialHistory.slice(0, 20).map((record) => (
                  <div
                    key={record.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-medium text-[var(--text-primary)]">{record.outfit_name}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {record.item_ids.length} pieces tracked
                      </p>
                    </div>
                    <span className="font-medium text-[var(--text-secondary)]">
                      {record.worn_date}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
