// @vitest-environment node
import { describe, expect, test, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import type { PublicSchedule } from "@/lib/schedules/store";

const getSchedulePublicMock = vi.fn();

vi.mock("@/lib/schedules/store", () => ({
  getSchedulePublic: (...args: unknown[]) => getSchedulePublicMock(...args),
}));

import { GET as getDefaultOg } from "../default/route";
import { GET as getScheduleOg } from "../schedule/[id]/route";
import { loadOgFonts } from "@/lib/og/card-template";

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];

async function expectValidPngResponse(response: Response) {
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("image/png");
  const buffer = new Uint8Array(await response.arrayBuffer());
  expect(buffer.byteLength).toBeGreaterThan(5000);
  expect(Array.from(buffer.slice(0, 4))).toEqual(PNG_MAGIC);
  return buffer;
}

describe("OG 이미지 Route Handlers", () => {
  beforeEach(() => {
    getSchedulePublicMock.mockReset();
  });

  test("로컬 Pretendard 서브셋 WOFF 폰트 2종(Medium/Bold)을 정상 로드한다", async () => {
    const fonts = await loadOgFonts();
    expect(fonts).toHaveLength(2);
    expect(fonts.map((f) => f.weight).sort()).toEqual([500, 700]);
    for (const font of fonts) {
      expect(font.data.byteLength).toBeGreaterThan(100_000);
    }
  });

  test("GET /api/og/default가 유효한 PNG 이미지를 반환한다", async () => {
    const res = await getDefaultOg();
    await expectValidPngResponse(res);
    expect(res.headers.get("cache-control")).toContain("s-maxage=604800");
  });

  test("GET /api/og/schedule/[id]가 조율 중 모임의 동적 PNG를 렌더링한다", async () => {
    const schedule: PublicSchedule = {
      id: "sched-open-1",
      title: "소프트웨어공학 팀플 킥오프",
      durationMinutes: 60,
      candidateDays: ["MON", "WED", "FRI"],
      candidateStartHour: 13,
      candidateEndHour: 20,
      participantCount: 4,
      status: "open",
      createdAt: "2026-11-29T00:00:00.000Z",
    };
    getSchedulePublicMock.mockResolvedValue(schedule);

    const req = new NextRequest(
      "http://localhost:4000/api/og/schedule/sched-open-1?v=abc123",
    );
    const res = await getScheduleOg(req, {
      params: Promise.resolve({ id: "sched-open-1" }),
    });

    await expectValidPngResponse(res);
    expect(res.headers.get("cache-control")).toContain("s-maxage=3600");
  });

  test("GET /api/og/schedule/[id]가 확정 모임의 동적 PNG를 렌더링한다", async () => {
    const schedule: PublicSchedule = {
      id: "sched-confirmed-1",
      title: "동아리 정기 회식",
      durationMinutes: 120,
      candidateDays: ["FRI", "SAT"],
      candidateStartHour: 18,
      candidateEndHour: 23,
      participantCount: 7,
      status: "confirmed",
      confirmedSlot: { day: "FRI", startHour: 19, endHour: 21 },
      createdAt: "2026-11-29T00:00:00.000Z",
    };
    getSchedulePublicMock.mockResolvedValue(schedule);

    const req = new NextRequest(
      "http://localhost:4000/api/og/schedule/sched-confirmed-1?v=xyz789",
    );
    const res = await getScheduleOg(req, {
      params: Promise.resolve({ id: "sched-confirmed-1" }),
    });

    await expectValidPngResponse(res);
  });

  test("DB 조회 에러나 미존재 ID여도 500 대신 기본 폴백 PNG를 반환한다", async () => {
    getSchedulePublicMock.mockRejectedValueOnce(new Error("DB offline"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const req = new NextRequest(
        "http://localhost:4000/api/og/schedule/unknown-id",
      );
      const res = await getScheduleOg(req, {
        params: Promise.resolve({ id: "unknown-id" }),
      });

      await expectValidPngResponse(res);
      expect(res.headers.get("cache-control")).toContain("max-age=60");
    } finally {
      consoleSpy.mockRestore();
    }
  });
});
