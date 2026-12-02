import { describe, expect, test } from "vitest";
import { createScheduleSchema, submitAvailabilitySchema } from "../schedule.schema";

describe("schedule.schema", () => {
  test("특정 날짜(YYYY-MM-DD)와 레거시 요일 코드(MON~SUN)를 모두 허용한다", () => {
    const withDates = createScheduleSchema.safeParse({
      title: "12월 팀 회식",
      durationMinutes: 120,
      candidateDays: ["2026-12-05", "2026-12-06"],
      candidateStartHour: 18,
      candidateEndHour: 22,
    });
    expect(withDates.success).toBe(true);

    const withDayCodes = createScheduleSchema.safeParse({
      title: "주간 스터디",
      durationMinutes: 60,
      candidateDays: ["MON", "WED"],
      candidateStartHour: 10,
      candidateEndHour: 18,
    });
    expect(withDayCodes.success).toBe(true);
  });

  test("존재하지 않는 날짜(2026-02-30)와 15일 초과 후보는 거부한다", () => {
    const invalidDate = createScheduleSchema.safeParse({
      title: "잘못된 날짜 테스트",
      durationMinutes: 60,
      candidateDays: ["2026-02-30"],
      candidateStartHour: 10,
      candidateEndHour: 18,
    });
    expect(invalidDate.success).toBe(false);

    const tooManyDates = createScheduleSchema.safeParse({
      title: "너무 긴 후보 테스트",
      durationMinutes: 60,
      candidateDays: Array.from(
        { length: 15 },
        (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`,
      ),
      candidateStartHour: 10,
      candidateEndHour: 18,
    });
    expect(tooManyDates.success).toBe(false);
  });

  test("submitAvailabilitySchema는 날짜 키 슬롯도 유효하게 파싱한다", () => {
    const parsed = submitAvailabilitySchema.safeParse({
      name: "민지",
      available: [{ day: "2026-12-05", startHour: 19, endHour: 21 }],
    });
    expect(parsed.success).toBe(true);
  });
});
