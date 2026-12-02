import type { DateKey, DayCode, ScheduleDayKey } from "@/types/schedule";
import {
  addDays,
  formatDateKeyFromParts,
  getDayCodeForKey,
  isDateKey,
  parseDateKey,
  sortDayKeys,
  startOfToday,
  toDateKey,
} from "./format";

export const MAX_CANDIDATE_DATE_COUNT = 14;

export interface CalendarDayCell {
  dateKey: DateKey;
  dayOfMonth: number;
  isCurrentMonth: boolean;
  isPast: boolean;
  isToday: boolean;
  dayOfWeek: number;
}

/**
 * 특정 연·월의 달력 격자(일요일 시작~토요일 끝, 5~6주)를 생성한다.
 */
export function buildMonthCalendarCells(
  year: number,
  monthIndex: number,
  today: Date = new Date(),
): CalendarDayCell[] {
  const todayMidnight = startOfToday(today);
  const todayKey = toDateKey(todayMidnight);

  const firstOfMonth = new Date(year, monthIndex, 1);
  const lastOfMonth = new Date(year, monthIndex + 1, 0);
  const leadingEmptyDays = firstOfMonth.getDay();
  const totalVisibleDays = leadingEmptyDays + lastOfMonth.getDate();
  const totalCells = Math.ceil(totalVisibleDays / 7) * 7;

  const gridStart = addDays(firstOfMonth, -leadingEmptyDays);
  const cells: CalendarDayCell[] = [];

  for (let i = 0; i < totalCells; i += 1) {
    const cellDate = addDays(gridStart, i);
    const dateKey = formatDateKeyFromParts(
      cellDate.getFullYear(),
      cellDate.getMonth() + 1,
      cellDate.getDate(),
    );
    cells.push({
      dateKey,
      dayOfMonth: cellDate.getDate(),
      isCurrentMonth:
        cellDate.getFullYear() === year && cellDate.getMonth() === monthIndex,
      isPast: dateKey < todayKey,
      isToday: dateKey === todayKey,
      dayOfWeek: cellDate.getDay(),
    });
  }

  return cells;
}

/**
 * 오늘 포함 count일간의 DateKey 목록을 반환한다.
 */
export function buildUpcomingDateKeys(
  count: number,
  today: Date = new Date(),
): DateKey[] {
  const safeCount = Math.max(0, Math.min(MAX_CANDIDATE_DATE_COUNT, Math.floor(count)));
  const base = startOfToday(today);
  const result: DateKey[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    result.push(toDateKey(addDays(base, i)));
  }
  return result;
}

/**
 * 빠른 날짜 선택 프리셋을 계산한다.
 */
export function buildPresetDateKeys(
  preset: "next5" | "weekdays" | "weekend",
  today: Date = new Date(),
): DateKey[] {
  if (preset === "next5") {
    return buildUpcomingDateKeys(5, today);
  }

  const base = startOfToday(today);
  const result: DateKey[] = [];

  for (let offset = 0; offset < 7; offset += 1) {
    const target = addDays(base, offset);
    const dayOfWeek = target.getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

    if (preset === "weekdays" && !isWeekend) {
      result.push(toDateKey(target));
    } else if (preset === "weekend" && isWeekend) {
      result.push(toDateKey(target));
    }
  }

  return result;
}

/**
 * 날짜 선택을 토글하고 최대 선택 가능 일수(기본 14일)를 지킨다.
 */
export function toggleDateSelection(
  current: readonly DateKey[],
  target: DateKey,
  maxCount: number = MAX_CANDIDATE_DATE_COUNT,
): { dates: DateKey[]; limitReached: boolean } {
  if (current.includes(target)) {
    return {
      dates: current.filter((date) => date !== target),
      limitReached: false,
    };
  }

  if (current.length >= maxCount) {
    return {
      dates: [...current],
      limitReached: true,
    };
  }

  return {
    dates: sortDayKeys([...current, target]).filter(isDateKey),
    limitReached: false,
  };
}

/**
 * 복제된 모임의 후보 날짜/요일을 오늘 기준 유효한 DateKey 목록으로 변환한다.
 */
export function resolveInitialDatesFromDraft(
  candidateDays: readonly ScheduleDayKey[] | undefined,
  today: Date = new Date(),
): DateKey[] {
  if (!candidateDays || candidateDays.length === 0) {
    return buildUpcomingDateKeys(3, today);
  }

  const base = startOfToday(today);
  const todayKey = toDateKey(base);

  const futureDateKeys = sortDayKeys(
    candidateDays.filter((day): day is DateKey => isDateKey(day) && day >= todayKey),
  ).filter(isDateKey);

  if (futureDateKeys.length > 0) {
    return futureDateKeys.slice(0, MAX_CANDIDATE_DATE_COUNT);
  }

  // 전부 과거 날짜이거나 레거시 요일 코드이면 해당 요일에 맞는 향후 7일 내 날짜를 생성
  const targetDayCodes = new Set<DayCode>(
    candidateDays
      .map((day) => {
        if (isDateKey(day)) {
          return parseDateKey(day)?.dayCode ?? null;
        }
        return getDayCodeForKey(day);
      })
      .filter((code): code is DayCode => code !== null),
  );

  const matchedUpcoming: DateKey[] = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const candidate = addDays(base, offset);
    const key = toDateKey(candidate);
    if (targetDayCodes.has(getDayCodeForKey(key))) {
      matchedUpcoming.push(key);
    }
  }

  if (matchedUpcoming.length > 0) {
    return matchedUpcoming;
  }

  return buildUpcomingDateKeys(3, today);
}
