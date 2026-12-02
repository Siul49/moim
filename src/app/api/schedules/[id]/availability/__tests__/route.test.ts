// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

const addParticipantAvailabilityMock = vi.fn();
const getSchedulePublicMock = vi.fn();
const getSessionMock = vi.fn();

vi.mock("@/lib/schedules/store", () => ({
  addParticipantAvailability: (...args: unknown[]) =>
    addParticipantAvailabilityMock(...args),
  getSchedulePublic: (...args: unknown[]) => getSchedulePublicMock(...args),
}));

vi.mock("@/lib/auth/session", () => ({
  getSession: (...args: unknown[]) => getSessionMock(...args),
}));

import { POST } from "../route";

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost:4000/api/schedules/sched-1/availability", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/schedules/[id]/availability", () => {
  beforeEach(() => {
    addParticipantAvailabilityMock.mockReset();
    getSchedulePublicMock.mockReset();
    getSessionMock.mockReset();
  });

  test("이름이 비어 있거나 available 배열이 비어 있으면 422를 반환한다", async () => {
    getSessionMock.mockResolvedValue(null);

    const emptyNameRes = await POST(
      makeRequest({
        name: "   ",
        available: [{ day: "MON", startHour: 10, endHour: 12 }],
      }),
      { params: Promise.resolve({ id: "sched-1" }) },
    );
    expect(emptyNameRes.status).toBe(422);

    const emptySlotsRes = await POST(
      makeRequest({
        name: "민지",
        available: [],
      }),
      { params: Promise.resolve({ id: "sched-1" }) },
    );
    expect(emptySlotsRes.status).toBe(422);
    expect(addParticipantAvailabilityMock).not.toHaveBeenCalled();
  });

  test("startHour가 endHour 이상인 잘못된 슬롯이면 422를 반환한다", async () => {
    getSessionMock.mockResolvedValue(null);

    const res = await POST(
      makeRequest({
        name: "민지",
        available: [{ day: "MON", startHour: 12, endHour: 10 }],
      }),
      { params: Promise.resolve({ id: "sched-1" }) },
    );

    expect(res.status).toBe(422);
    expect(addParticipantAvailabilityMock).not.toHaveBeenCalled();
  });

  test("존재하지 않는 모임이면 404를 반환한다", async () => {
    getSessionMock.mockResolvedValue(null);
    addParticipantAvailabilityMock.mockRejectedValue(
      new Error("schedule not found"),
    );

    const res = await POST(
      makeRequest({
        name: "민지",
        available: [{ day: "MON", startHour: 10, endHour: 12 }],
      }),
      { params: Promise.resolve({ id: "missing" }) },
    );

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "schedule not found" });
  });

  test("게스트 요청 시 바디의 임의 userId를 무시하고 userId: undefined로 저장한다", async () => {
    getSessionMock.mockResolvedValue(null);
    addParticipantAvailabilityMock.mockResolvedValue({
      id: "p1",
      name: "민지",
      available: [{ day: "MON", startHour: 10, endHour: 12 }],
      submittedAt: "2026-12-01T00:00:00.000Z",
    });
    getSchedulePublicMock.mockResolvedValue({ id: "sched-1", participantCount: 1 });

    const res = await POST(
      makeRequest({
        name: " 민지 ",
        available: [{ day: "MON", startHour: 10, endHour: 12 }],
        userId: "forged-user-id",
      }),
      { params: Promise.resolve({ id: "sched-1" }) },
    );

    expect(res.status).toBe(201);
    expect(addParticipantAvailabilityMock).toHaveBeenCalledWith("sched-1", {
      name: "민지",
      available: [{ day: "MON", startHour: 10, endHour: 12 }],
      userId: undefined,
    });
  });

  test("로그인 세션이 있으면 session.userId를 함께 전달한다", async () => {
    getSessionMock.mockResolvedValue({
      userId: "auth-user-42",
      email: "user@moim.kr",
    });
    addParticipantAvailabilityMock.mockResolvedValue({
      id: "p2",
      name: "준호",
      available: [{ day: "TUE", startHour: 14, endHour: 16 }],
      submittedAt: "2026-12-01T00:00:00.000Z",
      userId: "auth-user-42",
    });
    getSchedulePublicMock.mockResolvedValue({ id: "sched-1", participantCount: 2 });

    const res = await POST(
      makeRequest({
        name: "준호",
        available: [{ day: "TUE", startHour: 14, endHour: 16 }],
      }),
      { params: Promise.resolve({ id: "sched-1" }) },
    );

    expect(res.status).toBe(201);
    expect(addParticipantAvailabilityMock).toHaveBeenCalledWith("sched-1", {
      name: "준호",
      available: [{ day: "TUE", startHour: 14, endHour: 16 }],
      userId: "auth-user-42",
    });
  });
});
