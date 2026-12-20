import type { DateKey, DayCode, ScheduleDayKey, TimeSlot } from "@/types/schedule";

export const DAY_ORDER: readonly DayCode[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
export const JS_DAY_TO_DAY_CODE: readonly DayCode[] = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
export const DAY_LABELS: Record<DayCode, string> = { MON: "월요일", TUE: "화요일", WED: "수요일", THU: "목요일", FRI: "금요일", SAT: "토요일", SUN: "일요일" };
export const DAY_SHORT_LABELS: Record<DayCode, string> = { MON: "월", TUE: "화", WED: "수", THU: "목", FRI: "금", SAT: "토", SUN: "일" };
export const DAY_CODE_TO_JS_DAY: Record<DayCode, number> = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 };

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export const isDayCode = (value: string): value is DayCode => (DAY_ORDER as readonly string[]).includes(value);

export function isDateKey(value: string): value is DateKey {
  const m = DATE_KEY_PATTERN.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1000 || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const utc = new Date(Date.UTC(y, mo - 1, d));
  return utc.getUTCFullYear() === y && utc.getUTCMonth() === mo - 1 && utc.getUTCDate() === d;
}

export const isScheduleDayKey = (value: string): value is ScheduleDayKey => isDayCode(value) || isDateKey(value);

export function parseDateKey(key: string): { year: number; month: number; day: number; dayCode: DayCode } | null {
  if (!isDateKey(key)) return null;
  const [, y, m, d] = DATE_KEY_PATTERN.exec(key)!;
  const [year, month, day] = [Number(y), Number(m), Number(d)];
  return { year, month, day, dayCode: JS_DAY_TO_DAY_CODE[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] };
}

export const formatDateKeyFromParts = (y: number, m: number, d: number): DateKey =>
  `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` as DateKey;

export const toDateKey = (date: Date): DateKey =>
  formatDateKeyFromParts(date.getFullYear(), date.getMonth() + 1, date.getDate());

export const getDayCodeForKey = (key: ScheduleDayKey): DayCode =>
  isDayCode(key) ? key : (parseDateKey(key)?.dayCode ?? "MON");

export function compareDayKeys(a: ScheduleDayKey, b: ScheduleDayKey): number {
  const aDate = isDateKey(a);
  const bDate = isDateKey(b);
  if (aDate && bDate) return a.localeCompare(b);
  if (aDate !== bDate) return aDate ? -1 : 1;
  return DAY_ORDER.indexOf(a as DayCode) - DAY_ORDER.indexOf(b as DayCode);
}

export const sortDayKeys = (days: readonly ScheduleDayKey[]): ScheduleDayKey[] =>
  Array.from(new Set(days)).sort(compareDayKeys);

export function formatDayLabel(day: ScheduleDayKey): string {
  const p = parseDateKey(day);
  return p ? `${p.month}월 ${p.day}일 (${DAY_SHORT_LABELS[p.dayCode]})` : (DAY_LABELS[day as DayCode] ?? day);
}

export function formatDayShortLabel(day: ScheduleDayKey): string {
  const p = parseDateKey(day);
  return p ? `${p.month}/${p.day}(${DAY_SHORT_LABELS[p.dayCode]})` : (DAY_SHORT_LABELS[day as DayCode] ?? day);
}

export function formatDayWithDate(dayKey: ScheduleDayKey, now = new Date()): string {
  if (isDateKey(dayKey)) return formatDayShortLabel(dayKey);
  const jsDay = DAY_CODE_TO_JS_DAY[dayKey];
  const label = DAY_LABELS[dayKey] ?? dayKey;
  if (jsDay === undefined) return label;
  const target = addDays(now, (jsDay - now.getDay() + 7) % 7);
  return `${label} ${target.getMonth() + 1}/${target.getDate()}`;
}

export const formatHour = (hour: number): string => `${String(hour).padStart(2, "0")}:00`;
export const formatSlot = (slot: TimeSlot): string => `${formatDayLabel(slot.day)} ${formatHour(slot.startHour)}-${formatHour(slot.endHour)}`;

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

export function isValidTimeSlot(value: unknown): value is TimeSlot {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const s = value as Partial<TimeSlot>;
  return (
    typeof s.day === "string" &&
    isScheduleDayKey(s.day) &&
    Number.isInteger(s.startHour) &&
    Number.isInteger(s.endHour) &&
    (s.startHour as number) >= 0 &&
    (s.endHour as number) <= 24 &&
    (s.startHour as number) < (s.endHour as number)
  );
}

export function parseTimeSlotJson(raw: string | null | undefined): TimeSlot | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw);
    return isValidTimeSlot(parsed) ? { ...parsed } : undefined;
  } catch {
    return undefined;
  }
}

export function parseCandidateDaysJson(raw: string | null | undefined): ScheduleDayKey[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return sortDayKeys(parsed.filter((d): d is ScheduleDayKey => typeof d === "string" && isScheduleDayKey(d)));
    }
  } catch {
    // 레거시 쉼표 구분 문자열 폴백
  }
  return sortDayKeys(
    raw.split(",").map((s) => s.trim()).map((s) => (isDateKey(s) ? s : s.toUpperCase())).filter((d): d is ScheduleDayKey => isScheduleDayKey(d)),
  );
}
