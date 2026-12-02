import { describe, expect, test } from "vitest";
import { findBestFallbackSlots } from "../fallback-slots";

describe("findBestFallbackSlots", () => {
  test("참여자가 0명 또는 1명이면 빈 배열을 반환한다", () => {
    expect(
      findBestFallbackSlots({
        participants: [],
        candidateDays: ["MON"],
        candidateStartHour: 9,
        candidateEndHour: 18,
      }),
    ).toEqual([]);

    expect(
      findBestFallbackSlots({
        participants: [
          { name: "민지", available: [{ day: "MON", startHour: 10, endHour: 12 }] },
        ],
        candidateDays: ["MON"],
        candidateStartHour: 9,
        candidateEndHour: 18,
      }),
    ).toEqual([]);
  });

  test("참여자 간 겹치는 시간이 전혀 없으면(최대 1명) 빈 배열을 반환한다", () => {
    const result = findBestFallbackSlots({
      participants: [
        { name: "민지", available: [{ day: "MON", startHour: 9, endHour: 11 }] },
        { name: "준호", available: [{ day: "MON", startHour: 13, endHour: 15 }] },
      ],
      candidateDays: ["MON"],
      candidateStartHour: 9,
      candidateEndHour: 18,
    });

    expect(result).toEqual([]);
  });

  test("전원 가능 시간이 없을 때 불참자가 가장 적은 구간과 참여자/불참자 명단을 반환한다", () => {
    const result = findBestFallbackSlots({
      participants: [
        {
          name: "민지",
          available: [
            { day: "MON", startHour: 10, endHour: 12 },
            { day: "TUE", startHour: 14, endHour: 16 },
          ],
        },
        {
          name: "준호",
          available: [
            { day: "MON", startHour: 10, endHour: 12 },
            { day: "TUE", startHour: 14, endHour: 16 },
          ],
        },
        {
          name: "서연",
          available: [
            { day: "MON", startHour: 10, endHour: 12 },
            { day: "WED", startHour: 15, endHour: 17 },
          ],
        },
        {
          name: "현우",
          available: [{ day: "WED", startHour: 15, endHour: 17 }],
        },
      ],
      candidateDays: ["WED", "TUE", "MON"],
      candidateStartHour: 9,
      candidateEndHour: 18,
      durationMinutes: 60,
    });

    expect(result).toHaveLength(3);
    // 3/4명 가능한 월요일이 최우선
    expect(result[0]).toEqual({
      slot: { day: "MON", startHour: 10, endHour: 12 },
      availableNames: ["민지", "준호", "서연"],
      absentNames: ["현우"],
      availableCount: 3,
      totalCount: 4,
    });
    // 나머지 2/4명 대안은 요일/시간순으로 정렬
    expect(result[1].availableCount).toBe(2);
    expect(result[1].slot).toEqual({ day: "TUE", startHour: 14, endHour: 16 });
    expect(result[2].slot).toEqual({ day: "WED", startHour: 15, endHour: 17 });
  });

  test("동일 참석 인원이면 더 긴 연속 시간을 우선하고, 같은 길이면 이른 요일/시간을 우선한다", () => {
    const result = findBestFallbackSlots({
      participants: [
        {
          name: "A",
          available: [
            { day: "MON", startHour: 10, endHour: 11 },
            { day: "TUE", startHour: 13, endHour: 16 },
          ],
        },
        {
          name: "B",
          available: [
            { day: "MON", startHour: 10, endHour: 11 },
            { day: "TUE", startHour: 13, endHour: 16 },
          ],
        },
        {
          name: "C",
          available: [{ day: "FRI", startHour: 18, endHour: 20 }],
        },
      ],
      candidateDays: ["MON", "TUE", "FRI"],
      candidateStartHour: 9,
      candidateEndHour: 21,
      durationMinutes: 60,
    });

    expect(result[0].slot).toEqual({ day: "TUE", startHour: 13, endHour: 16 });
    expect(result[1].slot).toEqual({ day: "MON", startHour: 10, endHour: 11 });
  });

  test("소요시간이 120분이면 2시간 연속 대안을 우선하고, 없으면 1시간 대안으로 폴백한다", () => {
    const withTwoHour = findBestFallbackSlots({
      participants: [
        {
          name: "A",
          available: [
            { day: "MON", startHour: 10, endHour: 11 },
            { day: "TUE", startHour: 14, endHour: 16 },
          ],
        },
        {
          name: "B",
          available: [
            { day: "MON", startHour: 10, endHour: 11 },
            { day: "TUE", startHour: 14, endHour: 16 },
          ],
        },
        { name: "C", available: [{ day: "MON", startHour: 10, endHour: 11 }] },
      ],
      candidateDays: ["MON", "TUE"],
      candidateStartHour: 9,
      candidateEndHour: 18,
      durationMinutes: 120,
    });

    // MON 10-11은 3명 가능하지만 1시간뿐이라 2시간 조건에서는 TUE 14-16(2명)이 선택됨
    expect(withTwoHour).toHaveLength(1);
    expect(withTwoHour[0].slot).toEqual({ day: "TUE", startHour: 14, endHour: 16 });

    const onlyOneHour = findBestFallbackSlots({
      participants: [
        { name: "A", available: [{ day: "MON", startHour: 10, endHour: 11 }] },
        { name: "B", available: [{ day: "MON", startHour: 10, endHour: 11 }] },
        { name: "C", available: [{ day: "FRI", startHour: 15, endHour: 16 }] },
      ],
      candidateDays: ["MON", "FRI"],
      candidateStartHour: 9,
      candidateEndHour: 18,
      durationMinutes: 120,
    });

    expect(onlyOneHour).toHaveLength(1);
    expect(onlyOneHour[0].slot).toEqual({ day: "MON", startHour: 10, endHour: 11 });
  });

  test("같은 요일에서 겹치는 하위 구간은 제외하고 비중첩 오전/오후 구간은 함께 유지한다", () => {
    const result = findBestFallbackSlots({
      participants: [
        {
          name: "민지",
          available: [
            { day: "MON", startHour: 9, endHour: 12 },
            { day: "MON", startHour: 15, endHour: 17 },
          ],
        },
        {
          name: "준호",
          available: [
            { day: "MON", startHour: 10, endHour: 11 },
            { day: "MON", startHour: 15, endHour: 17 },
          ],
        },
        {
          name: "서연",
          available: [{ day: "MON", startHour: 9, endHour: 12 }],
        },
        {
          name: "현우",
          available: [{ day: "TUE", startHour: 18, endHour: 19 }],
        },
      ],
      candidateDays: ["MON", "TUE"],
      candidateStartHour: 9,
      candidateEndHour: 19,
      durationMinutes: 60,
    });

    // 10-11(3/4명)과 겹치는 9-12(2/4명: 민지,서연)는 제외되고 비중첩인 15-17(2/4명)이 남는다
    expect(result.map((item) => item.slot)).toEqual([
      { day: "MON", startHour: 10, endHour: 11 },
      { day: "MON", startHour: 15, endHour: 17 },
    ]);
  });

  test("동명이인 참여자가 있어도 인덱스로 구분해 정확히 집계하고 limit을 지킨다", () => {
    const result = findBestFallbackSlots({
      participants: [
        { name: "김민수", available: [{ day: "MON", startHour: 10, endHour: 11 }] },
        { name: "김민수", available: [{ day: "MON", startHour: 10, endHour: 11 }] },
        { name: "김민수", available: [{ day: "TUE", startHour: 14, endHour: 15 }] },
      ],
      candidateDays: ["MON", "TUE", "WED"],
      candidateStartHour: 9,
      candidateEndHour: 18,
      limit: 1,
    });

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      slot: { day: "MON", startHour: 10, endHour: 11 },
      availableNames: ["김민수", "김민수"],
      absentNames: ["김민수"],
      availableCount: 2,
      totalCount: 3,
    });
  });

  test("특정 날짜 후보에서도 최다 참석 대안을 날짜 오름차순으로 추천한다", () => {
    const result = findBestFallbackSlots({
      participants: [
        {
          name: "민지",
          available: [
            { day: "2026-12-10", startHour: 19, endHour: 21 },
            { day: "2026-12-05", startHour: 18, endHour: 20 },
          ],
        },
        {
          name: "준호",
          available: [
            { day: "2026-12-10", startHour: 19, endHour: 21 },
            { day: "2026-12-05", startHour: 18, endHour: 20 },
          ],
        },
        {
          name: "서연",
          available: [{ day: "2026-12-06", startHour: 12, endHour: 14 }],
        },
      ],
      candidateDays: ["2026-12-10", "2026-12-05", "2026-12-06"],
      candidateStartHour: 12,
      candidateEndHour: 22,
      durationMinutes: 120,
    });

    expect(result.map((item) => item.slot)).toEqual([
      { day: "2026-12-05", startHour: 18, endHour: 20 },
      { day: "2026-12-10", startHour: 19, endHour: 21 },
    ]);
    expect(result[0].absentNames).toEqual(["서연"]);
  });
});
