import { describe, expect, test } from "vitest";
import {
  buildCalendarBoardData,
  parseCandidateDaysJson,
  parseConfirmedSlotJson,
} from "../calendar-board";

describe("parseConfirmedSlotJson & parseCandidateDaysJson", () => {
  test("JSON 형식의 confirmedSlot과 candidateDays를 안전하게 파싱한다", () => {
    expect(
      parseConfirmedSlotJson('{"day":"FRI","startHour":19,"endHour":21}'),
    ).toEqual({ day: "FRI", startHour: 19, endHour: 21 });

    expect(parseConfirmedSlotJson("invalid-json")).toBeNull();
    expect(
      parseConfirmedSlotJson('{"day":"FRI","startHour":20,"endHour":19}'),
    ).toBeNull();

    expect(parseCandidateDaysJson('["MON","WED","FRI"]')).toEqual([
      "MON",
      "WED",
      "FRI",
    ]);
    expect(parseCandidateDaysJson("MON,TUE,INVALID")).toEqual(["MON", "TUE"]);
  });
});

describe("buildCalendarBoardData", () => {
  test("확정된 저녁 모임(19~21시)을 해당 요일 열에 배치하고 보드 시간축을 자동 확장한다", () => {
    // 2026-12-03(목), 12-04(금), 12-05(토)
    const days = [
      new Date(2026, 11, 3),
      new Date(2026, 11, 4),
      new Date(2026, 11, 5),
    ];
    const data = buildCalendarBoardData(days, [
      {
        id: "sched-1",
        title: "동아리 회식",
        status: "confirmed",
        confirmedSlot: '{"day":"FRI","startHour":19,"endHour":21}',
        durationMinutes: 120,
        candidateDays: '["FRI","SAT"]',
        candidateStartHour: 18,
        candidateEndHour: 22,
      },
    ]);

    expect(data.startHour).toBe(9);
    expect(data.endHour).toBe(21);
    expect(data.hours[data.hours.length - 1]).toBe(20);
    expect(data.blocks).toHaveLength(1);
    expect(data.blocks[0]).toEqual({
      scheduleId: "sched-1",
      title: "동아리 회식",
      timeLabel: "19:00~21:00 확정",
      column: 1,
      row: 10,
      span: 2,
      isConfirmed: true,
    });
  });

  test("조율 중 모임은 표시 기간 내 매칭되는 후보 요일 열들에 블록으로 표시된다", () => {
    const days = [
      new Date(2026, 11, 7), // 월
      new Date(2026, 11, 8), // 화
      new Date(2026, 11, 9), // 수
    ];
    const data = buildCalendarBoardData(days, [
      {
        id: "sched-open",
        title: "팀플 회의",
        status: "open",
        confirmedSlot: null,
        durationMinutes: 60,
        candidateDays: '["MON","WED"]',
        candidateStartHour: 10,
        candidateEndHour: 12,
      },
    ]);

    expect(data.blocks).toHaveLength(2);
    expect(data.blocks.map((b) => b.column)).toEqual([0, 2]);
    expect(data.blocks[0].isConfirmed).toBe(false);
    expect(data.blocks[0].timeLabel).toBe("10:00~12:00 조율 중");
  });

  test("특정 날짜(DateKey) 모임은 해당 날짜 열에만 배치되고 다른 주 같은 요일에는 배치되지 않는다", () => {
    // 2026-12-03(목), 12-04(금), 12-05(토) — 같은 금요일이지만 다음 주 12-11 모임은 제외
    const days = [
      new Date(2026, 11, 3),
      new Date(2026, 11, 4),
      new Date(2026, 11, 5),
    ];
    const data = buildCalendarBoardData(days, [
      {
        id: "sched-this-week",
        title: "이번 주 저녁",
        status: "confirmed",
        confirmedSlot: '{"day":"2026-12-04","startHour":19,"endHour":21}',
        durationMinutes: 120,
        candidateDays: '["2026-12-04","2026-12-05"]',
        candidateStartHour: 18,
        candidateEndHour: 22,
      },
      {
        id: "sched-next-week",
        title: "다음 주 저녁",
        status: "confirmed",
        confirmedSlot: '{"day":"2026-12-11","startHour":19,"endHour":21}',
        durationMinutes: 120,
        candidateDays: '["2026-12-11"]',
        candidateStartHour: 18,
        candidateEndHour: 22,
      },
    ]);

    expect(data.blocks).toHaveLength(1);
    expect(data.blocks[0].scheduleId).toBe("sched-this-week");
    expect(data.blocks[0].column).toBe(1);
  });
});
