// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { HostSchedule } from "@/lib/schedules/store";

const getScheduleResultMock = vi.fn();
const generateScheduleInsightMock = vi.fn();

vi.mock("@/lib/schedules/store", () => ({
  getScheduleResult: (...args: unknown[]) => getScheduleResultMock(...args),
}));

vi.mock("@/lib/gemini/insight", async () => {
  const actual = await vi.importActual<typeof import("@/lib/gemini/insight")>(
    "@/lib/gemini/insight",
  );
  return {
    ...actual,
    generateScheduleInsight: (...args: unknown[]) =>
      generateScheduleInsightMock(...args),
  };
});

import { GET } from "../route";

function makeSchedule(overrides: Partial<HostSchedule> = {}): HostSchedule {
  return {
    id: "sched-insight-1",
    title: "캡스톤 디자인 회의",
    durationMinutes: 60,
    candidateDays: ["MON", "WED"],
    candidateStartHour: 9,
    candidateEndHour: 18,
    participantCount: 3,
    status: "open",
    createdAt: "2026-12-01T00:00:00.000Z",
    participants: [
      {
        id: "p1",
        name: "민지",
        available: [
          { day: "MON", startHour: 10, endHour: 12 },
          { day: "WED", startHour: 14, endHour: 16 },
        ],
        submittedAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: "p2",
        name: "준호",
        available: [
          { day: "MON", startHour: 10, endHour: 12 },
          { day: "WED", startHour: 14, endHour: 16 },
        ],
        submittedAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: "p3",
        name: "서연",
        available: [
          { day: "MON", startHour: 10, endHour: 12 },
          { day: "WED", startHour: 14, endHour: 16 },
        ],
        submittedAt: "2026-12-01T00:00:00.000Z",
      },
    ],
    commonSlots: [
      { day: "MON", startHour: 10, endHour: 12 },
      { day: "WED", startHour: 14, endHour: 16 },
    ],
    ...overrides,
  };
}

describe("GET /api/schedules/[id]/insight", () => {
  beforeEach(() => {
    getScheduleResultMock.mockReset();
    generateScheduleInsightMock.mockReset();
  });

  test("존재하지 않는 모임은 404를 반환한다", async () => {
    getScheduleResultMock.mockResolvedValue(null);

    const res = await GET(
      new NextRequest("http://localhost:4000/api/schedules/missing/insight"),
      { params: Promise.resolve({ id: "missing" }) },
    );

    expect(res.status).toBe(404);
  });

  test("공통 시간과 대안 시간이 모두 없으면 insight: null을 반환한다", async () => {
    getScheduleResultMock.mockResolvedValue(
      makeSchedule({
        participantCount: 2,
        participants: [
          {
            id: "p1",
            name: "민지",
            available: [{ day: "MON", startHour: 9, endHour: 10 }],
            submittedAt: "2026-12-01T00:00:00.000Z",
          },
          {
            id: "p2",
            name: "준호",
            available: [{ day: "WED", startHour: 15, endHour: 16 }],
            submittedAt: "2026-12-01T00:00:00.000Z",
          },
        ],
        commonSlots: [],
      }),
    );

    const res = await GET(
      new NextRequest(
        "http://localhost:4000/api/schedules/sched-insight-1/insight",
      ),
      { params: Promise.resolve({ id: "sched-insight-1" }) },
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      insight: null,
      source: null,
      fallbackSlots: [],
    });
    expect(generateScheduleInsightMock).not.toHaveBeenCalled();
  });

  test("Gemini가 응답하면 source: gemini로 해설을 반환한다", async () => {
    getScheduleResultMock.mockResolvedValue(makeSchedule());
    generateScheduleInsightMock.mockResolvedValue(
      "월요일 오전이 가장 좋고, 일정 조정 시 수요일 오후를 차선책으로 고를 수 있습니다.",
    );

    const res = await GET(
      new NextRequest(
        "http://localhost:4000/api/schedules/sched-insight-1/insight",
      ),
      { params: Promise.resolve({ id: "sched-insight-1" }) },
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      insight: "월요일 오전이 가장 좋고, 일정 조정 시 수요일 오후를 차선책으로 고를 수 있습니다.",
      source: "gemini",
      fallbackSlots: [],
    });
  });

  test("Gemini 호출이 null을 반환하면 사실 기반 summary 폴백을 반환한다", async () => {
    getScheduleResultMock.mockResolvedValue(makeSchedule());
    generateScheduleInsightMock.mockResolvedValue(null);

    const res = await GET(
      new NextRequest(
        "http://localhost:4000/api/schedules/sched-insight-1/insight",
      ),
      { params: Promise.resolve({ id: "sched-insight-1" }) },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe("summary");
    expect(body.insight).toContain("1순위 월요일 10:00-12:00");
    expect(body.insight).toContain("차선책으로 수요일 14:00-16:00");
    expect(body.fallbackSlots).toEqual([]);
  });

  test("전원 가능 시간이 없을 때 최다 참석 대안 시간을 계산해 Gemini 입력과 응답에 포함한다", async () => {
    getScheduleResultMock.mockResolvedValue(
      makeSchedule({
        participantCount: 3,
        participants: [
          {
            id: "p1",
            name: "민지",
            available: [{ day: "MON", startHour: 10, endHour: 12 }],
            submittedAt: "2026-12-01T00:00:00.000Z",
          },
          {
            id: "p2",
            name: "준호",
            available: [{ day: "MON", startHour: 10, endHour: 12 }],
            submittedAt: "2026-12-01T00:00:00.000Z",
          },
          {
            id: "p3",
            name: "서연",
            available: [{ day: "WED", startHour: 15, endHour: 17 }],
            submittedAt: "2026-12-01T00:00:00.000Z",
          },
        ],
        commonSlots: [],
      }),
    );
    generateScheduleInsightMock.mockResolvedValue(null);

    const res = await GET(
      new NextRequest(
        "http://localhost:4000/api/schedules/sched-insight-1/insight",
      ),
      { params: Promise.resolve({ id: "sched-insight-1" }) },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(generateScheduleInsightMock).toHaveBeenCalledWith(
      expect.objectContaining({
        recommendedSlots: [],
        fallbackSlots: [
          expect.objectContaining({
            slot: { day: "MON", startHour: 10, endHour: 12 },
            availableCount: 2,
            totalCount: 3,
            absentNames: ["서연"],
          }),
        ],
      }),
    );
    expect(body.source).toBe("summary");
    expect(body.insight).toContain("서연");
    expect(body.fallbackSlots).toHaveLength(1);
    expect(body.fallbackSlots[0].availableCount).toBe(2);
  });
});
