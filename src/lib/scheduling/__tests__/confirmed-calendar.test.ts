import { describe, expect, test } from "vitest";
import {
  buildConfirmedEventDescription,
  buildConfirmedShareText,
  buildGoogleCalendarWebUrl,
  buildIcsContentDisposition,
  buildReminderShareText,
  formatConfirmedDateLabel,
  formatKstIsoDateTime,
  resolveConfirmedOccurrence,
} from "../confirmed-calendar";

describe("resolveConfirmedOccurrence", () => {
  test("KST 기준 오늘 같은 요일이고 아직 시작 전이면 오늘 날짜를 반환한다", () => {
    // 2026-11-30(월) 10:00 KST (= 2026-11-30T01:00:00Z)
    const now = new Date("2026-11-30T01:00:00.000Z");
    const occ = resolveConfirmedOccurrence(
      { day: "MON", startHour: 14, endHour: 16 },
      now,
    );

    expect(occ.year).toBe(2026);
    expect(occ.month).toBe(11);
    expect(occ.day).toBe(30);
    expect(formatKstIsoDateTime(occ.start)).toBe("2026-11-30T14:00:00+09:00");
    expect(formatKstIsoDateTime(occ.end)).toBe("2026-11-30T16:00:00+09:00");
    // UTC로 환산 시 9시간 차이 확인 (서버 타임존과 무관하게 결정적)
    expect(occ.start.toISOString()).toBe("2026-11-30T05:00:00.000Z");
  });

  test("KST 기준 오늘 같은 요일이지만 시작 시각이 이미 지났으면 다음 주(+7일)를 반환한다", () => {
    // 2026-11-30(월) 15:00 KST (= 2026-11-30T06:00:00Z)
    const now = new Date("2026-11-30T06:00:00.000Z");
    const occ = resolveConfirmedOccurrence(
      { day: "MON", startHour: 14, endHour: 16 },
      now,
    );

    expect(occ.month).toBe(12);
    expect(occ.day).toBe(7);
    expect(formatKstIsoDateTime(occ.start)).toBe("2026-12-07T14:00:00+09:00");
  });

  test("다른 요일이면 가장 가까운 다가오는 해당 요일(KST)을 반환한다", () => {
    // 2026-11-30(월) 23:30 KST (= 2026-11-30T14:30:00Z) -> UTC는 여전히 월요일, KST도 월요일
    const now = new Date("2026-11-30T14:30:00.000Z");
    const occ = resolveConfirmedOccurrence(
      { day: "FRI", startHour: 19, endHour: 21 },
      now,
    );

    expect(occ.year).toBe(2026);
    expect(occ.month).toBe(12);
    expect(occ.day).toBe(4);
    expect(formatConfirmedDateLabel({ day: "FRI", startHour: 19, endHour: 21 }, now)).toBe(
      "12월 4일 (금) 19:00~21:00",
    );
  });

  test("특정 날짜(DateKey)면 now와 무관하게 해당 정확한 KST 날짜/시각을 반환한다", () => {
    const now = new Date("2026-12-01T00:00:00.000Z");
    const occ = resolveConfirmedOccurrence(
      { day: "2026-12-18", startHour: 19, endHour: 21 },
      now,
    );

    expect(occ.year).toBe(2026);
    expect(occ.month).toBe(12);
    expect(occ.day).toBe(18);
    expect(occ.dayCode).toBe("FRI");
    expect(formatKstIsoDateTime(occ.start)).toBe("2026-12-18T19:00:00+09:00");
    expect(
      formatConfirmedDateLabel(
        { day: "2026-12-18", startHour: 19, endHour: 21 },
        now,
      ),
    ).toBe("12월 18일 (금) 19:00~21:00");
  });
});

describe("buildGoogleCalendarWebUrl", () => {
  test("Asia/Seoul 타임존과 참여자·모임 URL 설명이 포함된 Google Calendar URL을 생성한다", () => {
    const now = new Date("2026-11-30T01:00:00.000Z");
    const url = buildGoogleCalendarWebUrl({
      title: "팀플 킥오프",
      slot: { day: "FRI", startHour: 19, endHour: 21 },
      scheduleUrl: "https://moim.kr/schedule/abc",
      participantNames: ["민지", "준호"],
      now,
    });

    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe(
      "https://calendar.google.com/calendar/render",
    );
    expect(parsed.searchParams.get("action")).toBe("TEMPLATE");
    expect(parsed.searchParams.get("text")).toBe("팀플 킥오프");
    expect(parsed.searchParams.get("dates")).toBe(
      "20261204T190000/20261204T210000",
    );
    expect(parsed.searchParams.get("ctz")).toBe("Asia/Seoul");
    expect(parsed.searchParams.get("details")).toContain("민지, 준호");
    expect(parsed.searchParams.get("details")).toContain(
      "https://moim.kr/schedule/abc",
    );
  });

  test("특정 날짜(DateKey) 확정 슬롯도 정확한 Google Calendar URL을 생성한다", () => {
    const url = buildGoogleCalendarWebUrl({
      title: "연말 송년회",
      slot: { day: "2026-12-18", startHour: 19, endHour: 22 },
      scheduleUrl: "https://moim.kr/schedule/yearend",
    });

    const parsed = new URL(url);
    expect(parsed.searchParams.get("dates")).toBe(
      "20261218T190000/20261218T220000",
    );
  });
});

describe("buildConfirmedShareText & buildIcsContentDisposition", () => {
  test("단톡방 공지용 확정 안내 문구를 깔끔하게 구성한다", () => {
    const now = new Date("2026-11-30T01:00:00.000Z");
    const text = buildConfirmedShareText({
      title: "동아리 회식",
      slot: { day: "FRI", startHour: 19, endHour: 21 },
      scheduleUrl: "https://moim.kr/schedule/abc",
      participantNames: ["A", "B", "C", "D", "E", "F"],
      now,
    });

    expect(text).toContain("[모임 확정] 동아리 회식");
    expect(text).toContain("12월 4일 (금) 19:00~21:00");
    expect(text).toContain("A, B, C, D, E 외 1명 (총 6명)");
    expect(text).toContain("https://moim.kr/schedule/abc");
  });

  test("한글·특수문자 제목에 안전한 RFC 5987 Content-Disposition 헤더를 생성한다", () => {
    const header = buildIcsContentDisposition('팀플/회의 "1차"');
    expect(header).toContain('filename="1.ics"');
    expect(header).toContain("filename*=UTF-8''");
    expect(header).not.toMatch(/[\r\n]/);

    const desc = buildConfirmedEventDescription({
      participantNames: ["민지"],
    });
    expect(desc).toContain("참여자 (1명): 민지");

    const reminder = buildReminderShareText({
      title: "캡스톤 회의",
      participantCount: 3,
      candidateDays: ["MON", "WED", "FRI"],
      candidateStartHour: 10,
      candidateEndHour: 18,
      scheduleUrl: "https://moim.kr/schedule/abc",
    });
    expect(reminder).toContain("[일정 조율 리마인드] 캡스톤 회의");
    expect(reminder).toContain("월·수·금 10:00~18:00 (현재 3명 응답 완료)");
    expect(reminder).toContain("https://moim.kr/schedule/abc");
  });
});
