import type { PublicSchedule } from "@/lib/schedules/store";
import type { DateKey, DayCode, ScheduleDayKey } from "@/types/schedule";
import { addDays, formatDateKeyFromParts, getDayCodeForKey, isDateKey, parseDateKey, sortDayKeys, startOfToday, toDateKey } from "./format";

export const MAX_CANDIDATE_DATE_COUNT = 14;
const MAX_TITLE_LENGTH = 80;

export interface CalendarDayCell {
  dateKey: DateKey; dayOfMonth: number; isCurrentMonth: boolean; isPast: boolean; isToday: boolean; dayOfWeek: number;
}

export interface ScheduleDraftPreset {
  sourceId: string; sourceTitle: string; title: string; durationMinutes: number;
  candidateDays: ScheduleDayKey[]; candidateStartHour: number; candidateEndHour: number;
}

export function buildMonthCalendarCells(year: number, monthIndex: number, today: Date = new Date()): CalendarDayCell[] {
  const todayKey = toDateKey(startOfToday(today));
  const first = new Date(year, monthIndex, 1);
  const last = new Date(year, monthIndex + 1, 0);
  const leading = first.getDay();
  const totalCells = Math.ceil((leading + last.getDate()) / 7) * 7;
  const gridStart = addDays(first, -leading);

  return Array.from({ length: totalCells }, (_, i) => {
    const d = addDays(gridStart, i);
    const dateKey = formatDateKeyFromParts(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return {
      dateKey, dayOfMonth: d.getDate(),
      isCurrentMonth: d.getFullYear() === year && d.getMonth() === monthIndex,
      isPast: dateKey < todayKey, isToday: dateKey === todayKey, dayOfWeek: d.getDay(),
    };
  });
}

export function buildUpcomingDateKeys(count: number, today: Date = new Date()): DateKey[] {
  const safe = Math.max(0, Math.min(MAX_CANDIDATE_DATE_COUNT, Math.floor(count)));
  const base = startOfToday(today);
  return Array.from({ length: safe }, (_, i) => toDateKey(addDays(base, i)));
}

export function buildPresetDateKeys(preset: "next5" | "weekdays" | "weekend", today: Date = new Date()): DateKey[] {
  if (preset === "next5") return buildUpcomingDateKeys(5, today);
  const base = startOfToday(today);
  return Array.from({ length: 7 }, (_, i) => addDays(base, i))
    .filter((d) => {
      const weekend = d.getDay() === 0 || d.getDay() === 6;
      return preset === "weekend" ? weekend : !weekend;
    })
    .map(toDateKey);
}

export function toggleDateSelection(current: readonly DateKey[], target: DateKey, maxCount = MAX_CANDIDATE_DATE_COUNT): { dates: DateKey[]; limitReached: boolean } {
  if (current.includes(target)) return { dates: current.filter((d) => d !== target), limitReached: false };
  if (current.length >= maxCount) return { dates: [...current], limitReached: true };
  return { dates: sortDayKeys([...current, target]).filter(isDateKey), limitReached: false };
}

export function resolveInitialDatesFromDraft(candidateDays: readonly ScheduleDayKey[] | undefined, today: Date = new Date()): DateKey[] {
  if (!candidateDays || candidateDays.length === 0) return buildUpcomingDateKeys(3, today);
  const base = startOfToday(today);
  const todayKey = toDateKey(base);
  const future = sortDayKeys(candidateDays.filter((d): d is DateKey => isDateKey(d) && d >= todayKey)).filter(isDateKey);
  if (future.length > 0) return future.slice(0, MAX_CANDIDATE_DATE_COUNT);

  const codes = new Set<DayCode>(
    candidateDays.map((d) => (isDateKey(d) ? (parseDateKey(d)?.dayCode ?? null) : getDayCodeForKey(d))).filter((c): c is DayCode => c !== null),
  );
  const matched = Array.from({ length: 7 }, (_, i) => toDateKey(addDays(base, i))).filter((k) => codes.has(getDayCodeForKey(k)));
  return matched.length > 0 ? matched : buildUpcomingDateKeys(3, today);
}

export function suggestClonedTitle(sourceTitle: string): string {
  const trimmed = sourceTitle.trim();
  if (!trimmed) return "";
  const suffixMatch = /^(.*?)(\d+)(주차|회차|차|회)$/.exec(trimmed);
  if (suffixMatch) {
    const [, prefix, numStr, unit] = suffixMatch;
    const suffix = `${Number(numStr) + 1}${unit}`;
    return `${prefix.slice(0, Math.max(0, MAX_TITLE_LENGTH - suffix.length))}${suffix}`.slice(0, MAX_TITLE_LENGTH);
  }
  const hashMatch = /^(.*?)#(\d+)$/.exec(trimmed);
  if (hashMatch) {
    const [, prefix, numStr] = hashMatch;
    const suffix = `#${Number(numStr) + 1}`;
    return `${prefix.slice(0, Math.max(0, MAX_TITLE_LENGTH - suffix.length))}${suffix}`.slice(0, MAX_TITLE_LENGTH);
  }
  return trimmed.length > MAX_TITLE_LENGTH ? trimmed.slice(0, MAX_TITLE_LENGTH).trimEnd() : trimmed;
}

export const buildScheduleDraftFromPublic = (s: PublicSchedule): ScheduleDraftPreset => ({
  sourceId: s.id, sourceTitle: s.title, title: suggestClonedTitle(s.title),
  durationMinutes: s.durationMinutes, candidateDays: [...s.candidateDays],
  candidateStartHour: s.candidateStartHour, candidateEndHour: s.candidateEndHour,
});
