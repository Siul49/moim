import { describe, expect, it } from "vitest";
import {
  DAY_CODE_TO_JS_DAY,
  DAY_LABELS,
  DAY_ORDER,
  DAY_SHORT_LABELS,
  addDays,
  formatHour,
  formatSlot,
  startOfToday,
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

  it("formatHour와 formatSlot은 2자리 시 포맷과 요일 라벨을 조합한다", () => {
    expect(formatHour(9)).toBe("09:00");
    expect(formatHour(14)).toBe("14:00");
    expect(formatSlot({ day: "MON", startHour: 10, endHour: 12 })).toBe(
      "월요일 10:00-12:00",
    );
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
