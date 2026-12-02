import type { PublicSchedule } from "@/lib/schedules/store";
import type { DayCode, ScheduleDayKey } from "@/types/schedule";
import { isScheduleDayKey, sortDayKeys } from "./format";

const DEFAULT_CLONE_DAYS: DayCode[] = ["MON", "TUE", "WED", "THU", "FRI"];
const MAX_TITLE_LENGTH = 80;

export interface ScheduleDraftPreset {
  sourceId: string;
  sourceTitle: string;
  title: string;
  durationMinutes: number;
  candidateDays: ScheduleDayKey[];
  candidateStartHour: number;
  candidateEndHour: number;
  selectedSlots: string[];
}

/**
 * 이전 모임 제목 끝부분의 회차 표기("3차", "2주차", "4회", "#1")를 +1 증가시킨다.
 * 회차 표기가 없으면 원래 제목을 그대로 유지하며 80자 상한을 보장한다.
 */
export function suggestClonedTitle(sourceTitle: string): string {
  const trimmed = sourceTitle.trim();
  if (!trimmed) return "";

  let nextTitle = trimmed;
  const suffixMatch = /^(.*?)(\d+)(주차|회차|차|회)$/.exec(trimmed);
  if (suffixMatch) {
    const [, prefix, numStr, unit] = suffixMatch;
    nextTitle = `${prefix}${Number(numStr) + 1}${unit}`;
  } else {
    const hashMatch = /^(.*?)#(\d+)$/.exec(trimmed);
    if (hashMatch) {
      const [, prefix, numStr] = hashMatch;
      nextTitle = `${prefix}#${Number(numStr) + 1}`;
    }
  }

  return nextTitle.length > MAX_TITLE_LENGTH
    ? nextTitle.slice(0, MAX_TITLE_LENGTH).trimEnd()
    : nextTitle;
}

function buildDefaultWeekdaySlotKeys(): string[] {
  const slots: string[] = [];
  for (const day of DEFAULT_CLONE_DAYS) {
    for (let hour = 9; hour < 18; hour += 1) {
      slots.push(`${day}-${hour}`);
    }
  }
  return slots;
}

/**
 * 후보 날짜/요일과 시간 범위를 CreateScheduleClient 그리드 슬롯 키("DAY-HOUR") 배열로 변환한다.
 * 그리드 범위(8~22시) 밖은 클램핑하며, 유효한 슬롯이 없으면 기본 평일 9~18시를 반환한다.
 */
export function buildClonedSlotKeys(
  candidateDays: readonly ScheduleDayKey[],
  startHour: number,
  endHour: number,
  gridMinHour = 8,
  gridMaxHour = 22,
): string[] {
  const uniqueDays = sortDayKeys(
    candidateDays.filter((day): day is ScheduleDayKey => isScheduleDayKey(day)),
  );
  const clampedStart = Math.max(gridMinHour, Math.floor(startHour));
  const clampedEnd = Math.min(gridMaxHour, Math.ceil(endHour));

  if (uniqueDays.length === 0 || clampedStart >= clampedEnd) {
    return buildDefaultWeekdaySlotKeys();
  }

  const keys: string[] = [];
  for (const day of uniqueDays) {
    for (let hour = clampedStart; hour < clampedEnd; hour += 1) {
      keys.push(`${day}-${hour}`);
    }
  }

  return keys.length > 0 ? keys : buildDefaultWeekdaySlotKeys();
}

export function buildScheduleDraftFromPublic(
  schedule: PublicSchedule,
): ScheduleDraftPreset {
  return {
    sourceId: schedule.id,
    sourceTitle: schedule.title,
    title: suggestClonedTitle(schedule.title),
    durationMinutes: schedule.durationMinutes,
    candidateDays: [...schedule.candidateDays],
    candidateStartHour: schedule.candidateStartHour,
    candidateEndHour: schedule.candidateEndHour,
    selectedSlots: buildClonedSlotKeys(
      schedule.candidateDays,
      schedule.candidateStartHour,
      schedule.candidateEndHour,
    ),
  };
}
