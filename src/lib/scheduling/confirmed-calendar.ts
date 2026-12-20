import type { DayCode, ScheduleDayKey, TimeSlot } from "@/types/schedule";
import { DAY_CODE_TO_JS_DAY, DAY_SHORT_LABELS, formatDayShortLabel, formatHour, isDateKey, parseDateKey } from "./format";

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const pad2 = (n: number) => String(n).padStart(2, "0");

export interface ConfirmedOccurrence {
  start: Date; end: Date; year: number; month: number; day: number; startHour: number; endHour: number; dayCode: DayCode;
}

const makeOcc = (year: number, month: number, day: number, dayCode: DayCode, startHour: number, endHour: number): ConfirmedOccurrence => ({
  start: new Date(Date.UTC(year, month - 1, day, startHour) - KST_OFFSET_MS),
  end: new Date(Date.UTC(year, month - 1, day, endHour) - KST_OFFSET_MS),
  year, month, day, startHour, endHour, dayCode,
});

export function resolveConfirmedOccurrence(slot: TimeSlot, now: Date = new Date()): ConfirmedOccurrence {
  if (isDateKey(slot.day)) {
    const p = parseDateKey(slot.day);
    if (!p) throw new Error(`Invalid date key: ${slot.day}`);
    return makeOcc(p.year, p.month, p.day, p.dayCode, slot.startHour, slot.endHour);
  }
  const targetJsDay = DAY_CODE_TO_JS_DAY[slot.day];
  if (targetJsDay === undefined) throw new Error(`Invalid day code: ${slot.day}`);
  const kstNow = new Date(now.getTime() + KST_OFFSET_MS);
  let diffDays = (targetJsDay - kstNow.getUTCDay() + 7) % 7;
  if (diffDays === 0 && slot.startHour * 60 <= kstNow.getUTCHours() * 60 + kstNow.getUTCMinutes()) diffDays = 7;
  const target = new Date(Date.UTC(kstNow.getUTCFullYear(), kstNow.getUTCMonth(), kstNow.getUTCDate() + diffDays));
  return makeOcc(target.getUTCFullYear(), target.getUTCMonth() + 1, target.getUTCDate(), slot.day, slot.startHour, slot.endHour);
}

export function formatKstIsoDateTime(date: Date): string {
  const k = new Date(date.getTime() + KST_OFFSET_MS);
  return `${k.getUTCFullYear()}-${pad2(k.getUTCMonth() + 1)}-${pad2(k.getUTCDate())}T${pad2(k.getUTCHours())}:${pad2(k.getUTCMinutes())}:${pad2(k.getUTCSeconds())}+09:00`;
}

export function formatConfirmedDateLabel(slot: TimeSlot, now: Date = new Date()): string {
  const o = resolveConfirmedOccurrence(slot, now);
  return `${o.month}월 ${o.day}일 (${DAY_SHORT_LABELS[o.dayCode]}) ${formatHour(o.startHour)}~${formatHour(o.endHour)}`;
}

const summarizeNames = (names: string[], max: number) =>
  names.length > max ? `${names.slice(0, max).join(", ")} 외 ${names.length - max}명` : names.join(", ");

export function buildConfirmedEventDescription({ scheduleUrl, participantNames = [] }: { scheduleUrl?: string; participantNames?: string[] }): string {
  const lines = ["MOIM에서 확정된 모임 일정입니다."];
  if (participantNames.length > 0) lines.push(`참여자 (${participantNames.length}명): ${summarizeNames(participantNames, 6)}`);
  if (scheduleUrl) lines.push(`모임 상세: ${scheduleUrl}`);
  return lines.join("\n");
}

function toGoogleStamp(date: Date): string {
  const k = new Date(date.getTime() + KST_OFFSET_MS);
  return `${k.getUTCFullYear()}${pad2(k.getUTCMonth() + 1)}${pad2(k.getUTCDate())}T${pad2(k.getUTCHours())}${pad2(k.getUTCMinutes())}00`;
}

export function buildGoogleCalendarWebUrl({ title, slot, scheduleUrl, participantNames, now = new Date() }: {
  title: string; slot: TimeSlot; scheduleUrl?: string; participantNames?: string[]; now?: Date;
}): string {
  const occ = resolveConfirmedOccurrence(slot, now);
  const params = new URLSearchParams({
    action: "TEMPLATE", text: title, dates: `${toGoogleStamp(occ.start)}/${toGoogleStamp(occ.end)}`,
    ctz: "Asia/Seoul", details: buildConfirmedEventDescription({ scheduleUrl, participantNames }),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildConfirmedShareText({ title, slot, scheduleUrl, participantNames = [], now = new Date() }: {
  title: string; slot: TimeSlot; scheduleUrl: string; participantNames?: string[]; now?: Date;
}): string {
  const lines = [`[모임 확정] ${title}`, `• 일시: ${formatConfirmedDateLabel(slot, now)}`];
  if (participantNames.length > 0) lines.push(`• 참여: ${summarizeNames(participantNames, 5)} (총 ${participantNames.length}명)`);
  lines.push(`• 캘린더 등록 및 상세: ${scheduleUrl}`);
  return lines.join("\n");
}

export function buildReminderShareText({ title, participantCount, candidateDays, candidateStartHour, candidateEndHour, scheduleUrl }: {
  title: string; participantCount: number; candidateDays: readonly ScheduleDayKey[]; candidateStartHour: number; candidateEndHour: number; scheduleUrl: string;
}): string {
  const days = candidateDays.length > 0 ? candidateDays.map(formatDayShortLabel).join("·") : "날짜 협의";
  const status = participantCount > 0 ? `현재 ${participantCount}명 응답 완료` : "아직 응답 대기 중";
  return [
    `[일정 조율 리마인드] ${title}`,
    `• 후보 시간: ${days} ${formatHour(candidateStartHour)}~${formatHour(candidateEndHour)} (${status})`,
    "• 아직 입력 전이라면 로그인 없이 30초 만에 가능한 시간을 선택해 주세요!",
    scheduleUrl,
  ].join("\n");
}

export function buildIcsContentDisposition(title: string): string {
  const cleaned = title.replace(/[\r\n"\\/:*?<>|]/g, " ").replace(/\s+/g, " ").trim();
  const baseName = cleaned.length > 0 ? cleaned.slice(0, 50) : "moim-schedule";
  const asciiFallback = baseName.replace(/[^A-Za-z0-9._-]/g, "_").replace(/^_+|_+$/g, "") || "moim-schedule";
  return `attachment; filename="${asciiFallback}.ics"; filename*=UTF-8''${encodeURIComponent(`${baseName}.ics`)}`;
}
