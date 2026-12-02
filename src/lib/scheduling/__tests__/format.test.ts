import { describe, expect, it } from "vitest";
import {
  DAY_CODE_TO_JS_DAY,
  DAY_LABELS,
  DAY_ORDER,
  DAY_SHORT_LABELS,
  addDays,
  compareDayKeys,
  formatDateKeyFromParts,
  formatDayLabel,
  formatDayShortLabel,
  formatHour,
  formatSlot,
  getDayCodeForKey,
  isDateKey,
  isDayCode,
  isScheduleDayKey,
  parseDateKey,
  sortDayKeys,
  startOfToday,
  toDateKey,
} from "../format";

describe("scheduling format helpers", () => {
  it("요일 순서와 라벨·JS 요일 매핑이 일관적이다", () => {
    expect(DAY_ORDER).toEqual(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]);
    expect(DAY_LABELS.MON).toBe("월요일");
    expect(DAY_LABELS.SUN).toBe("일요일");
    expect(DAY_SHORT_LABELS.MON).toBe("월");
    expect(DAY_SHORT_LABELS.SUN).toBe("일");
    expect(DAY_CODE_TO_JS_DAY.SUN).toBe(0);
    expect(DAY_CODE_TO_JS_DAY.MON).toBe(1);
    expect(DAY_CODE_TO_JS_DAY.SAT).toBe(6);
  });

  it("formatHour와 formatSlot은 2자리 시 포맷과 요일/날짜 라벨을 조합한다", () => {
    expect(formatHour(9)).toBe("09:00");
    expect(formatHour(14)).toBe("14:00");
    expect(formatSlot({ day: "MON", startHour: 10, endHour: 12 })).toBe(
      "월요일 10:00-12:00",
    );
    expect(formatSlot({ day: "2026-12-05", startHour: 19, endHour: 21 })).toBe(
      "12월 5일 (토) 19:00-21:00",
    );
  });

  it("날짜 키 검증·파싱·정렬·포맷을 정확히 처리한다", () => {
    expect(isDayCode("MON")).toBe(true);
    expect(isDayCode("2026-12-05")).toBe(false);

    expect(isDateKey("2028-02-29")).toBe(true);
    expect(isDateKey("2026-02-29")).toBe(false);
    expect(isDateKey("2026-02-30")).toBe(false);
    expect(isDateKey("2026-13-01")).toBe(false);
    expect(isDateKey("MON")).toBe(false);

    expect(isScheduleDayKey("MON")).toBe(true);
    expect(isScheduleDayKey("2026-12-05")).toBe(true);
    expect(isScheduleDayKey("2026-02-30")).toBe(false);

    expect(parseDateKey("2026-12-05")).toEqual({
      year: 2026,
      month: 12,
      day: 5,
      dayCode: "SAT",
    });
    expect(parseDateKey("2026-02-30")).toBeNull();

    expect(formatDateKeyFromParts(2026, 12, 5)).toBe("2026-12-05");
    expect(toDateKey(new Date(2026, 11, 5, 23, 0))).toBe("2026-12-05");
    expect(getDayCodeForKey("2026-12-05")).toBe("SAT");
    expect(getDayCodeForKey("FRI")).toBe("FRI");

    expect(compareDayKeys("2026-12-05", "MON")).toBe(-1);
    expect(sortDayKeys(["2026-12-10", "2026-12-05", "2026-12-10"])).toEqual([
      "2026-12-05",
      "2026-12-10",
    ]);
    expect(formatDayLabel("2026-12-05")).toBe("12월 5일 (토)");
    expect(formatDayShortLabel("2026-12-05")).toBe("12/5(토)");
  });

  it("startOfToday와 addDays는 원본 Date를 변경하지 않고 새 Date를 반환한다", () => {
    const base = new Date(2026, 11, 1, 15, 30, 45, 500);
    const midnight = startOfToday(base);

    expect(midnight.getFullYear()).toBe(2026);
    expect(midnight.getMonth()).toBe(11);
    expect(midnight.getDate()).toBe(1);
    expect(midnight.getHours()).toBe(0);
    expect(midnight.getMinutes()).toBe(0);
    expect(midnight.getSeconds()).toBe(0);
    expect(base.getHours()).toBe(15);

    const plusThree = addDays(midnight, 3);
    expect(plusThree.getDate()).toBe(4);
    expect(midnight.getDate()).toBe(1);
  });
});
