import { describe, expect, test } from "vitest";
import {
  expandTimeSlotsToKeys,
  findMyParticipant,
  formatDayWithDate,
  type HostSchedule,
} from "../types";

describe("schedule room helper functions", () => {
  test("formatDayWithDate는 날짜 키와 레거시 요일 코드를 읽기 좋게 포맷한다", () => {
    expect(formatDayWithDate("2026-12-05")).toBe("12/5(토)");
    expect(formatDayWithDate("MON")).toMatch(/^월요일 \d+\/\d+$/);
  });

  test("expandTimeSlotsToKeys는 연속 시간 슬롯을 중복 없이 시간별 키 배열로 펼친다", () => {
    expect(
      expandTimeSlotsToKeys([
        { day: "2026-12-05", startHour: 19, endHour: 22 },
        { day: "2026-12-05", startHour: 20, endHour: 21 },
        { day: "2026-12-06", startHour: 10, endHour: 11 },
      ]),
    ).toEqual([
      "2026-12-05-19",
      "2026-12-05-20",
      "2026-12-05-21",
      "2026-12-06-10",
    ]);
  });

  test("findMyParticipant는 userId를 우선 매칭하고 없으면 이름으로 매칭한다", () => {
    const hostSchedule: HostSchedule = {
      id: "sched-1",
      title: "저녁 약속",
      durationMinutes: 120,
      candidateDays: ["2026-12-05"],
      candidateStartHour: 18,
      candidateEndHour: 22,
      participantCount: 2,
      status: "open",
      participants: [
        {
          id: "p1",
          name: "민지",
          userId: "user-1",
          available: [{ day: "2026-12-05", startHour: 19, endHour: 21 }],
          submittedAt: "2026-12-02T00:00:00.000Z",
        },
        {
          id: "p2",
          name: "준호",
          userId: null,
          available: [{ day: "2026-12-05", startHour: 20, endHour: 22 }],
          submittedAt: "2026-12-02T00:00:00.000Z",
        },
      ],
      commonSlots: [{ day: "2026-12-05", startHour: 20, endHour: 21 }],
    };

    expect(
      findMyParticipant(hostSchedule, {
        userId: "user-1",
        submittedName: "다른이름",
      })?.id,
    ).toBe("p1");

    expect(
      findMyParticipant(hostSchedule, { submittedName: " 준호 " })?.id,
    ).toBe("p2");

    expect(
      findMyParticipant(hostSchedule, { submittedName: "없는사람" }),
    ).toBeNull();
  });
});
