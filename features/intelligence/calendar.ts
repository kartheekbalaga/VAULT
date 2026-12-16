import type { OutfitHistoryRecord } from '@/features/outfits/types';
import type { WardrobeItem } from '@/features/wardrobe/types';
import type { OutfitCalendarEntry, RepetitionWarning } from '@/features/intelligence/types';

function diffDaysIso(dateA: string, dateB: string): number {
  const msA = Date.parse(`${dateA}T00:00:00Z`);
  const msB = Date.parse(`${dateB}T00:00:00Z`);
  if (Number.isNaN(msA) || Number.isNaN(msB)) return 999;
  return Math.round(Math.abs(msA - msB) / 86_400_000);
}

export interface DetectRepetitionInput {
  targetDate: string; // YYYY-MM-DD
  itemIds: string[];
  outfitId?: string | null;
  excludeCalendarId?: string;
  wearHistory: OutfitHistoryRecord[];
  calendarEntries: OutfitCalendarEntry[];
  items: WardrobeItem[];
  windowDays?: number;
}

/**
 * Checks whether an outfit or any of its items was worn or planned within ±windowDays.
 */
export function detectRepetitionWarnings(input: DetectRepetitionInput): RepetitionWarning[] {
  const {
    targetDate,
    itemIds,
    outfitId,
    excludeCalendarId,
    wearHistory,
    calendarEntries,
    items,
    windowDays = 3,
  } = input;

  const warnings: RepetitionWarning[] = [];
  const itemNameMap = new Map(items.map((item) => [item.id, item.name]));
  const targetItemSet = new Set(itemIds);
  const seenKeys = new Set<string>();

  const formatDelta = (dateStr: string, days: number, verbPast: string, verbPlanned: string) => {
    if (days === 0) return `on the same day (${dateStr})`;
    if (dateStr < targetDate) return `${days} day${days === 1 ? '' : 's'} earlier (${verbPast} ${dateStr})`;
    return `${days} day${days === 1 ? '' : 's'} later (${verbPlanned} ${dateStr})`;
  };

  for (const h of wearHistory) {
    const days = diffDaysIso(targetDate, h.worn_date);
    if (days > windowDays) continue;

    if (outfitId && h.outfit_id === outfitId) {
      const key = `hist-outfit-${h.worn_date}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        warnings.push({
          severity: 'outfit',
          source: 'history',
          date: h.worn_date,
          daysDifference: days,
          message: `This exact outfit ("${h.outfit_name}") was worn ${formatDelta(h.worn_date, days, 'on', 'on')}.`,
        });
      }
      continue;
    }

    for (const itemId of h.item_ids) {
      if (!targetItemSet.has(itemId)) continue;
      const key = `hist-item-${itemId}-${h.worn_date}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      const name = itemNameMap.get(itemId) ?? 'An item in this look';
      warnings.push({
        severity: 'item',
        source: 'history',
        date: h.worn_date,
        daysDifference: days,
        itemId,
        message: `${name} was worn ${formatDelta(h.worn_date, days, 'on', 'on')}.`,
      });
    }
  }

  for (const cal of calendarEntries) {
    if (excludeCalendarId && cal.id === excludeCalendarId) continue;
    const days = diffDaysIso(targetDate, cal.planned_date);
    if (days > windowDays) continue;

    if (outfitId && cal.outfit_id === outfitId) {
      const key = `cal-outfit-${cal.planned_date}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        warnings.push({
          severity: 'outfit',
          source: 'calendar',
          date: cal.planned_date,
          daysDifference: days,
          message: `"${cal.outfit_name}" is already planned ${formatDelta(cal.planned_date, days, 'for', 'for')}.`,
        });
      }
      continue;
    }

    for (const itemId of cal.item_ids) {
      if (!targetItemSet.has(itemId)) continue;
      const key = `cal-item-${itemId}-${cal.planned_date}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      const name = itemNameMap.get(itemId) ?? 'An item in this look';
      warnings.push({
        severity: 'item',
        source: 'calendar',
        date: cal.planned_date,
        daysDifference: days,
        itemId,
        message: `${name} is already planned ${formatDelta(cal.planned_date, days, 'on', 'on')}.`,
      });
    }
  }

  return warnings.sort((a, b) => a.daysDifference - b.daysDifference);
}
