import type { HostSchedule, PublicSchedule, ScheduleParticipant } from "@/lib/schedules/store";
import type { TimeSlot } from "@/types/schedule";

export { formatDayWithDate } from "@/lib/scheduling/format";
export type { HostSchedule, PublicSchedule, ScheduleParticipant as HostParticipant };

const storageKey = (scheduleId: string) => `moim_submitted_${scheduleId}`;

export function readSubmittedName(scheduleId: string): string {
  try {
    return window.localStorage.getItem(storageKey(scheduleId)) ?? "";
  } catch {
    return "";
  }
}

export function rememberSubmittedName(scheduleId: string, participantName: string) {
  try {
    window.localStorage.setItem(storageKey(scheduleId), participantName);
  } catch {
    // private/restricted browser storage
  }
}

export function forgetSubmittedName(scheduleId: string) {
  try {
    window.localStorage.removeItem(storageKey(scheduleId));
  } catch {
    // private/restricted browser storage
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

/**
 * 로그인 사용자는 userId로 매칭하고, 비로그인 게스트는 userId가 없는 행만 이름으로 매칭해 권한 격리를 유지한다.
 */
export function findMyParticipant(
  schedule: PublicSchedule | HostSchedule | null,
  identity: { userId?: string | null; submittedName?: string | null },
): ScheduleParticipant | null {
  if (!schedule || !("participants" in schedule)) return null;
  if (identity.userId) {
    const byUserId = schedule.participants.find((p) => p.userId === identity.userId);
    if (byUserId) return byUserId;
  }
  const trimmedName = identity.submittedName?.trim();
  if (!trimmedName) return null;
  return schedule.participants.find((p) => !p.userId && p.name === trimmedName) ?? null;
}
