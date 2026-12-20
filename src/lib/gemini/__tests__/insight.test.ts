import * as fc from "fast-check";
import { describe, expect, test, vi } from "vitest";
import {
  buildFallbackInsightSummary,
  buildInsightPrompt,
  generateScheduleInsight,
  type ScheduleInsightInput,
} from "../insight";

const baseInput: ScheduleInsightInput = {
  title: "팀 회식",
  durationMinutes: 120,
  participantCount: 3,
  recommendedSlots: [{ day: "2026-12-05", startHour: 18, endHour: 21 }],
  participants: [
    { name: "비밀참여자A", available: [{ day: "2026-12-05", startHour: 18, endHour: 21 }] },
  ],
};

describe("Gemini Insight Properties (Historical Bug #3)", () => {
  test("버그 #3: 공백·개행 포함 API 키 자동 trim, thinkingBudget=0, 따옴표·개행 정리", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 4, maxLength: 20 }).filter((s) => s.trim().length > 0),
        fc.constantFrom("", " ", "\n", " \r\n "),
        fc.string({ minLength: 2, maxLength: 40 }).filter((s) => s.replace(/["'`\s]/g, "").length > 0),
        async (coreKey, pad, bodyText) => {
          const fetcher = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
            const headers = init?.headers as Record<string, string>;
            expect(headers["x-goog-api-key"]).toBe(coreKey.trim());
            const reqBody = JSON.parse(String(init?.body));
            expect(reqBody.generationConfig.thinkingConfig.thinkingBudget).toBe(0);
            return new Response(
              JSON.stringify({ candidates: [{ content: { parts: [{ text: `"${bodyText}\n"` }] } }] }),
              { status: 200 },
            );
          }) as unknown as typeof fetch;

          const result = await generateScheduleInsight(baseInput, {
            apiKey: `${pad}${coreKey}${pad}`,
            fetcher,
          });
          expect(result).not.toBeNull();
          expect(result).not.toMatch(/^["'`]|["'`]$/);
          expect(result).not.toMatch(/[\r\n]/);
        },
      ),
      { numRuns: 50 },
    );
  });

  test("버그 #3: API 오류 시 예외 없이 null 반환 및 로그에 참여자 이름 미노출", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn(async () => new Response("error containing 비밀참여자A", { status: 500 })) as unknown as typeof fetch;

    const result = await generateScheduleInsight(baseInput, { apiKey: "test-key", fetcher });
    expect(result).toBeNull();
    expect(errSpy).toHaveBeenCalled();
    expect(errSpy.mock.calls.flat().join(" ")).not.toContain("비밀참여자A");
    errSpy.mockRestore();
  });

  test("buildFallbackInsightSummary 완전성: 추천 또는 대안 존재 시 비어 있지 않은 한국어 요약 반환", () => {
    expect(buildInsightPrompt(baseInput)).toContain("팀 회식");
    expect(buildFallbackInsightSummary({ ...baseInput, recommendedSlots: [], fallbackSlots: [] })).toBeNull();
    expect(buildFallbackInsightSummary(baseInput)).toContain("전원이 함께 모일 수 있는");
    expect(
      buildFallbackInsightSummary({
        ...baseInput,
        recommendedSlots: [],
        fallbackSlots: [
          {
            slot: { day: "2026-12-05", startHour: 19, endHour: 21 },
            availableNames: ["민지", "준호"],
            absentNames: ["수아"],
            availableCount: 2,
            totalCount: 3,
          },
        ],
      }),
    ).toContain("수아");
  });
});
