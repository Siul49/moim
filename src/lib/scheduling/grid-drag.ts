import type { ScheduleDayKey } from "@/types/schedule";
import {
  DAY_SHORT_LABELS,
  formatDayShortLabel,
  isDayCode,
  isScheduleDayKey,
} from "./format";

export type DragSelectionMode = "select" | "deselect";

export interface ParsedSlotKey {
  day: ScheduleDayKey;
  hour: number;
}

export function makeSlotKey(day: ScheduleDayKey, hour: number): string {
  return `${day}-${hour}`;
}

export function parseSlotKey(key: string): ParsedSlotKey | null {
  const match =
    /^(\d{4}-\d{2}-\d{2}|MON|TUE|WED|THU|FRI|SAT|SUN)-(\d{1,2})$/.exec(key);
  if (!match) return null;
  const rawDay = match[1];
  const hour = Number(match[2]);
  if (
    !isScheduleDayKey(rawDay) ||
    !Number.isInteger(hour) ||
    hour < 0 ||
    hour > 23
  ) {
    return null;
  }
  return { day: rawDay, hour };
}

export interface RectRangeParams {
  days: readonly ScheduleDayKey[];
  hours: readonly number[];
  anchorKey: string;
  currentKey: string;
  disabledKeys?: ReadonlySet<string>;
}

/**
 * 시작 셀(anchorKey)과 현재 포인터 셀(currentKey) 사이의 직사각형 영역에 속하는
 * 모든 유효 슬롯 키를 계산한다.
 * 빠르게 드래그하거나 대각선으로 이동해도 중간 셀이 누락되지 않으며,
 * 비활성(바쁜 시간) 셀은 자동으로 제외한다.
 */
export function computeRectSlotKeys({
  days,
  hours,
  anchorKey,
  currentKey,
  disabledKeys,
}: RectRangeParams): string[] {
  const anchor = parseSlotKey(anchorKey);
  const current = parseSlotKey(currentKey);
  if (!anchor || !current) return [];

  const anchorDayIdx = days.indexOf(anchor.day);
  const currentDayIdx = days.indexOf(current.day);
  const anchorHourIdx = hours.indexOf(anchor.hour);
  const currentHourIdx = hours.indexOf(current.hour);

  if (
    anchorDayIdx === -1 ||
    currentDayIdx === -1 ||
    anchorHourIdx === -1 ||
    currentHourIdx === -1
  ) {
    return [];
  }

  const minDay = Math.min(anchorDayIdx, currentDayIdx);
  const maxDay = Math.max(anchorDayIdx, currentDayIdx);
  const minHour = Math.min(anchorHourIdx, currentHourIdx);
  const maxHour = Math.max(anchorHourIdx, currentHourIdx);

  const result: string[] = [];
  for (let d = minDay; d <= maxDay; d += 1) {
    const day = days[d];
    for (let h = minHour; h <= maxHour; h += 1) {
      const key = makeSlotKey(day, hours[h]);
      if (disabledKeys?.has(key)) continue;
      result.push(key);
    }
  }
  return result;
}

export interface ApplyRectDragParams extends RectRangeParams {
  baseSelected: readonly string[];
  mode: DragSelectionMode;
}

/**
 * 드래그 시작 시점의 선택 스냅샷(baseSelected)을 기준으로 직사각형 영역을 적용한다.
 * 스냅샷 기반이므로 드래그 중 손가락을 되돌리면 지나쳤던 셀들이 깔끔하게 원복된다.
 */
export function applyRectDragSelection({
  baseSelected,
  days,
  hours,
  anchorKey,
  currentKey,
  mode,
  disabledKeys,
}: ApplyRectDragParams): string[] {
  const rectKeys = computeRectSlotKeys({
    days,
    hours,
    anchorKey,
    currentKey,
    disabledKeys,
  });

  if (rectKeys.length === 0) {
    return [...baseSelected];
  }

  if (mode === "select") {
    const merged = new Set(baseSelected);
    for (const key of rectKeys) {
      merged.add(key);
    }
    return Array.from(merged);
  }

  const removeSet = new Set(rectKeys);
  return baseSelected.filter((key) => !removeSet.has(key));
}

function formatHourCompact(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

/**
 * 모바일 터치 드래그 중 손가락에 가려진 영역을 실시간으로 확인할 수 있도록
 * 현재 선택/해제 중인 요일·시간대 요약 라벨을 생성한다.
 * 예: "월~수 · 10:00~14:00 선택 중"
 */
export function formatDragRangeLabel({
  days,
  hours,
  anchorKey,
  currentKey,
  mode,
}: Omit<RectRangeParams, "disabledKeys"> & {
  mode: DragSelectionMode;
}): string | null {
  const anchor = parseSlotKey(anchorKey);
  const current = parseSlotKey(currentKey);
  if (!anchor || !current) return null;

  const anchorDayIdx = days.indexOf(anchor.day);
  const currentDayIdx = days.indexOf(current.day);
  const anchorHourIdx = hours.indexOf(anchor.hour);
  const currentHourIdx = hours.indexOf(current.hour);

  if (
    anchorDayIdx === -1 ||
    currentDayIdx === -1 ||
    anchorHourIdx === -1 ||
    currentHourIdx === -1
  ) {
    return null;
  }

  const startDay = days[Math.min(anchorDayIdx, currentDayIdx)];
  const endDay = days[Math.max(anchorDayIdx, currentDayIdx)];
  const startHour = hours[Math.min(anchorHourIdx, currentHourIdx)];
  const endHour = hours[Math.max(anchorHourIdx, currentHourIdx)] + 1;

  const dayText =
    startDay === endDay
      ? isDayCode(startDay)
        ? `${DAY_SHORT_LABELS[startDay]}요일`
        : formatDayShortLabel(startDay)
      : `${formatDayShortLabel(startDay)}~${formatDayShortLabel(endDay)}`;
  const actionText = mode === "select" ? "선택 중" : "해제 중";

  return `${dayText} · ${formatHourCompact(startHour)}~${formatHourCompact(endHour)} ${actionText}`;
}

/**
 * 포인터 좌표(clientX, clientY) 아래에 있는 가장 가까운 타임 슬롯 키를 반환한다.
 * 자식 노드("바쁨" 텍스트 등) 위에 포인터가 올라가도 closest()로 부모 셀 키를 찾는다.
 */
export function resolveSlotKeyFromPoint(
  clientX: number,
  clientY: number,
): string | null {
  if (typeof document === "undefined" || !document.elementFromPoint) {
    return null;
  }
  const el = document.elementFromPoint(clientX, clientY);
  if (!el) return null;
  const slotEl =
    typeof el.closest === "function" ? el.closest("[data-slot-key]") : el;
  return slotEl?.getAttribute("data-slot-key") ?? null;
}
