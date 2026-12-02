import type { Metadata } from "next";
import type { PublicSchedule } from "@/lib/schedules/store";
import {
  DAY_ORDER,
  DAY_SHORT_LABELS,
  formatDayLabel,
  formatDayShortLabel,
  formatHour,
  isDateKey,
  isDayCode,
  parseDateKey,
  sortDayKeys,
} from "@/lib/scheduling/format";
import type { ScheduleDayKey, TimeSlot } from "@/types/schedule";

export { formatHour };

export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;

export interface ScheduleOgViewModel {
  isFallback: boolean;
  status: "open" | "confirmed";
  badgeLabel: string;
  eyebrow: string;
  title: string;
  daysSummary: string;
  timeRangeLabel: string;
  durationLabel: string;
  participantLabel: string;
  confirmedTimeLabel: string | null;
  ctaLabel: string;
  footerHint: string;
}

/**
 * 배포/로컬 환경변수를 기반으로 절대 OG URL 생성에 사용할 기준 Origin을 반환한다.
 */
export function getAppBaseUrl(
  env: Partial<Record<string, string | undefined>> = process.env,
): string {
  const candidates = [
    env.NEXT_PUBLIC_BASE_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL,
    env.VERCEL_URL,
  ];

  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    try {
      const parsed = new URL(withProtocol);
      return parsed.origin;
    } catch {
      continue;
    }
  }

  return "http://localhost:4000";
}

/**
 * 후보 날짜·요일 배열을 카카오톡 미리보기에서 한눈에 읽히는 한국어 요약으로 변환한다.
 * 예: ["2026-12-05","2026-12-06","2026-12-07"] -> "12/5(토)~12/7(월)"
 * 예: ["MON","TUE","WED","THU","FRI"] -> "평일 (월~금)"
 */
export function formatCandidateDaysSummary(days: ScheduleDayKey[]): string {
  const sorted = sortDayKeys(days);
  if (sorted.length === 0) return "요일 협의";

  const hasDates = sorted.some((day) => isDateKey(day));
  if (hasDates) {
    const dateKeys = sorted.filter(isDateKey);
    if (dateKeys.length === 1) {
      return formatDayShortLabel(dateKeys[0]);
    }
    if (dateKeys.length >= 3) {
      const timestamps = dateKeys
        .map((key) => parseDateKey(key))
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .map((item) => Date.UTC(item.year, item.month - 1, item.day));
      const oneDayMs = 24 * 60 * 60 * 1000;
      const isContiguous =
        timestamps.length === dateKeys.length &&
        timestamps.every((ts, i) => i === 0 || ts - timestamps[i - 1] === oneDayMs);
      if (isContiguous) {
        return `${formatDayShortLabel(dateKeys[0])}~${formatDayShortLabel(dateKeys[dateKeys.length - 1])}`;
      }
    }
    if (dateKeys.length <= 4) {
      return dateKeys.map(formatDayShortLabel).join("·");
    }
    return `${formatDayShortLabel(dateKeys[0])} 외 ${dateKeys.length - 1}일`;
  }

  const unique = DAY_ORDER.filter((day) => sorted.filter(isDayCode).includes(day));
  if (unique.length === 0) return "요일 협의";
  if (unique.length === 7) return "매일 (월~일)";

  const key = unique.join(",");
  if (key === "MON,TUE,WED,THU,FRI") return "평일 (월~금)";
  if (key === "SAT,SUN") return "주말 (토·일)";

  const indices = unique.map((day) => DAY_ORDER.indexOf(day));
  const isContiguous = indices.every(
    (idx, i) => i === 0 || idx === indices[i - 1] + 1,
  );
  if (isContiguous && unique.length >= 3) {
    return `${DAY_SHORT_LABELS[unique[0]]}~${DAY_SHORT_LABELS[unique[unique.length - 1]]}요일`;
  }

  return unique.map((day) => DAY_SHORT_LABELS[day]).join("·");
}

export function formatHourRange(startHour: number, endHour: number): string {
  return `${formatHour(startHour)}~${formatHour(endHour)}`;
}

export function formatDurationLabel(durationMinutes: number): string {
  if (durationMinutes < 60) {
    return `${durationMinutes}분`;
  }
  const hours = Math.floor(durationMinutes / 60);
  const minutes = durationMinutes % 60;
  return minutes === 0 ? `${hours}시간` : `${hours}시간 ${minutes}분`;
}

export function formatConfirmedSlotLabel(slot: TimeSlot): string {
  const dayLabel = formatDayLabel(slot.day);
  return `${dayLabel} ${formatHourRange(slot.startHour, slot.endHour)}`;
}

export function truncateText(text: string, maxLength = 34): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

/**
 * 모임 상태·응답자 수·확정 슬롯이 바뀌면 달라지는 짧은 캐시 키를 생성한다.
 * 카카오톡 스크래퍼의 URL 단위 OG 이미지 캐시를 자동 갱신하기 위해 ?v= 쿼리로 붙인다.
 */
export function buildOgCacheVersion(
  schedule: Pick<
    PublicSchedule,
    | "title"
    | "status"
    | "participantCount"
    | "candidateDays"
    | "candidateStartHour"
    | "candidateEndHour"
    | "durationMinutes"
    | "confirmedSlot"
  >,
): string {
  const confirmedKey = schedule.confirmedSlot
    ? `${schedule.confirmedSlot.day}-${schedule.confirmedSlot.startHour}-${schedule.confirmedSlot.endHour}`
    : "none";
  const payload = [
    schedule.status,
    String(schedule.participantCount),
    confirmedKey,
    schedule.title,
    schedule.candidateDays.join(","),
    String(schedule.candidateStartHour),
    String(schedule.candidateEndHour),
    String(schedule.durationMinutes),
  ].join("|");

  // FNV-1a 32-bit hash (결정적이며 런타임/브라우저/Edge 무관하게 동작)
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/**
 * OG 카드 이미지 렌더링에 사용할 뷰모델을 구성한다.
 * schedule이 null이면 MOIM 기본 초대 카드 뷰모델을 반환한다.
 */
export function buildScheduleOgViewModel(
  schedule: PublicSchedule | null,
): ScheduleOgViewModel {
  if (!schedule) {
    return {
      isFallback: true,
      status: "open",
      badgeLabel: "MOIM 일정 초대",
      eyebrow: "무로그인 단톡방 약속 조율",
      title: "날짜만 고르고 링크를 보내세요",
      daysSummary: "특정 날짜·시간 선택",
      timeRangeLabel: "모바일 드래그 15초 입력",
      durationLabel: "로그인 불필요",
      participantLabel: "추천·대안 시간 자동 집계",
      confirmedTimeLabel: null,
      ctaLabel: "가능 시간 입력하기",
      footerHint:
        "링크 하나로 참여자 가능 시간을 모아 확정·공지·캘린더 저장까지 끝냅니다",
    };
  }

  const daysSummary = formatCandidateDaysSummary(schedule.candidateDays);
  const timeRangeLabel = formatHourRange(
    schedule.candidateStartHour,
    schedule.candidateEndHour,
  );
  const durationLabel = formatDurationLabel(schedule.durationMinutes);
  const participantLabel =
    schedule.participantCount > 0
      ? `현재 ${schedule.participantCount}명 응답 완료`
      : "첫 번째 응답을 기다리는 중";

  if (schedule.status === "confirmed") {
    const confirmedTimeLabel = schedule.confirmedSlot
      ? formatConfirmedSlotLabel(schedule.confirmedSlot)
      : `${daysSummary} ${timeRangeLabel}`;

    return {
      isFallback: false,
      status: "confirmed",
      badgeLabel: "일정 확정",
      eyebrow: "MOIM 확정 안내",
      title: truncateText(schedule.title, 34),
      daysSummary,
      timeRangeLabel,
      durationLabel,
      participantLabel: `총 ${schedule.participantCount}명 참여`,
      confirmedTimeLabel,
      ctaLabel: "확정 일정 확인하기",
      footerHint: "모임 시간과 캘린더 등록 정보를 바로 확인하세요",
    };
  }

  return {
    isFallback: false,
    status: "open",
    badgeLabel: "일정 조율 중",
    eyebrow: "MOIM 일정 초대장",
    title: truncateText(schedule.title, 34),
    daysSummary,
    timeRangeLabel,
    durationLabel,
    participantLabel,
    confirmedTimeLabel: null,
    ctaLabel: "가능 시간 입력하기",
    footerHint: "로그인 없이 30초 만에 가능한 시간을 알려주세요",
  };
}

/**
 * `/schedule/[id]` 페이지의 Next.js generateMetadata 반환값을 생성한다.
 * hostToken 등 민감한 쿼리는 절대 포함하지 않고 canonical 참여자 경로만 노출한다.
 */
export function buildScheduleMetadata(
  schedule: PublicSchedule | null,
  scheduleId: string,
  baseUrl: string = getAppBaseUrl(),
): Metadata {
  const canonicalPath = `/schedule/${encodeURIComponent(scheduleId)}`;
  const canonicalUrl = `${baseUrl}${canonicalPath}`;

  if (!schedule) {
    const fallbackImageUrl = `${baseUrl}/api/og/default`;
    const title = "MOIM — 일정 조율 초대장";
    const description =
      "로그인 없이 30초 만에 가능한 시간을 입력하고 모두의 빈 시간을 찾아보세요.";

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        url: canonicalUrl,
        siteName: "MOIM",
        locale: "ko_KR",
        type: "website",
        images: [
          {
            url: fallbackImageUrl,
            width: OG_IMAGE_WIDTH,
            height: OG_IMAGE_HEIGHT,
            alt: "MOIM 일정 조율 초대장",
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: [fallbackImageUrl],
      },
    };
  }

  const daysSummary = formatCandidateDaysSummary(schedule.candidateDays);
  const timeRange = formatHourRange(
    schedule.candidateStartHour,
    schedule.candidateEndHour,
  );
  const duration = formatDurationLabel(schedule.durationMinutes);
  const cacheVersion = buildOgCacheVersion(schedule);
  const imageUrl = `${baseUrl}/api/og/schedule/${encodeURIComponent(scheduleId)}?v=${cacheVersion}`;

  const isConfirmed = schedule.status === "confirmed";
  const pageTitle = isConfirmed
    ? `[확정] ${schedule.title} | MOIM`
    : `${schedule.title} — 시간 맞춰볼까요? | MOIM`;

  const description = isConfirmed
    ? `확정 시간: ${
        schedule.confirmedSlot
          ? formatConfirmedSlotLabel(schedule.confirmedSlot)
          : `${daysSummary} ${timeRange}`
      } · 참여 ${schedule.participantCount}명 | 확정된 모임 일정을 확인하세요.`
    : schedule.participantCount > 0
      ? `현재 ${schedule.participantCount}명 응답 완료 · ${daysSummary} ${timeRange} (${duration}) | 로그인 없이 내 가능 시간도 추가해 보세요.`
      : `${daysSummary} · ${timeRange} · ${duration} | 로그인 없이 30초 만에 가능한 시간을 알려주세요.`;

  return {
    title: pageTitle,
    description,
    openGraph: {
      title: pageTitle,
      description,
      url: canonicalUrl,
      siteName: "MOIM",
      locale: "ko_KR",
      type: "website",
      images: [
        {
          url: imageUrl,
          width: OG_IMAGE_WIDTH,
          height: OG_IMAGE_HEIGHT,
          alt: `${schedule.title} 일정 조율 카드`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: pageTitle,
      description,
      images: [imageUrl],
    },
  };
}
