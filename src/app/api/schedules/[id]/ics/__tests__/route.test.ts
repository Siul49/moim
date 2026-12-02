// @vitest-environment node
import { describe, expect, test, vi, beforeEach } from "vitest";
import type { HostSchedule } from "@/lib/schedules/store";

const getScheduleResultMock = vi.fn();

vi.mock("@/lib/schedules/store", () => ({
  getScheduleResult: (...args: unknown[]) => getScheduleResultMock(...args),
}));

import { GET } from "../route";

function makeHostSchedule(overrides: Partial<HostSchedule> = {}): HostSchedule {
  return {
    id: "sched-ics-1",
    title: "캡스톤 디자인 회의",
    durationMinutes: 120,
    candidateDays: ["FRI"],
    candidateStartHour: 18,
    candidateEndHour: 22,
    participantCount: 2,
    status: "confirmed",
    confirmedSlot: { day: "FRI", startHour: 19, endHour: 21 },
    createdAt: "2026-11-29T00:00:00.000Z",
    participants: [
      {
        id: "p1",
        name: "민지",
        available: [{ day: "FRI", startHour: 19, endHour: 21 }],
        submittedAt: "2026-11-29T00:00:00.000Z",
      },
      {
        id: "p2",
        name: "준호",
        available: [{ day: "FRI", startHour: 19, endHour: 22 }],
        submittedAt: "2026-11-29T00:00:00.000Z",
      },
    ],
    commonSlots: [{ day: "FRI", startHour: 19, endHour: 21 }],
    ...overrides,
  };
}

describe("GET /api/schedules/[id]/ics", () => {
  beforeEach(() => {
    getScheduleResultMock.mockReset();
  });

  test("확정된 모임에 대해 RFC 5545 표준 .ics 응답과 Content-Disposition 헤더를 반환한다", async () => {
    getScheduleResultMock.mockResolvedValue(makeHostSchedule());

    const res = await GET(
      new Request("http://localhost:4000/api/schedules/sched-ics-1/ics"),
      { params: Promise.resolve({ id: "sched-ics-1" }) },
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(
      "text/calendar; charset=utf-8",
    );
    expect(res.headers.get("content-disposition")).toContain(
      "filename*=UTF-8''",
    );

    const body = await res.text();
    expect(body).toContain("BEGIN:VCALENDAR\r\n");
    expect(body).toContain("METHOD:PUBLISH\r\n");
    expect(body).toContain("UID:moim-schedule-sched-ics-1@moim.app\r\n");
    expect(body).toContain("SUMMARY:캡스톤 디자인 회의\r\n");
    expect(body).toContain("END:VCALENDAR\r\n");
  });

  test("존재하지 않는 모임은 404를 반환한다", async () => {
    getScheduleResultMock.mockResolvedValue(null);

    const res = await GET(
      new Request("http://localhost:4000/api/schedules/missing/ics"),
      { params: Promise.resolve({ id: "missing" }) },
    );

    expect(res.status).toBe(404);
  });

  test("아직 확정되지 않은 모임은 409를 반환한다", async () => {
    getScheduleResultMock.mockResolvedValue(
      makeHostSchedule({ status: "open", confirmedSlot: undefined }),
    );

    const res = await GET(
      new Request("http://localhost:4000/api/schedules/open-1/ics"),
      { params: Promise.resolve({ id: "open-1" }) },
    );

    expect(res.status).toBe(409);
  });
});
