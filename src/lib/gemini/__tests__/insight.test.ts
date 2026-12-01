import { describe, expect, test, vi } from "vitest";
import {
  buildFallbackInsightSummary,
  buildInsightPrompt,
  generateScheduleInsight,
  type ScheduleInsightInput,
} from "../insight";

const BASE_PARTICIPANTS = [
  { name: "민지", available: [{ day: "MON" as const, startHour: 10, endHour: 12 }] },
  { name: "준호", available: [{ day: "MON" as const, startHour: 10, endHour: 12 }] },
  { name: "서연", available: [{ day: "MON" as const, startHour: 10, endHour: 12 }] },
];

describe("buildInsightPrompt", () => {
  test("추천 시간이 2개 이상이면 1순위와 2순위 차선책을 비교하는 지시문을 포함한다", () => {
    const prompt = buildInsightPrompt({
      title: "캡스톤 주간 회의",
      durationMinutes: 60,
      participantCount: 3,
      recommendedSlots: [
        { day: "MON", startHour: 10, endHour: 13 },
        { day: "WED", startHour: 14, endHour: 16 },
      ],
      participants: BASE_PARTICIPANTS,
    });

    expect(prompt).toContain("1순위 추천 시간이 좋은 이유와 2순위 차선책과의 차이를 비교");
    expect(prompt).toContain("1순위: 월요일 10:00-13:00 (3시간)");
    expect(prompt).toContain("2순위: 수요일 14:00-16:00 (2시간)");
  });

  test("추천 시간이 1개이면 유일한 공통 시간에 대한 설명 지시문을 포함한다", () => {
    const prompt = buildInsightPrompt({
      title: "스터디 OT",
      durationMinutes: 60,
      participantCount: 3,
      recommendedSlots: [{ day: "MON", startHour: 10, endHour: 12 }],
      participants: BASE_PARTICIPANTS,
    });

    expect(prompt).toContain("전원 가능한 유일한 1순위 추천 시간");
    expect(prompt).toContain("1순위: 월요일 10:00-12:00 (2시간)");
  });

  test("공통 시간이 없고 대안 시간만 있으면 최다 참석 대안과 불참자 명단을 프롬프트에 포함한다", () => {
    const prompt = buildInsightPrompt({
      title: "팀플 회의",
      durationMinutes: 60,
      participantCount: 4,
      recommendedSlots: [],
      fallbackSlots: [
        {
          slot: { day: "TUE", startHour: 15, endHour: 17 },
          availableNames: ["민지", "준호", "서연"],
          absentNames: ["현우"],
          availableCount: 3,
          totalCount: 4,
        },
      ],
      participants: BASE_PARTICIPANTS,
    });

    expect(prompt).toContain("[최다 참석 대안 시간]");
    expect(prompt).toContain("대안 1: 화요일 15:00-17:00 (2시간) - 3/4명 가능 (불참: 현우)");
    expect(prompt).toContain("조율이 필요한 불참자 이름");
  });
});

describe("generateScheduleInsight", () => {
  test("정상 응답 시 따옴표와 줄바꿈을 정리해 반환하고 thinkingBudget: 0과 키 헤더를 전송한다", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: '"월요일 오전에 모두 3시간 여유가 있고,\n수요일 오후를 차선책으로 쓸 수 있습니다."' }],
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const input: ScheduleInsightInput = {
      title: "캡스톤 회의",
      durationMinutes: 60,
      participantCount: 3,
      recommendedSlots: [
        { day: "MON", startHour: 10, endHour: 13 },
        { day: "WED", startHour: 14, endHour: 16 },
      ],
      participants: BASE_PARTICIPANTS,
    };

    const result = await generateScheduleInsight(input, {
      fetcher: fetcher as unknown as typeof fetch,
      apiKey: " test-key \n",
      model: "gemini-2.5-flash",
    });

    expect(result).toBe(
      "월요일 오전에 모두 3시간 여유가 있고, 수요일 오후를 차선책으로 쓸 수 있습니다.",
    );
    expect(fetcher).toHaveBeenCalledTimes(1);

    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    );
    expect((init as RequestInit).headers).toEqual({
      "Content-Type": "application/json",
      "x-goog-api-key": "test-key",
    });
    const parsedBody = JSON.parse((init as RequestInit).body as string);
    expect(parsedBody.generationConfig.thinkingConfig).toEqual({
      thinkingBudget: 0,
    });
  });

  test("recommendedSlots가 비어 있어도 fallbackSlots가 있으면 Gemini를 호출한다", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: "화요일 15시에 4명 중 3명이 모일 수 있으며 현우 님 일정 확인이 필요합니다." }],
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const result = await generateScheduleInsight(
      {
        title: "팀 회의",
        durationMinutes: 60,
        participantCount: 4,
        recommendedSlots: [],
        fallbackSlots: [
          {
            slot: { day: "TUE", startHour: 15, endHour: 17 },
            availableNames: ["민지", "준호", "서연"],
            absentNames: ["현우"],
            availableCount: 3,
            totalCount: 4,
          },
        ],
        participants: BASE_PARTICIPANTS,
      },
      { fetcher: fetcher as unknown as typeof fetch, apiKey: "test-key" },
    );

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result).toContain("화요일 15시");
  });

  test("API 키 미설정, 추천/대안 부재, HTTP 오류, 네트워크 실패 시 throw 없이 null을 반환한다", async () => {
    const fetcher = vi.fn();

    expect(
      await generateScheduleInsight(
        {
          title: "회의",
          durationMinutes: 60,
          participantCount: 3,
          recommendedSlots: [{ day: "MON", startHour: 10, endHour: 12 }],
          participants: BASE_PARTICIPANTS,
        },
        { fetcher: fetcher as unknown as typeof fetch, apiKey: "" },
      ),
    ).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();

    expect(
      await generateScheduleInsight(
        {
          title: "회의",
          durationMinutes: 60,
          participantCount: 3,
          recommendedSlots: [],
          fallbackSlots: [],
          participants: BASE_PARTICIPANTS,
        },
        { fetcher: fetcher as unknown as typeof fetch, apiKey: "test-key" },
      ),
    ).toBeNull();

    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    fetcher.mockResolvedValueOnce(new Response("error", { status: 500 }));
    expect(
      await generateScheduleInsight(
        {
          title: "회의",
          durationMinutes: 60,
          participantCount: 3,
          recommendedSlots: [{ day: "MON", startHour: 10, endHour: 12 }],
          participants: BASE_PARTICIPANTS,
        },
        { fetcher: fetcher as unknown as typeof fetch, apiKey: "test-key" },
      ),
    ).toBeNull();

    fetcher.mockRejectedValueOnce(new Error("network down"));
    expect(
      await generateScheduleInsight(
        {
          title: "회의",
          durationMinutes: 60,
          participantCount: 3,
          recommendedSlots: [{ day: "MON", startHour: 10, endHour: 12 }],
          participants: BASE_PARTICIPANTS,
        },
        { fetcher: fetcher as unknown as typeof fetch, apiKey: "test-key" },
      ),
    ).toBeNull();
    errSpy.mockRestore();
  });
});

describe("buildFallbackInsightSummary", () => {
  test("추천 시간이 2개 이상이면 1순위와 2순위 차선책을 비교 요약한다", () => {
    const summary = buildFallbackInsightSummary({
      title: "회의",
      durationMinutes: 60,
      participantCount: 4,
      recommendedSlots: [
        { day: "MON", startHour: 10, endHour: 13 },
        { day: "THU", startHour: 15, endHour: 17 },
      ],
      participants: BASE_PARTICIPANTS,
    });

    expect(summary).toBe(
      "1순위 월요일 10:00-13:00은 4명 전원이 가능(3시간)하며, 일정 조정이 필요하면 차선책으로 목요일 15:00-17:00(2시간)을 선택할 수 있습니다.",
    );
  });

  test("추천 시간이 1개이면 유일한 공통 시간 요약을 반환한다", () => {
    const summary = buildFallbackInsightSummary({
      title: "회의",
      durationMinutes: 60,
      participantCount: 3,
      recommendedSlots: [{ day: "FRI", startHour: 18, endHour: 20 }],
      participants: BASE_PARTICIPANTS,
    });

    expect(summary).toBe(
      "금요일 18:00-20:00이 3명 전원이 함께 모일 수 있는 유일한 공통 시간(2시간)입니다.",
    );
  });

  test("대안 시간만 1개 또는 2개 이상일 때 불참자 안내 포함 요약을 반환하며 3명 이상 불참 시 축약한다", () => {
    const singleFallback = buildFallbackInsightSummary({
      title: "회의",
      durationMinutes: 60,
      participantCount: 5,
      recommendedSlots: [],
      fallbackSlots: [
        {
          slot: { day: "TUE", startHour: 14, endHour: 16 },
          availableNames: ["민지", "준호"],
          absentNames: ["서연", "현우", "지훈"],
          availableCount: 2,
          totalCount: 5,
        },
      ],
      participants: BASE_PARTICIPANTS,
    });
    expect(singleFallback).toBe(
      "전원 가능 시간은 없지만 화요일 14:00-16:00이 5명 중 2명으로 불참자가 가장 적습니다(서연, 현우 외 1명 일정 조율 필요).",
    );

    const multiFallback = buildFallbackInsightSummary({
      title: "회의",
      durationMinutes: 60,
      participantCount: 4,
      recommendedSlots: [],
      fallbackSlots: [
        {
          slot: { day: "MON", startHour: 10, endHour: 12 },
          availableNames: ["민지", "준호", "서연"],
          absentNames: ["현우"],
          availableCount: 3,
          totalCount: 4,
        },
        {
          slot: { day: "WED", startHour: 14, endHour: 16 },
          availableNames: ["민지", "현우"],
          absentNames: ["준호", "서연"],
          availableCount: 2,
          totalCount: 4,
        },
      ],
      participants: BASE_PARTICIPANTS,
    });
    expect(multiFallback).toBe(
      "전원 가능 시간은 없지만 월요일 10:00-12:00에 4명 중 3명이 참석할 수 있습니다(불참: 현우). 대안으로 수요일 14:00-16:00(2명 가능)도 검토할 수 있습니다.",
    );
  });

  test("추천 시간과 대안 시간이 모두 없으면 null을 반환한다", () => {
    expect(
      buildFallbackInsightSummary({
        title: "회의",
        durationMinutes: 60,
        participantCount: 1,
        recommendedSlots: [],
        fallbackSlots: [],
        participants: BASE_PARTICIPANTS.slice(0, 1),
      }),
    ).toBeNull();
  });
});
