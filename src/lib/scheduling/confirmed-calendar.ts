import type { DayCode, ScheduleDayKey, TimeSlot } from "@/types/schedule";
import {
  DAY_CODE_TO_JS_DAY,
  DAY_SHORT_LABELS,
  formatDayShortLabel,
  isDateKey,
  parseDateKey,
} from "./format";

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export interface ConfirmedOccurrence {
  /** UTC epoch 기준 Date (서버 UTC / 브라우저 KST 무관하게 동일한 한국 시각을 가리킴) */
  start: Date;
  end: Date;
  /** KST 기준 날짜 구성요소 */
  year: number;
  month: number;
  day: number;
  startHour: number;
  endHour: number;
  dayCode: DayCode;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * 날짜/요일·시간대 기반 확정 슬롯({ day, startHour, endHour })을
 * 한국 표준시(Asia/Seoul, UTC+9) 기준 실제 날짜/시각으로 환산한다.
 * 서버(UTC)와 브라우저(KST) 어디서 실행해도 항상 동일한 KST 날짜·시각을 산출한다.
 */
export function resolveConfirmedOccurrence(
  slot: TimeSlot,
  now: Date = new Date(),
): ConfirmedOccurrence {
  if (isDateKey(slot.day)) {
    const parsed = parseDateKey(slot.day);
    if (!parsed) {
      throw new Error(`Invalid date key: ${slot.day}`);
    }
    const { year, month, day, dayCode } = parsed;
    const startUtcMs =
      Date.UTC(year, month - 1, day, slot.startHour, 0, 0) - KST_OFFSET_MS;
    const endUtcMs =
      Date.UTC(year, month - 1, day, slot.endHour, 0, 0) - KST_OFFSET_MS;

    return {
      start: new Date(startUtcMs),
      end: new Date(endUtcMs),
      year,
      month,
      day,
      startHour: slot.startHour,
      endHour: slot.endHour,
      dayCode,
    };
  }

  const targetJsDay = DAY_CODE_TO_JS_DAY[slot.day];
  if (targetJsDay === undefined) {
    throw new Error(`Invalid day code: ${slot.day}`);
  }

  // now를 KST 벽시계로 시프트한 뒤 UTC 메서드로 안전하게 구성요소를 읽는다.
  const kstNow = new Date(now.getTime() + KST_OFFSET_MS);
  const currentJsDay = kstNow.getUTCDay();
  let diffDays = (targetJsDay - currentJsDay + 7) % 7;

  const currentMinutesOfDay =
    kstNow.getUTCHours() * 60 + kstNow.getUTCMinutes();
  const slotStartMinutes = slot.startHour * 60;
  if (diffDays === 0 && slotStartMinutes <= currentMinutesOfDay) {
    diffDays = 7;
  }

  const targetKstMidnightMs =
    Date.UTC(
      kstNow.getUTCFullYear(),
      kstNow.getUTCMonth(),
      kstNow.getUTCDate() + diffDays,
    );
  const targetKstDate = new Date(targetKstMidnightMs);

  const year = targetKstDate.getUTCFullYear();
  const month = targetKstDate.getUTCMonth() + 1;
  const day = targetKstDate.getUTCDate();

  // KST 벽시계를 다시 실제 UTC Date로 변환
  const startUtcMs =
    Date.UTC(year, month - 1, day, slot.startHour, 0, 0) - KST_OFFSET_MS;
  const endUtcMs =
    Date.UTC(year, month - 1, day, slot.endHour, 0, 0) - KST_OFFSET_MS;

  return {
    start: new Date(startUtcMs),
    end: new Date(endUtcMs),
    year,
    month,
    day,
    startHour: slot.startHour,
    endHour: slot.endHour,
    dayCode: slot.day,
  };
}

/**
 * Google Calendar API 등이 요구하는 오프셋 포함 ISO 8601 (Asia/Seoul) 문자열로 변환한다.
 * 예: "2026-12-04T19:00:00+09:00"
 */
export function formatKstIsoDateTime(date: Date): string {
  const kst = new Date(date.getTime() + KST_OFFSET_MS);
  return (
    `${kst.getUTCFullYear()}-${pad2(kst.getUTCMonth() + 1)}-${pad2(kst.getUTCDate())}` +
    `T${pad2(kst.getUTCHours())}:${pad2(kst.getUTCMinutes())}:${pad2(kst.getUTCSeconds())}+09:00`
  );
}

/**
 * UI 표시용 KST 날짜+시간 라벨을 만든다.
 * 예: "12월 4일 (금) 19:00~21:00"
 */
export function formatConfirmedDateLabel(
  slot: TimeSlot,
  now: Date = new Date(),
): string {
  const occ = resolveConfirmedOccurrence(slot, now);
  return `${occ.month}월 ${occ.day}일 (${DAY_SHORT_LABELS[occ.dayCode]}) ${pad2(occ.startHour)}:00~${pad2(occ.endHour)}:00`;
}

export function buildConfirmedEventDescription({
  scheduleUrl,
  participantNames = [],
}: {
  scheduleUrl?: string;
  participantNames?: string[];
}): string {
  const lines = ["MOIM에서 확정된 모임 일정입니다."];
  if (participantNames.length > 0) {
    const preview =
      participantNames.length > 6
        ? `${participantNames.slice(0, 6).join(", ")} 외 ${participantNames.length - 6}명`
        : participantNames.join(", ");
    lines.push(`참여자 (${participantNames.length}명): ${preview}`);
  }
  if (scheduleUrl) {
    lines.push(`모임 상세: ${scheduleUrl}`);
  }
  return lines.join("\n");
}

function toGoogleCalendarStamp(date: Date): string {
  const kst = new Date(date.getTime() + KST_OFFSET_MS);
  return (
    `${kst.getUTCFullYear()}${pad2(kst.getUTCMonth() + 1)}${pad2(kst.getUTCDate())}` +
    `T${pad2(kst.getUTCHours())}${pad2(kst.getUTCMinutes())}00`
  );
}

/**
 * 로그인·연동 없이도 브라우저에서 바로 열 수 있는 Google Calendar 일정 추가 URL을 생성한다.
 * ctz=Asia/Seoul을 명시해 해외·UTC 기기에서도 한국 시각으로 정확히 등록된다.
 */
export function buildGoogleCalendarWebUrl({
  title,
  slot,
  scheduleUrl,
  participantNames,
  now = new Date(),
}: {
  title: string;
  slot: TimeSlot;
  scheduleUrl?: string;
  participantNames?: string[];
  now?: Date;
}): string {
  const occ = resolveConfirmedOccurrence(slot, now);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${toGoogleCalendarStamp(occ.start)}/${toGoogleCalendarStamp(occ.end)}`,
    ctz: "Asia/Seoul",
    details: buildConfirmedEventDescription({ scheduleUrl, participantNames }),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * 카카오톡 단톡방 등에 바로 붙여넣을 수 있는 깔끔한 확정 안내 문구를 생성한다.
 */
export function buildConfirmedShareText({
  title,
  slot,
  scheduleUrl,
  participantNames = [],
  now = new Date(),
}: {
  title: string;
  slot: TimeSlot;
  scheduleUrl: string;
  participantNames?: string[];
  now?: Date;
}): string {
  const dateLabel = formatConfirmedDateLabel(slot, now);
  const lines = [`[모임 확정] ${title}`, `• 일시: ${dateLabel}`];
  if (participantNames.length > 0) {
    const preview =
      participantNames.length > 5
        ? `${participantNames.slice(0, 5).join(", ")} 외 ${participantNames.length - 5}명`
        : participantNames.join(", ");
    lines.push(`• 참여: ${preview} (총 ${participantNames.length}명)`);
  }
  lines.push(`• 캘린더 등록 및 상세: ${scheduleUrl}`);
  return lines.join("\n");
}

/**
 * 호스트가 미응답 참여자에게 카카오톡 단톡방 등으로 바로 붙여넣어 공유할 수 있는
 * 리마인드 안내 문구를 생성한다.
 */
export function buildReminderShareText({
  title,
  participantCount,
  candidateDays,
  candidateStartHour,
  candidateEndHour,
  scheduleUrl,
}: {
  title: string;
  participantCount: number;
  candidateDays: readonly ScheduleDayKey[];
  candidateStartHour: number;
  candidateEndHour: number;
  scheduleUrl: string;
}): string {
  const daysText =
    candidateDays.length > 0
      ? candidateDays.map((day) => formatDayShortLabel(day)).join("·")
      : "날짜 협의";
  const statusText =
    participantCount > 0
      ? `현재 ${participantCount}명 응답 완료`
      : "아직 응답 대기 중";

  return [
    `[일정 조율 리마인드] ${title}`,
    `• 후보 시간: ${daysText} ${pad2(candidateStartHour)}:00~${pad2(candidateEndHour)}:00 (${statusText})`,
    `• 아직 입력 전이라면 로그인 없이 30초 만에 가능한 시간을 선택해 주세요!`,
    scheduleUrl,
  ].join("\n");
}

/**
 * 한글 모임 제목도 모든 브라우저(iOS Safari/Android Chrome/Desktop)에서
 * 깨지지 않도록 RFC 5987 Content-Disposition 헤더 값을 생성한다.
 */
export function buildIcsContentDisposition(title: string): string {
  const cleaned = title
    .replace(/[\r\n"\\/:*?<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const baseName = cleaned.length > 0 ? cleaned.slice(0, 50) : "moim-schedule";
  const asciiFallback =
    baseName.replace(/[^A-Za-z0-9._-]/g, "_").replace(/^_+|_+$/g, "") ||
    "moim-schedule";
  const encodedUtf8 = encodeURIComponent(`${baseName}.ics`);
  return `attachment; filename="${asciiFallback}.ics"; filename*=UTF-8''${encodedUtf8}`;
}
