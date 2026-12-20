import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import type { PublicSchedule } from "@/lib/schedules/store";
import {
  buildOgCacheVersion,
  buildScheduleMetadata,
  buildScheduleOgViewModel,
  formatCandidateDaysSummary,
  formatDurationLabel,
  getAppBaseUrl,
  truncateText,
} from "../schedule-og";

const sampleSchedule = (overrides: Partial<PublicSchedule> = {}): PublicSchedule => ({
  id: "sched-1",
  title: "팀 저녁 약속",
  durationMinutes: 90,
  candidateDays: ["2026-12-05", "2026-12-06", "2026-12-07"],
  candidateStartHour: 18,
  candidateEndHour: 22,
  participantCount: 2,
  status: "open",
  createdAt: "2026-12-01T00:00:00Z",
  ...overrides,
});

describe("OG ViewModel & Metadata Formal Invariants (I17)", () => {
  test("연속 날짜·평일·주말 요약 및 소요시간/말줄임 포맷", () => {
    expect(formatCandidateDaysSummary(["2026-12-05", "2026-12-06", "2026-12-07"])).toBe("12/5(토)~12/7(월)");
    expect(formatCandidateDaysSummary(["MON", "TUE", "WED", "THU", "FRI"])).toBe("평일 (월~금)");
    expect(formatCandidateDaysSummary(["SAT", "SUN"])).toBe("주말 (토·일)");
    expect(formatDurationLabel(90)).toBe("1시간 30분");
    expect(getAppBaseUrl({ NEXT_PUBLIC_BASE_URL: "https://moim.app/path" })).toBe("https://moim.app");
    expect(buildScheduleOgViewModel(null).isFallback).toBe(true);
  });

  test("I17: buildScheduleMetadata는 hostToken을 URL에 절대 노출하지 않으며 캐시 버전은 결정적이고 상태 변화에 민감", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 2, maxLength: 60 }),
        fc.integer({ min: 0, max: 50 }),
        fc.constantFrom<"open" | "confirmed">("open", "confirmed"),
        (title, participantCount, status) => {
          const sched = sampleSchedule({
            title,
            participantCount,
            status,
            confirmedSlot: status === "confirmed" ? { day: "2026-12-05", startHour: 19, endHour: 21 } : undefined,
          });
          const meta = buildScheduleMetadata(sched, sched.id, "https://moim.app");
          const ogUrl = String(meta.openGraph?.url ?? "");
          const ogImg = Array.isArray(meta.openGraph?.images)
            ? String((meta.openGraph.images[0] as { url?: string })?.url ?? "")
            : "";

          expect(ogUrl).not.toContain("hostToken");
          expect(ogImg).not.toContain("hostToken");
          expect(buildOgCacheVersion(sched)).toBe(buildOgCacheVersion(sched));
          expect(buildOgCacheVersion(sched)).not.toBe(
            buildOgCacheVersion({ ...sched, participantCount: participantCount + 1 }),
          );
          expect(truncateText(title, 34).length).toBeLessThanOrEqual(34);
        },
      ),
      { numRuns: 150 },
    );
  });
});
