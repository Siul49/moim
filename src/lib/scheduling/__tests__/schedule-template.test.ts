import { describe, expect, test } from "vitest";
import type { PublicSchedule } from "@/lib/schedules/store";
import {
  buildClonedSlotKeys,
  buildScheduleDraftFromPublic,
  suggestClonedTitle,
} from "../schedule-template";

describe("suggestClonedTitle", () => {
  test("끝부분 회차/주차/회/#N 숫자를 자동으로 +1 증가시킨다", () => {
    expect(suggestClonedTitle("주간 회의 3차")).toBe("주간 회의 4차");
    expect(suggestClonedTitle("캡스톤 팀플 2주차")).toBe("캡스톤 팀플 3주차");
    expect(suggestClonedTitle("알고리즘 스터디 5회차")).toBe(
      "알고리즘 스터디 6회차",
    );
    expect(suggestClonedTitle("동아리 모임 1회")).toBe("동아리 모임 2회");
    expect(suggestClonedTitle("정기 스크럼 #9")).toBe("정기 스크럼 #10");
  });

  test("회차 패턴이 없는 제목은 유지하고 80자 상한을 넘기지 않는다", () => {
    expect(suggestClonedTitle("  제품 디자인 리뷰  ")).toBe("제품 디자인 리뷰");
    const longTitle = `${"가".repeat(78)}99차`;
    expect(suggestClonedTitle(longTitle).length).toBeLessThanOrEqual(80);
  });
});

describe("buildClonedSlotKeys", () => {
  test("후보 요일·시간대를 중복 없이 그리드 범위(8~22시)로 클램핑해 변환한다", () => {
    const keys = buildClonedSlotKeys(["FRI", "MON", "MON"], 6, 11);
    expect(keys).toEqual([
      "MON-8",
      "MON-9",
      "MON-10",
      "FRI-8",
      "FRI-9",
      "FRI-10",
    ]);
  });

  test("빈 요일이나 역전된 시간 범위에는 기본 평일 9~18시 폴백을 반환한다", () => {
    const fallbackFromEmpty = buildClonedSlotKeys([], 10, 12);
    expect(fallbackFromEmpty).toHaveLength(45);
    expect(fallbackFromEmpty[0]).toBe("MON-9");
    expect(fallbackFromEmpty[fallbackFromEmpty.length - 1]).toBe("FRI-17");

    const fallbackFromInvalidRange = buildClonedSlotKeys(["SAT"], 23, 24);
    expect(fallbackFromInvalidRange).toHaveLength(45);
  });
});

describe("buildScheduleDraftFromPublic", () => {
  test("기존 PublicSchedule에서 복제용 드래그/폼 초기 프리셋을 생성한다", () => {
    const source: PublicSchedule = {
      id: "sched-prev-1",
      title: "백엔드 스터디 4주차",
      durationMinutes: 90,
      candidateDays: ["TUE", "THU"],
      candidateStartHour: 19,
      candidateEndHour: 21,
      participantCount: 5,
      status: "confirmed",
      confirmedSlot: { day: "TUE", startHour: 19, endHour: 21 },
      createdAt: "2026-11-20T00:00:00.000Z",
    };

    const draft = buildScheduleDraftFromPublic(source);
    expect(draft).toEqual({
      sourceId: "sched-prev-1",
      sourceTitle: "백엔드 스터디 4주차",
      title: "백엔드 스터디 5주차",
      durationMinutes: 90,
      candidateDays: ["TUE", "THU"],
      candidateStartHour: 19,
      candidateEndHour: 21,
      selectedSlots: ["TUE-19", "TUE-20", "THU-19", "THU-20"],
    });
  });
});
