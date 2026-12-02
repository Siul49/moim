import { describe, expect, test } from "vitest";
import type { PublicSchedule } from "@/lib/schedules/store";
import {
  buildOgCacheVersion,
  buildScheduleMetadata,
  buildScheduleOgViewModel,
  formatCandidateDaysSummary,
  formatConfirmedSlotLabel,
  formatDurationLabel,
  formatHourRange,
  getAppBaseUrl,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
  truncateText,
} from "../schedule-og";

function createSampleSchedule(
  overrides: Partial<PublicSchedule> = {},
): PublicSchedule {
  return {
    id: "abc123def456",
    title: "캡스톤 디자인 중간 발표 회의",
    durationMinutes: 90,
    candidateDays: ["MON", "TUE", "WED", "THU", "FRI"],
    candidateStartHour: 10,
    candidateEndHour: 18,
    participantCount: 3,
    status: "open",
    createdAt: "2026-11-29T00:00:00.000Z",
    ...overrides,
  };
}

describe("getAppBaseUrl", () => {
  test("NEXT_PUBLIC_BASE_URL을 최우선으로 정규화한다", () => {
    expect(
      getAppBaseUrl({
        NEXT_PUBLIC_BASE_URL: "https://moim.kr/some/path/",
        VERCEL_URL: "preview.vercel.app",
      }),
    ).toBe("https://moim.kr");
  });

  test("프로토콜 없는 Vercel 호스트명에 https://를 자동으로 붙인다", () => {
    expect(
      getAppBaseUrl({
        VERCEL_PROJECT_PRODUCTION_URL: "moim-app.vercel.app",
      }),
    ).toBe("https://moim-app.vercel.app");

    expect(
      getAppBaseUrl({
        VERCEL_URL: "moim-git-dev.vercel.app",
      }),
    ).toBe("https://moim-git-dev.vercel.app");
  });

  test("유효한 환경변수가 없으면 로컬 개발 기본값을 반환한다", () => {
    expect(getAppBaseUrl({ NEXT_PUBLIC_BASE_URL: "not a url" })).toBe(
      "http://localhost:4000",
    );
    expect(getAppBaseUrl({})).toBe("http://localhost:4000");
  });
});

describe("OG 포맷 유틸", () => {
  test("후보 요일을 한국어 축약 형식으로 정규화한다", () => {
    expect(
      formatCandidateDaysSummary(["FRI", "MON", "WED", "TUE", "THU"]),
    ).toBe("평일 (월~금)");
    expect(formatCandidateDaysSummary(["SUN", "SAT"])).toBe("주말 (토·일)");
    expect(
      formatCandidateDaysSummary([
        "MON",
        "TUE",
        "WED",
        "THU",
        "FRI",
        "SAT",
        "SUN",
      ]),
    ).toBe("매일 (월~일)");
    expect(formatCandidateDaysSummary(["TUE", "WED", "THU"])).toBe("화~목요일");
    expect(formatCandidateDaysSummary(["MON", "WED", "FRI", "MON"])).toBe(
      "월·수·금",
    );
    expect(formatCandidateDaysSummary(["2026-12-05"])).toBe("12/5(토)");
    expect(
      formatCandidateDaysSummary(["2026-12-05", "2026-12-06", "2026-12-07"]),
    ).toBe("12/5(토)~12/7(월)");
    expect(
      formatCandidateDaysSummary(["2026-12-05", "2026-12-08"]),
    ).toBe("12/5(토)·12/8(화)");
    expect(
      formatCandidateDaysSummary([
        "2026-12-01",
        "2026-12-03",
        "2026-12-05",
        "2026-12-07",
        "2026-12-09",
      ]),
    ).toBe("12/1(화) 외 4일");
    expect(formatCandidateDaysSummary([])).toBe("요일 협의");
  });

  test("소요시간·시간범위·확정 슬롯·긴 제목 말줄임을 정확히 포맷한다", () => {
    expect(formatDurationLabel(45)).toBe("45분");
    expect(formatDurationLabel(60)).toBe("1시간");
    expect(formatDurationLabel(90)).toBe("1시간 30분");
    expect(formatHourRange(9, 18)).toBe("09:00~18:00");
    expect(
      formatConfirmedSlotLabel({ day: "FRI", startHour: 19, endHour: 21 }),
    ).toBe("금요일 19:00~21:00");
    expect(
      formatConfirmedSlotLabel({
        day: "2026-12-05",
        startHour: 19,
        endHour: 21,
      }),
    ).toBe("12월 5일 (토) 19:00~21:00");
    expect(truncateText("짧은 제목", 20)).toBe("짧은 제목");
    expect(truncateText("아주 긴 모임 제목 테스트 문자열입니다", 10)).toBe(
      "아주 긴 모임 제…",
    );
  });
});

describe("buildOgCacheVersion", () => {
  test("응답자 수나 확정 상태가 바뀌면 카카오톡 OG 캐시 무효화 키가 달라진다", () => {
    const base = createSampleSchedule({ participantCount: 0, status: "open" });
    const moreParticipants = createSampleSchedule({
      participantCount: 4,
      status: "open",
    });
    const confirmed = createSampleSchedule({
      participantCount: 4,
      status: "confirmed",
      confirmedSlot: { day: "WED", startHour: 14, endHour: 16 },
    });

    const v1 = buildOgCacheVersion(base);
    const v1Repeat = buildOgCacheVersion(base);
    const v2 = buildOgCacheVersion(moreParticipants);
    const v3 = buildOgCacheVersion(confirmed);

    expect(v1).toBe(v1Repeat);
    expect(v1).not.toBe(v2);
    expect(v2).not.toBe(v3);
  });
});

describe("buildScheduleOgViewModel", () => {
  test("모임이 없으면 기본 MOIM 초대 카드 뷰모델을 반환한다", () => {
    const model = buildScheduleOgViewModel(null);
    expect(model.isFallback).toBe(true);
    expect(model.status).toBe("open");
    expect(model.confirmedTimeLabel).toBeNull();
  });

  test("조율 중 모임은 후보 요일·시간·응답자 수를 표시한다", () => {
    const openModel = buildScheduleOgViewModel(
      createSampleSchedule({ participantCount: 5 }),
    );
    expect(openModel.isFallback).toBe(false);
    expect(openModel.badgeLabel).toBe("일정 조율 중");
    expect(openModel.daysSummary).toBe("평일 (월~금)");
    expect(openModel.timeRangeLabel).toBe("10:00~18:00");
    expect(openModel.durationLabel).toBe("1시간 30분");
    expect(openModel.participantLabel).toBe("현재 5명 응답 완료");

    const zeroModel = buildScheduleOgViewModel(
      createSampleSchedule({ participantCount: 0 }),
    );
    expect(zeroModel.participantLabel).toBe("첫 번째 응답을 기다리는 중");
  });

  test("확정된 모임은 확정 배지와 최종 확정 시간을 강조한다", () => {
    const confirmedModel = buildScheduleOgViewModel(
      createSampleSchedule({
        status: "confirmed",
        confirmedSlot: { day: "THU", startHour: 15, endHour: 17 },
      }),
    );
    expect(confirmedModel.status).toBe("confirmed");
    expect(confirmedModel.badgeLabel).toBe("일정 확정");
    expect(confirmedModel.confirmedTimeLabel).toBe("목요일 15:00~17:00");
  });
});

describe("buildScheduleMetadata", () => {
  test("조율 중 모임에 버전 쿼리가 포함된 동적 OG 이미지와 카톡 친화적 메타태그를 생성한다", () => {
    const schedule = createSampleSchedule({ participantCount: 2 });
    const meta = buildScheduleMetadata(
      schedule,
      schedule.id,
      "https://moim.example.com",
    );

    expect(meta.title).toBe("캡스톤 디자인 중간 발표 회의 — 시간 맞춰볼까요? | MOIM");
    expect(meta.description).toContain("현재 2명 응답 완료");
    expect(meta.description).toContain("평일 (월~금)");
    expect(meta.openGraph?.url).toBe(
      `https://moim.example.com/schedule/${schedule.id}`,
    );
    expect(meta.openGraph?.locale).toBe("ko_KR");

    const images = Array.isArray(meta.openGraph?.images)
      ? meta.openGraph.images
      : [];
    expect(images).toHaveLength(1);
    const firstImage = images[0] as {
      url: string;
      width: number;
      height: number;
    };
    expect(firstImage.url).toMatch(
      new RegExp(
        `^https://moim\\.example\\.com/api/og/schedule/${schedule.id}\\?v=[a-z0-9]+$`,
      ),
    );
    expect(firstImage.width).toBe(OG_IMAGE_WIDTH);
    expect(firstImage.height).toBe(OG_IMAGE_HEIGHT);
  });

  test("확정 모임 메타데이터는 [확정] 접두어와 확정 시간을 포함한다", () => {
    const schedule = createSampleSchedule({
      status: "confirmed",
      confirmedSlot: { day: "FRI", startHour: 18, endHour: 20 },
    });
    const meta = buildScheduleMetadata(
      schedule,
      schedule.id,
      "https://moim.example.com",
    );

    expect(meta.title).toBe("[확정] 캡스톤 디자인 중간 발표 회의 | MOIM");
    expect(meta.description).toContain("금요일 18:00~20:00");
  });

  test("모임이 없어도 크래시 없이 기본 OG 이미지 메타데이터를 반환한다", () => {
    const meta = buildScheduleMetadata(
      null,
      "missing-id",
      "https://moim.example.com",
    );
    expect(meta.title).toBe("MOIM — 일정 조율 초대장");
    const images = Array.isArray(meta.openGraph?.images)
      ? meta.openGraph.images
      : [];
    expect((images[0] as { url: string }).url).toBe(
      "https://moim.example.com/api/og/default",
    );
  });
});
