import { DAY_LABELS, formatHour } from "@/lib/scheduling/format";
import type { DayCode } from "@/types/schedule";

export type ScheduleItem = {
  id: string;
  title: string;
  status: string;
  createdAt: Date | string;
  confirmedSlot?: string | null;
  durationMinutes: number;
  candidateDays: string;
  candidateStartHour: number;
  candidateEndHour: number;
};

// confirmedSlot은 {day, startHour, endHour} 형태의 요일 기반 슬롯 JSON 문자열이다.
// new Date()로는 파싱되지 않으므로(Invalid Date) 슬롯을 파싱해 사람이 읽을 수 있는
// "수요일 14:00-15:00" 형식으로 변환한다. 파싱 실패 시 null을 반환한다.
export function formatConfirmedSlot(raw: string): string | null {
  try {
    const slot = JSON.parse(raw) as {
      day?: string;
      startHour?: number;
      endHour?: number;
    };
    if (
      !slot ||
      typeof slot.day !== "string" ||
      typeof slot.startHour !== "number" ||
      typeof slot.endHour !== "number"
    ) {
      return null;
    }
    const dayLabel = DAY_LABELS[slot.day as DayCode] ?? slot.day;
    return `${dayLabel} ${formatHour(slot.startHour)}-${formatHour(slot.endHour)}`;
  } catch {
    return null;
  }
}
