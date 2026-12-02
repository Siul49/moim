import type {
  DateKey,
  DayCode,
  ScheduleDayKey,
  TimeSlot,
} from "@/types/schedule";

export const DAY_ORDER: readonly DayCode[] = [
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
  "SUN",
];

export const JS_DAY_TO_DAY_CODE: readonly DayCode[] = [
  "SUN",
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
];

export const DAY_LABELS: Record<DayCode, string> = {
  MON: "월요일",
  TUE: "화요일",
  WED: "수요일",
  THU: "목요일",
  FRI: "금요일",
  SAT: "토요일",
  SUN: "일요일",
};

export const DAY_SHORT_LABELS: Record<DayCode, string> = {
  MON: "월",
  TUE: "화",
  WED: "수",
  THU: "목",
  FRI: "금",
  SAT: "토",
  SUN: "일",
};

export const DAY_CODE_TO_JS_DAY: Record<DayCode, number> = {
  SUN: 0,
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
};

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isDayCode(value: string): value is DayCode {
  return (DAY_ORDER as readonly string[]).includes(value);
}

export function isDateKey(value: string): value is DateKey {
  const match = DATE_KEY_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

export function isScheduleDayKey(value: string): value is ScheduleDayKey {
  return isDayCode(value) || isDateKey(value);
}

export function parseDateKey(key: string): {
  year: number;
  month: number;
  day: number;
  dayCode: DayCode;
} | null {
  if (!isDateKey(key)) return null;
  const [, y, m, d] = DATE_KEY_PATTERN.exec(key)!;
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return {
    year,
    month,
    day,
    dayCode: JS_DAY_TO_DAY_CODE[utcDate.getUTCDay()],
  };
}

export function formatDateKeyFromParts(
  year: number,
  month: number,
  day: number,
): DateKey {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` as DateKey;
}

export function toDateKey(date: Date): DateKey {
  return formatDateKeyFromParts(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate(),
  );
}

export function getDayCodeForKey(key: ScheduleDayKey): DayCode {
  if (isDayCode(key)) return key;
  return parseDateKey(key)?.dayCode ?? "MON";
}

export function compareDayKeys(a: ScheduleDayKey, b: ScheduleDayKey): number {
  const aIsDate = isDateKey(a);
  const bIsDate = isDateKey(b);
  if (aIsDate && bIsDate) return a.localeCompare(b);
  if (aIsDate !== bIsDate) return aIsDate ? -1 : 1;
  return DAY_ORDER.indexOf(a as DayCode) - DAY_ORDER.indexOf(b as DayCode);
}

export function sortDayKeys(
  days: readonly ScheduleDayKey[],
): ScheduleDayKey[] {
  return Array.from(new Set(days)).sort(compareDayKeys);
}

export function formatDayLabel(day: ScheduleDayKey): string {
  const parsed = parseDateKey(day);
  if (parsed) {
    return `${parsed.month}월 ${parsed.day}일 (${DAY_SHORT_LABELS[parsed.dayCode]})`;
  }
  return DAY_LABELS[day as DayCode] ?? day;
}

export function formatDayShortLabel(day: ScheduleDayKey): string {
  const parsed = parseDateKey(day);
  if (parsed) {
    return `${parsed.month}/${parsed.day}(${DAY_SHORT_LABELS[parsed.dayCode]})`;
  }
  return DAY_SHORT_LABELS[day as DayCode] ?? day;
}

export function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

export function formatSlot(slot: TimeSlot): string {
  return `${formatDayLabel(slot.day)} ${formatHour(slot.startHour)}-${formatHour(slot.endHour)}`;
}

export function startOfToday(base = new Date()): Date {
  const date = new Date(base);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}
