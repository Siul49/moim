/** 요일 코드 (레거시 및 주간 반복 호환) */
export type DayCode = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";

/** 특정 날짜 키 (YYYY-MM-DD) */
export type DateKey = `${number}-${string}-${string}`;

/** 모임 날짜·요일 통합 키 */
export type ScheduleDayKey = DayCode | DateKey;

/** 하루 중 정수 시간 범위 (0 <= startHour < endHour <= 24) */
export interface TimeSlot {
  day: ScheduleDayKey;
  startHour: number;
  endHour: number;
}

/** 참여자 가용 시간 */
export interface ParticipantAvailability {
  userId: string;
  available: TimeSlot[];
}
