import type { ScheduleDayKey } from "@/types/schedule";
import {
  DAY_SHORT_LABELS,
  formatDayShortLabel,
  formatHour,
  isDayCode,
  isScheduleDayKey,
} from "./format";

export type DragSelectionMode = "select" | "deselect";

export interface ParsedSlotKey {
  day: ScheduleDayKey;
  hour: number;
}

export interface RectRangeParams {
  days: readonly ScheduleDayKey[];
  hours: readonly number[];
  anchorKey: string;
  currentKey: string;
  disabledKeys?: ReadonlySet<string>;
}

export function makeSlotKey(day: ScheduleDayKey, hour: number): string {
  return `${day}-${hour}`;
}

export function parseSlotKey(key: string): ParsedSlotKey | null {
  const match = /^(\d{4}-\d{2}-\d{2}|MON|TUE|WED|THU|FRI|SAT|SUN)-(\d{1,2})$/.exec(key);
  if (!match) return null;
  const rawDay = match[1];
  const hour = Number(match[2]);
  if (!isScheduleDayKey(rawDay) || !Number.isInteger(hour) || hour < 0 || hour > 23) {
    return null;
  }
  return { day: rawDay, hour };
}

function resolveBounds(params: Omit<RectRangeParams, "disabledKeys">) {
  const anchor = parseSlotKey(params.anchorKey);
  const current = parseSlotKey(params.currentKey);
  if (!anchor || !current) return null;

  const aDay = params.days.indexOf(anchor.day);
  const cDay = params.days.indexOf(current.day);
  const aHour = params.hours.indexOf(anchor.hour);
  const cHour = params.hours.indexOf(current.hour);
  if (aDay === -1 || cDay === -1 || aHour === -1 || cHour === -1) return null;

  return {
    minDay: Math.min(aDay, cDay),
    maxDay: Math.max(aDay, cDay),
    minHour: Math.min(aHour, cHour),
    maxHour: Math.max(aHour, cHour),
  };
}

export function computeRectSlotKeys(params: RectRangeParams): string[] {
  const bounds = resolveBounds(params);
  if (!bounds) return [];

  const result: string[] = [];
  for (let d = bounds.minDay; d <= bounds.maxDay; d += 1) {
    for (let h = bounds.minHour; h <= bounds.maxHour; h += 1) {
      const key = makeSlotKey(params.days[d], params.hours[h]);
      if (!params.disabledKeys?.has(key)) result.push(key);
    }
  }
  return result;
}

export function applyRectDragSelection(
  params: RectRangeParams & { baseSelected: readonly string[]; mode: DragSelectionMode },
): string[] {
  const rectKeys = computeRectSlotKeys(params);
  if (rectKeys.length === 0) return [...params.baseSelected];

  if (params.mode === "select") {
    return Array.from(new Set([...params.baseSelected, ...rectKeys]));
  }
  const removeSet = new Set(rectKeys);
  return params.baseSelected.filter((key) => !removeSet.has(key));
}

export function formatDragRangeLabel(
  params: Omit<RectRangeParams, "disabledKeys"> & { mode: DragSelectionMode },
): string | null {
  const bounds = resolveBounds(params);
  if (!bounds) return null;

  const startDay = params.days[bounds.minDay];
  const endDay = params.days[bounds.maxDay];
  const startHour = params.hours[bounds.minHour];
  const endHour = params.hours[bounds.maxHour] + 1;

  const dayText =
    startDay === endDay
      ? isDayCode(startDay)
        ? `${DAY_SHORT_LABELS[startDay]}요일`
        : formatDayShortLabel(startDay)
      : `${formatDayShortLabel(startDay)}~${formatDayShortLabel(endDay)}`;

  return `${dayText} · ${formatHour(startHour)}~${formatHour(endHour)} ${params.mode === "select" ? "선택 중" : "해제 중"}`;
}

export function resolveSlotKeyFromPoint(clientX: number, clientY: number): string | null {
  if (typeof document === "undefined" || !document.elementFromPoint) return null;
  const el = document.elementFromPoint(clientX, clientY);
  if (!el) return null;
  const slotEl = typeof el.closest === "function" ? el.closest("[data-slot-key]") : el;
  return slotEl?.getAttribute("data-slot-key") ?? null;
}
