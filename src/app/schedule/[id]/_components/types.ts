import {
  DAY_CODE_TO_JS_DAY,
  DAY_LABELS,
  formatDayShortLabel,
  isDateKey,
} from "@/lib/scheduling/format";
import type { DayCode, ScheduleDayKey, TimeSlot } from "@/types/schedule";

export interface PublicSchedule {
  id: string;
  title: string;
  durationMinutes: number;
  candidateDays: ScheduleDayKey[];
  candidateStartHour: number;
  candidateEndHour: number;
  participantCount: number;
  status: "open" | "confirmed";
  confirmedSlot?: TimeSlot;
  creatorId?: string | null;
}

export interface HostParticipant {
  id: string;
  name: string;
  available: TimeSlot[];
  submittedAt: string;
  userId?: string | null;
}

export interface HostSchedule extends PublicSchedule {
  participants: HostParticipant[];
  commonSlots: TimeSlot[];
}

/** 날짜 키면 "12/5(토)", 레거시 요일 코드면 가장 가까운 날짜를 붙여 표시 (예: "월요일 7/14") */
export function formatDayWithDate(dayKey: ScheduleDayKey): string {
  if (isDateKey(dayKey)) {
    return formatDayShortLabel(dayKey);
  }
  const dayCode = dayKey as DayCode;
  const jsDay = DAY_CODE_TO_JS_DAY[dayCode];
  const label = DAY_LABELS[dayCode] ?? dayCode;
  if (jsDay === undefined) {
    return label;
  }
  const now = new Date();
  const diff = (jsDay - now.getDay() + 7) % 7;
  const target = new Date(now);
  target.setDate(now.getDate() + diff);
  return `${label} ${target.getMonth() + 1}/${target.getDate()}`;
}

export function containsSlot(container: TimeSlot, target: TimeSlot): boolean {
  return (
    container.day === target.day &&
    container.startHour <= target.startHour &&
    container.endHour >= target.endHour
  );
}

function submittedStorageKey(scheduleId: string): string {
  return `moim_submitted_${scheduleId}`;
}

export function readSubmittedName(scheduleId: string): string {
  try {
    return window.localStorage.getItem(submittedStorageKey(scheduleId)) ?? "";
  } catch {
    return "";
  }
}

export function rememberSubmittedName(
  scheduleId: string,
  participantName: string,
) {
  try {
    window.localStorage.setItem(
      submittedStorageKey(scheduleId),
      participantName,
    );
  } catch {
    // localStorage can be unavailable in private or restricted browser modes.
  }
}

export function forgetSubmittedName(scheduleId: string) {
  try {
    window.localStorage.removeItem(submittedStorageKey(scheduleId));
  } catch {
    // localStorage can be unavailable in private or restricted browser modes.
  }
}

export function expandTimeSlotsToKeys(slots: readonly TimeSlot[]): string[] {
  const keys = new Set<string>();
  for (const slot of slots) {
    for (let hour = slot.startHour; hour < slot.endHour; hour += 1) {
      keys.add(`${slot.day}-${hour}`);
    }
  }
  return Array.from(keys);
}

export function findMyParticipant(
  schedule: PublicSchedule | HostSchedule | null,
  identity: { userId?: string | null; submittedName?: string | null },
): HostParticipant | null {
  if (!schedule || !("participants" in schedule)) {
    return null;
  }
  if (identity.userId) {
    const byUserId = schedule.participants.find(
      (p) => p.userId === identity.userId,
    );
    if (byUserId) return byUserId;
  }
  const trimmedName = identity.submittedName?.trim();
  if (trimmedName) {
    return schedule.participants.find((p) => p.name === trimmedName) ?? null;
  }
  return null;
}
