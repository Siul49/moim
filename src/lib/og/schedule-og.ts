import type { Metadata } from "next";
import type { PublicSchedule } from "@/lib/schedules/store";
import { DAY_ORDER, DAY_SHORT_LABELS, formatDayLabel, formatDayShortLabel, formatHour, isDateKey, isDayCode, parseDateKey, sortDayKeys } from "@/lib/scheduling/format";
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

export function getAppBaseUrl(env: Partial<Record<string, string | undefined>> = process.env): string {
  for (const raw of [env.NEXT_PUBLIC_BASE_URL, env.VERCEL_PROJECT_PRODUCTION_URL, env.VERCEL_URL]) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try { return new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`).origin; } catch { continue; }
  }
  return "http://localhost:4000";
}

export function formatCandidateDaysSummary(days: ScheduleDayKey[]): string {
  const sorted = sortDayKeys(days);
  if (sorted.length === 0) return "요일 협의";

  const dateKeys = sorted.filter(isDateKey);
  if (dateKeys.length > 0) {
    if (dateKeys.length === 1) return formatDayShortLabel(dateKeys[0]);
    if (dateKeys.length >= 3) {
      const ts = dateKeys.map(parseDateKey).filter((i): i is NonNullable<typeof i> => i !== null).map((i) => Date.UTC(i.year, i.month - 1, i.day));
      if (ts.length === dateKeys.length && ts.every((t, i) => i === 0 || t - ts[i - 1] === 86_400_000)) {
        return `${formatDayShortLabel(dateKeys[0])}~${formatDayShortLabel(dateKeys[dateKeys.length - 1])}`;
      }
    }
    return dateKeys.length <= 4 ? dateKeys.map(formatDayShortLabel).join("·") : `${formatDayShortLabel(dateKeys[0])} 외 ${dateKeys.length - 1}일`;
  }

  const unique = DAY_ORDER.filter((d) => sorted.filter(isDayCode).includes(d));
  if (unique.length === 0) return "요일 협의";
  if (unique.length === 7) return "매일 (월~일)";
  const key = unique.join(",");
  if (key === "MON,TUE,WED,THU,FRI") return "평일 (월~금)";
  if (key === "SAT,SUN") return "주말 (토·일)";
  const indices = unique.map((d) => DAY_ORDER.indexOf(d));
  if (unique.length >= 3 && indices.every((idx, i) => i === 0 || idx === indices[i - 1] + 1)) {
    return `${DAY_SHORT_LABELS[unique[0]]}~${DAY_SHORT_LABELS[unique[unique.length - 1]]}요일`;
  }
  return unique.map((d) => DAY_SHORT_LABELS[d]).join("·");
}

export const formatHourRange = (s: number, e: number) => `${formatHour(s)}~${formatHour(e)}`;
export const formatDurationLabel = (m: number) => m < 60 ? `${m}분` : m % 60 === 0 ? `${Math.floor(m / 60)}시간` : `${Math.floor(m / 60)}시간 ${m % 60}분`;
export const formatConfirmedSlotLabel = (slot: TimeSlot) => `${formatDayLabel(slot.day)} ${formatHourRange(slot.startHour, slot.endHour)}`;

export function truncateText(text: string, maxLength = 34): string {
  const n = text.replace(/\s+/g, " ").trim();
  return n.length <= maxLength ? n : `${n.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

export function buildOgCacheVersion(
  s: Pick<PublicSchedule, "title" | "status" | "participantCount" | "candidateDays" | "candidateStartHour" | "candidateEndHour" | "durationMinutes" | "confirmedSlot">,
): string {
  const confirmed = s.confirmedSlot ? `${s.confirmedSlot.day}-${s.confirmedSlot.startHour}-${s.confirmedSlot.endHour}` : "none";
  const payload = [s.status, s.participantCount, confirmed, s.title, s.candidateDays.join(","), s.candidateStartHour, s.candidateEndHour, s.durationMinutes].join("|");
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function buildScheduleOgViewModel(schedule: PublicSchedule | null): ScheduleOgViewModel {
  if (!schedule) {
    return {
      isFallback: true, status: "open", badgeLabel: "MOIM 일정 초대", eyebrow: "무로그인 단톡방 약속 조율",
      title: "날짜만 고르고 링크를 보내세요", daysSummary: "특정 날짜·시간 선택", timeRangeLabel: "모바일 드래그 15초 입력",
      durationLabel: "로그인 불필요", participantLabel: "추천·대안 시간 자동 집계", confirmedTimeLabel: null,
      ctaLabel: "가능 시간 입력하기", footerHint: "링크 하나로 참여자 가능 시간을 모아 확정·공지·캘린더 저장까지 끝냅니다",
    };
  }
  const daysSummary = formatCandidateDaysSummary(schedule.candidateDays);
  const timeRangeLabel = formatHourRange(schedule.candidateStartHour, schedule.candidateEndHour);
  const durationLabel = formatDurationLabel(schedule.durationMinutes);
  const isConfirmed = schedule.status === "confirmed";
  return {
    isFallback: false, status: isConfirmed ? "confirmed" : "open",
    badgeLabel: isConfirmed ? "일정 확정" : "일정 조율 중", eyebrow: isConfirmed ? "MOIM 확정 안내" : "MOIM 일정 초대장",
    title: truncateText(schedule.title, 34), daysSummary, timeRangeLabel, durationLabel,
    participantLabel: isConfirmed ? `총 ${schedule.participantCount}명 참여` : schedule.participantCount > 0 ? `현재 ${schedule.participantCount}명 응답 완료` : "첫 번째 응답을 기다리는 중",
    confirmedTimeLabel: isConfirmed ? (schedule.confirmedSlot ? formatConfirmedSlotLabel(schedule.confirmedSlot) : `${daysSummary} ${timeRangeLabel}`) : null,
    ctaLabel: isConfirmed ? "확정 일정 확인하기" : "가능 시간 입력하기",
    footerHint: isConfirmed ? "모임 시간과 캘린더 등록 정보를 바로 확인하세요" : "로그인 없이 30초 만에 가능한 시간을 알려주세요",
  };
}

export function buildScheduleMetadata(schedule: PublicSchedule | null, scheduleId: string, baseUrl: string = getAppBaseUrl()): Metadata {
  const canonicalUrl = `${baseUrl}/schedule/${encodeURIComponent(scheduleId)}`;
  const make = (title: string, description: string, imageUrl: string, alt: string): Metadata => ({
    title, description,
    openGraph: { title, description, url: canonicalUrl, siteName: "MOIM", locale: "ko_KR", type: "website", images: [{ url: imageUrl, width: OG_IMAGE_WIDTH, height: OG_IMAGE_HEIGHT, alt }] },
    twitter: { card: "summary_large_image", title, description, images: [imageUrl] },
  });
  if (!schedule) {
    return make("MOIM — 일정 조율 초대장", "로그인 없이 30초 만에 가능한 시간을 입력하고 모두의 빈 시간을 찾아보세요.", `${baseUrl}/api/og/default`, "MOIM 일정 조율 초대장");
  }
  const daysSummary = formatCandidateDaysSummary(schedule.candidateDays);
  const timeRange = formatHourRange(schedule.candidateStartHour, schedule.candidateEndHour);
  const duration = formatDurationLabel(schedule.durationMinutes);
  const imageUrl = `${baseUrl}/api/og/schedule/${encodeURIComponent(scheduleId)}?v=${buildOgCacheVersion(schedule)}`;
  const isConfirmed = schedule.status === "confirmed";
  const pageTitle = isConfirmed ? `[확정] ${schedule.title} | MOIM` : `${schedule.title} — 시간 맞춰볼까요? | MOIM`;
  const description = isConfirmed
    ? `확정 시간: ${schedule.confirmedSlot ? formatConfirmedSlotLabel(schedule.confirmedSlot) : `${daysSummary} ${timeRange}`} · 참여 ${schedule.participantCount}명 | 확정된 모임 일정을 확인하세요.`
    : schedule.participantCount > 0
      ? `현재 ${schedule.participantCount}명 응답 완료 · ${daysSummary} ${timeRange} (${duration}) | 로그인 없이 내 가능 시간도 추가해 보세요.`
      : `${daysSummary} · ${timeRange} · ${duration} | 로그인 없이 30초 만에 가능한 시간을 알려주세요.`;
  return make(pageTitle, description, imageUrl, `${schedule.title} 일정 조율 카드`);
}
