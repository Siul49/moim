import { describe, expect, test } from "vitest";
import {
  MAX_CANDIDATE_DATE_COUNT,
  buildMonthCalendarCells,
  buildPresetDateKeys,
  buildUpcomingDateKeys,
  resolveInitialDatesFromDraft,
  toggleDateSelection,
} from "../date-picker";

describe("date-picker utilities", () => {
  const fixedToday = new Date(2026, 11, 2, 11, 0, 0); // 2026-12-02 (수)

  test("buildMonthCalendarCells는 주간 격자를 만들고 과거·오늘 상태를 표시한다", () => {
    const cells = buildMonthCalendarCells(2026, 11, fixedToday);
    expect(cells.length % 7).toBe(0);
    expect(cells.length).toBeGreaterThanOrEqual(35);

    const dec1 = cells.find((c) => c.dateKey === "2026-12-01");
    const dec2 = cells.find((c) => c.dateKey === "2026-12-02");
    const dec3 = cells.find((c) => c.dateKey === "2026-12-03");

    expect(dec1).toMatchObject({
      isCurrentMonth: true,
      isPast: true,
      isToday: false,
    });
    expect(dec2).toMatchObject({
      isCurrentMonth: true,
      isPast: false,
      isToday: true,
    });
    expect(dec3).toMatchObject({
      isCurrentMonth: true,
      isPast: false,
      isToday: false,
    });
  });

  test("buildUpcomingDateKeys와 buildPresetDateKeys가 정확한 DateKey 배열을 생성한다", () => {
    expect(buildUpcomingDateKeys(3, fixedToday)).toEqual([
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
    ]);

    expect(buildPresetDateKeys("next5", fixedToday)).toEqual([
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);

    // 2026-12-02(수) ~ 12-08(화) 중 평일
    expect(buildPresetDateKeys("weekdays", fixedToday)).toEqual([
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-07",
      "2026-12-08",
    ]);

    // 2026-12-02(수) ~ 12-08(화) 중 주말
    expect(buildPresetDateKeys("weekend", fixedToday)).toEqual([
      "2026-12-05",
      "2026-12-06",
    ]);
  });

  test("toggleDateSelection은 날짜 추가·제거 시 오름차순 정렬하고 14일 상한을 지킨다", () => {
    const added = toggleDateSelection(["2026-12-05"], "2026-12-03");
    expect(added).toEqual({
      dates: ["2026-12-03", "2026-12-05"],
      limitReached: false,
    });

    const removed = toggleDateSelection(added.dates, "2026-12-03");
    expect(removed).toEqual({
      dates: ["2026-12-05"],
      limitReached: false,
    });

    const fullDates = buildUpcomingDateKeys(MAX_CANDIDATE_DATE_COUNT, fixedToday);
    const overflow = toggleDateSelection(fullDates, "2026-12-30");
    expect(overflow.limitReached).toBe(true);
    expect(overflow.dates).toHaveLength(MAX_CANDIDATE_DATE_COUNT);
  });

  test("resolveInitialDatesFromDraft는 미래 날짜를 유지하고 과거 날짜·레거시 요일을 다가오는 날짜로 변환한다", () => {
    expect(
      resolveInitialDatesFromDraft(["2026-12-10", "2026-11-30"], fixedToday),
    ).toEqual(["2026-12-10"]);

    expect(resolveInitialDatesFromDraft(["SAT", "SUN"], fixedToday)).toEqual([
      "2026-12-05",
      "2026-12-06",
    ]);

    expect(resolveInitialDatesFromDraft(undefined, fixedToday)).toEqual([
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
    ]);
  });
});
