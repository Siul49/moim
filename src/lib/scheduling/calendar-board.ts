import type { DayCode, ScheduleDayKey, TimeSlot } from "@/types/schedule";
import {
  JS_DAY_TO_DAY_CODE,
  isDateKey,
  isScheduleDayKey,
  toDateKey,
} from "./format";

export interface CalendarBoardScheduleInput {
  id: string;
  title: string;
  status: string;
  confirmedSlot?: string | null;
  durationMinutes: number;
  candidateDays: string;
  candidateStartHour: number;
  candidateEndHour: number;
}

export interface CalendarBoardBlock {
  scheduleId: string;
  title: string;
  timeLabel: string;
  column: number;
  row: number;
  span: number;
  isConfirmed: boolean;
}

export interface CalendarBoardData {
  startHour: number;
  endHour: number;
  hours: number[];
  blocks: CalendarBoardBlock[];
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * DB에 JSON 문자열로 저장된 confirmedSlot({"day":"2026-12-05","startHour":19,"endHour":21})을 안전하게 파싱한다.
 */
export function parseConfirmedSlotJson(
  raw: string | null | undefined,
): TimeSlot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<TimeSlot>;
    if (
      !parsed ||
      typeof parsed.day !== "string" ||
      !isScheduleDayKey(parsed.day) ||
      typeof parsed.startHour !== "number" ||
      typeof parsed.endHour !== "number" ||
      !Number.isFinite(parsed.startHour) ||
      !Number.isFinite(parsed.endHour) ||
      parsed.startHour >= parsed.endHour
    ) {
      return null;
    }
    return {
      day: parsed.day,
      startHour: Math.max(0, Math.min(23, Math.floor(parsed.startHour))),
      endHour: Math.max(1, Math.min(24, Math.ceil(parsed.endHour))),
    };
  } catch {
    return null;
  }
}

/**
 * DB에 JSON 배열 문자열(["2026-12-05","2026-12-06"]) 또는 레거시 요일/쉼표 문자열로 저장된 candidateDays를 파싱한다.
 */
export function parseCandidateDaysJson(
  raw: string | null | undefined,
): ScheduleDayKey[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (day): day is ScheduleDayKey =>
          typeof day === "string" && isScheduleDayKey(day),
      );
    }
  } catch {
    // 레거시 쉼표 구분 문자열 폴백
  }
  return raw
    .split(",")
    .map((item) => item.trim())
    .map((item) => (isDateKey(item) ? item : item.toUpperCase()))
    .filter((day): day is ScheduleDayKey => isScheduleDayKey(day));
}

/**
 * 대시보드 CalendarBoard에 표시할 시간 행(hours)과 일정 블록(blocks)을 계산한다.
 * 기본 표시 시간은 09:00~18:00이며, 저녁·야간 모임 등이 있으면 시간축을 자동 확장한다.
 */
export function buildCalendarBoardData(
  days: readonly Date[],
  schedules: readonly CalendarBoardScheduleInput[],
): CalendarBoardData {
  const defaultStart = 9;
  const defaultEnd = 18;

  if (days.length === 0) {
    return {
      startHour: defaultStart,
      endHour: defaultEnd,
      hours: Array.from(
        { length: defaultEnd - defaultStart },
        (_, i) => defaultStart + i,
      ),
      blocks: [],
    };
  }

  const dateKeysByColumn = days.map((d) => toDateKey(d));
  const dayCodesByColumn = days.map((d) => JS_DAY_TO_DAY_CODE[d.getDay()]);

  interface RawPlacement {
    scheduleId: string;
    title: string;
    timeLabel: string;
    column: number;
    startHour: number;
    endHour: number;
    isConfirmed: boolean;
  }

  const placements: RawPlacement[] = [];

  for (const schedule of schedules) {
    const confirmed = parseConfirmedSlotJson(schedule.confirmedSlot);
    if (schedule.status === "confirmed" && confirmed) {
      const col = isDateKey(confirmed.day)
        ? dateKeysByColumn.indexOf(confirmed.day)
        : dayCodesByColumn.indexOf(confirmed.day as DayCode);
      if (col !== -1) {
        placements.push({
          scheduleId: schedule.id,
          title: schedule.title,
          timeLabel: `${pad2(confirmed.startHour)}:00~${pad2(confirmed.endHour)}:00 확정`,
          column: col,
          startHour: confirmed.startHour,
          endHour: confirmed.endHour,
          isConfirmed: true,
        });
      }
      continue;
    }

    const candidateDays = parseCandidateDaysJson(schedule.candidateDays);
    if (
      candidateDays.length === 0 ||
      schedule.candidateStartHour >= schedule.candidateEndHour
    ) {
      continue;
    }

    days.forEach((_, col) => {
      const matchesDate = candidateDays.includes(dateKeysByColumn[col]);
      const matchesDayCode = candidateDays.includes(dayCodesByColumn[col]);
      if (!matchesDate && !matchesDayCode) return;
      placements.push({
        scheduleId: schedule.id,
        title: schedule.title,
        timeLabel: `${pad2(schedule.candidateStartHour)}:00~${pad2(schedule.candidateEndHour)}:00 조율 중`,
        column: col,
        startHour: schedule.candidateStartHour,
        endHour: schedule.candidateEndHour,
        isConfirmed: false,
      });
    });
  }

  let boardStart = defaultStart;
  let boardEnd = defaultEnd;
  for (const p of placements) {
    if (p.startHour < boardStart) boardStart = p.startHour;
    if (p.endHour > boardEnd) boardEnd = p.endHour;
  }
  boardStart = Math.max(0, boardStart);
  boardEnd = Math.min(24, Math.max(boardStart + 1, boardEnd));

  const hours = Array.from(
    { length: boardEnd - boardStart },
    (_, i) => boardStart + i,
  );

  const blocks: CalendarBoardBlock[] = placements.map((p) => ({
    scheduleId: p.scheduleId,
    title: p.title,
    timeLabel: p.timeLabel,
    column: p.column,
    row: p.startHour - boardStart,
    span: Math.max(1, p.endHour - p.startHour),
    isConfirmed: p.isConfirmed,
  }));

  return {
    startHour: boardStart,
    endHour: boardEnd,
    hours,
    blocks,
  };
}
