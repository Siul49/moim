import { randomUUID } from "crypto";

export interface EventInput {
  uid?: string;
  title: string;
  startAt: Date;
  endAt: Date;
  location?: string;
  description?: string;
}

export interface BuiltEvent {
  uid: string;
  icsContent: string;
}

function toIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/**
 * RFC 5545 §3.1: 물리 줄이 75 UTF-8 옥텟을 넘지 않도록 코드 포인트 단위로 폴딩한다.
 * 코드 포인트 이터레이션을 사용해 이모지 등 UTF-16 서로게이트 쌍이 절단되지 않는다.
 */
function foldLine(line: string): string {
  if (Buffer.byteLength(line, "utf8") <= 75) return line;

  const parts: string[] = [];
  let current = "";
  let currentBytes = 0;
  let limit = 75;

  for (const ch of line) {
    const chBytes = Buffer.byteLength(ch, "utf8");
    if (currentBytes + chBytes > limit && current.length > 0) {
      parts.push(current);
      current = ch;
      currentBytes = chBytes;
      limit = 74;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }

  if (current.length > 0) parts.push(current);
  return parts.join("\r\n ");
}

export function buildIcs(input: EventInput): BuiltEvent {
  const uid = input.uid ?? `${randomUUID()}@moim.app`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Moim//Moim CalDAV//KO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    foldLine(`UID:${uid}`),
    `DTSTAMP:${toIcsUtc(new Date())}`,
    `DTSTART:${toIcsUtc(input.startAt)}`,
    `DTEND:${toIcsUtc(input.endAt)}`,
    foldLine(`SUMMARY:${escapeIcsText(input.title)}`),
  ];

  if (input.location) lines.push(foldLine(`LOCATION:${escapeIcsText(input.location)}`));
  if (input.description) lines.push(foldLine(`DESCRIPTION:${escapeIcsText(input.description)}`));
  lines.push("END:VEVENT", "END:VCALENDAR");

  return { uid, icsContent: lines.join("\r\n") + "\r\n" };
}
