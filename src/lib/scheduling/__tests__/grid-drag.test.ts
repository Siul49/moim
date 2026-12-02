import { describe, expect, test } from "vitest";
import type { DayCode, ScheduleDayKey } from "@/types/schedule";
import {
  applyRectDragSelection,
  computeRectSlotKeys,
  formatDragRangeLabel,
  makeSlotKey,
  parseSlotKey,
} from "../grid-drag";

const WEEKDAYS: DayCode[] = ["MON", "TUE", "WED", "THU", "FRI"];
const DATE_DAYS: ScheduleDayKey[] = ["2026-12-05", "2026-12-06", "2026-12-07"];
const HOURS = [9, 10, 11, 12, 13, 14];

describe("parseSlotKey / makeSlotKey", () => {
  test("유효한 슬롯 키를 파싱하고 잘못된 키는 null을 반환한다", () => {
    expect(makeSlotKey("MON", 9)).toBe("MON-9");
    expect(makeSlotKey("2026-12-05", 19)).toBe("2026-12-05-19");
    expect(parseSlotKey("MON-9")).toEqual({ day: "MON", hour: 9 });
    expect(parseSlotKey("SUN-23")).toEqual({ day: "SUN", hour: 23 });
    expect(parseSlotKey("2026-12-05-19")).toEqual({
      day: "2026-12-05",
      hour: 19,
    });
    expect(parseSlotKey("2026-02-30-19")).toBeNull();
    expect(parseSlotKey("MON-24")).toBeNull();
    expect(parseSlotKey("INVALID-10")).toBeNull();
    expect(parseSlotKey("")).toBeNull();
  });
});

describe("computeRectSlotKeys", () => {
  test("대각선 드래그 시 중간 셀 누락 없이 직사각형 전체를 반환한다", () => {
    const keys = computeRectSlotKeys({
      days: WEEKDAYS,
      hours: HOURS,
      anchorKey: "MON-10",
      currentKey: "WED-12",
    });

    expect(keys).toEqual([
      "MON-10",
      "MON-11",
      "MON-12",
      "TUE-10",
      "TUE-11",
      "TUE-12",
      "WED-10",
      "WED-11",
      "WED-12",
    ]);
  });

  test("역방향(우하단 → 좌상단) 드래그도 동일한 직사각형을 계산한다", () => {
    const keys = computeRectSlotKeys({
      days: WEEKDAYS,
      hours: HOURS,
      anchorKey: "WED-12",
      currentKey: "MON-10",
    });

    expect(keys).toHaveLength(9);
    expect(keys).toContain("TUE-11");
  });

  test("바쁜 시간(disabledKeys)은 직사각형 영역에서 자동으로 제외한다", () => {
    const disabled = new Set(["TUE-11", "WED-10"]);
    const keys = computeRectSlotKeys({
      days: WEEKDAYS,
      hours: HOURS,
      anchorKey: "MON-10",
      currentKey: "WED-11",
      disabledKeys: disabled,
    });

    expect(keys).not.toContain("TUE-11");
    expect(keys).not.toContain("WED-10");
    expect(keys).toEqual(["MON-10", "MON-11", "TUE-10", "WED-11"]);
  });

  test("그리드 범위를 벗어난 키에는 빈 배열을 반환한다", () => {
    expect(
      computeRectSlotKeys({
        days: WEEKDAYS,
        hours: HOURS,
        anchorKey: "SAT-10",
        currentKey: "MON-10",
      }),
    ).toEqual([]);
  });
});

describe("applyRectDragSelection", () => {
  test("스냅샷 기반으로 동작해 드래그를 확장했다 되돌리면 지나친 칸이 원복된다", () => {
    const baseSelected = ["FRI-14"];

    // 1) MON-10 -> MON-13까지 확장
    const expanded = applyRectDragSelection({
      baseSelected,
      days: WEEKDAYS,
      hours: HOURS,
      anchorKey: "MON-10",
      currentKey: "MON-13",
      mode: "select",
    });
    expect(expanded).toEqual([
      "FRI-14",
      "MON-10",
      "MON-11",
      "MON-12",
      "MON-13",
    ]);

    // 2) 손가락을 MON-11로 되돌림 -> MON-12, MON-13은 원복되고 기존 FRI-14는 유지
    const shrunk = applyRectDragSelection({
      baseSelected,
      days: WEEKDAYS,
      hours: HOURS,
      anchorKey: "MON-10",
      currentKey: "MON-11",
      mode: "select",
    });
    expect(shrunk).toEqual(["FRI-14", "MON-10", "MON-11"]);
  });

  test("해제(deselect) 모드는 직사각형 내 셀만 제거하고 외부 기존 선택은 유지한다", () => {
    const baseSelected = ["MON-9", "MON-10", "MON-11", "TUE-10", "FRI-14"];
    const next = applyRectDragSelection({
      baseSelected,
      days: WEEKDAYS,
      hours: HOURS,
      anchorKey: "MON-10",
      currentKey: "TUE-11",
      mode: "deselect",
    });

    expect(next).toEqual(["MON-9", "FRI-14"]);
  });
});

describe("formatDragRangeLabel", () => {
  test("단일 요일 및 다중 요일 드래그에 대한 한국어 실시간 피드백 문자열을 생성한다", () => {
    expect(
      formatDragRangeLabel({
        days: WEEKDAYS,
        hours: HOURS,
        anchorKey: "MON-10",
        currentKey: "MON-12",
        mode: "select",
      }),
    ).toBe("월요일 · 10:00~13:00 선택 중");

    expect(
      formatDragRangeLabel({
        days: WEEKDAYS,
        hours: HOURS,
        anchorKey: "WED-13",
        currentKey: "MON-10",
        mode: "deselect",
      }),
    ).toBe("월~수 · 10:00~14:00 해제 중");

    expect(
      computeRectSlotKeys({
        days: DATE_DAYS,
        hours: [18, 19, 20],
        anchorKey: "2026-12-05-18",
        currentKey: "2026-12-06-19",
      }),
    ).toEqual([
      "2026-12-05-18",
      "2026-12-05-19",
      "2026-12-06-18",
      "2026-12-06-19",
    ]);

    expect(
      formatDragRangeLabel({
        days: DATE_DAYS,
        hours: [18, 19, 20],
        anchorKey: "2026-12-05-18",
        currentKey: "2026-12-05-19",
        mode: "select",
      }),
    ).toBe("12/5(토) · 18:00~20:00 선택 중");

    expect(
      formatDragRangeLabel({
        days: DATE_DAYS,
        hours: [18, 19, 20],
        anchorKey: "2026-12-05-18",
        currentKey: "2026-12-07-19",
        mode: "select",
      }),
    ).toBe("12/5(토)~12/7(월) · 18:00~20:00 선택 중");
  });
});
