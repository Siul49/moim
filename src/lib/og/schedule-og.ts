import type { Metadata } from "next";
import type { PublicSchedule } from "@/lib/schedules/store";
import type { DayCode, TimeSlot } from "@/types/schedule";

export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;

const DAY_ORDER: DayCode[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

const DAY_SHORT_LABELS: Record<DayCode, string> = {
  MON: "월",
  TUE: "화",
  WED: "수",
  THU: "목",
  FRI: "금",
  SAT: "토",
  SUN: "일",
};

const DAY_FULL_LABELS: Record<DayCode, string> = {
  MON: "월요일",
  TUE: "화요일",
  WED: "수요일",
  THU: "목요일",
  FRI: "금요일",
  SAT: "토요일",
  SUN: "일요일",
};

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
 * 후보 요일 배열을 카카오톡 미리보기에서 한눈에 읽히는 한국어 요약으로 변환한다.
 * 예: ["MON","TUE","WED","THU","FRI"] -> "평일 (월~금)"
 */
export function formatCandidateDaysSummary(days: DayCode[]): string {
  const unique = DAY_ORDER.filter((day) => days.includes(day));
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

export function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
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
  const dayLabel = DAY_FULL_LABELS[slot.day] ?? slot.day;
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
      eyebrow: "AI 스마트 일정 조율",
      title: "모두의 빈 시간을 한 번에 모아보세요",
      daysSummary: "요일·시간 자동 매칭",
      timeRangeLabel: "캘린더·에브리타임 연동",
      durationLabel: "30초 응답",
      participantLabel: "로그인 없이 바로 참여",
      confirmedTimeLabel: null,
      ctaLabel: "가능 시간 입력하기",
      footerHint: "링크 하나로 참여자 가능 시간을 모아 최적 시간을 추천합니다",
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
