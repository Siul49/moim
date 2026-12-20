import type { ParticipantAvailability, TimeSlot } from "@/types/schedule";
import { compareDayKeys } from "./format";

export function sortSlots(slots: readonly TimeSlot[]): TimeSlot[] {
  return [...slots].sort((a, b) => {
    const dayDiff = compareDayKeys(a.day, b.day);
    return dayDiff !== 0 ? dayDiff : a.startHour - b.startHour;
  });
}

export function mergeOverlapping(slots: readonly TimeSlot[]): TimeSlot[] {
  if (slots.length === 0) return [];
  const result: TimeSlot[] = [];

  for (const slot of sortSlots(slots)) {
    if (slot.startHour >= slot.endHour) continue;
    const last = result[result.length - 1];
    if (last && last.day === slot.day && slot.startHour <= last.endHour) {
      last.endHour = Math.max(last.endHour, slot.endHour);
    } else {
      result.push({ day: slot.day, startHour: slot.startHour, endHour: slot.endHour });
    }
  }

  return result;
}

function intersectSlots(slotsA: readonly TimeSlot[], slotsB: readonly TimeSlot[]): TimeSlot[] {
  const result: TimeSlot[] = [];
  for (const a of slotsA) {
    for (const b of slotsB) {
      if (a.day !== b.day) continue;
      const startHour = Math.max(a.startHour, b.startHour);
      const endHour = Math.min(a.endHour, b.endHour);
      if (startHour < endHour) {
        result.push({ day: a.day, startHour, endHour });
      }
    }
  }
  return mergeOverlapping(result);
}

/**
 * 참여자 전원의 공통 가용 시간대를 정규화(병합·정렬)해 산출한다.
 * durationMinutes가 지정되면 최소 소요 시간 이상인 슬롯만 반환한다.
 */
export function findCommonSlots(
  participants: readonly ParticipantAvailability[],
  options: { durationMinutes?: number } = {},
): TimeSlot[] {
  if (participants.length === 0) return [];

  let common = mergeOverlapping(participants[0].available);
  for (let i = 1; i < participants.length; i += 1) {
    if (common.length === 0) return [];
    common = intersectSlots(common, mergeOverlapping(participants[i].available));
  }

  const minMinutes = options.durationMinutes ?? 0;
  if (minMinutes > 0) {
    common = common.filter((slot) => (slot.endHour - slot.startHour) * 60 >= minMinutes);
  }
  return common;
}
