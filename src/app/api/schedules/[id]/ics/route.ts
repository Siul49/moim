import { NextResponse } from "next/server";
import { getScheduleResult } from "@/lib/schedules/store";
import { buildIcs } from "@/lib/ics/builder";
import { getAppBaseUrl } from "@/lib/og/schedule-og";
import {
  buildConfirmedEventDescription,
  buildIcsContentDisposition,
  resolveConfirmedOccurrence,
} from "@/lib/scheduling/confirmed-calendar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/schedules/[id]/ics
 * 확정된 모임 일정을 RFC 5545 표준 .ics 파일로 내려준다.
 * 서버 응답으로 서빙해 iOS Safari·카카오톡 인앱 브라우저에서도 Apple/기본 캘린더 앱으로 바로 연결된다.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const schedule = await getScheduleResult(id);

  if (!schedule) {
    return NextResponse.json(
      { error: "모임을 찾을 수 없습니다." },
      { status: 404 },
    );
  }

  if (schedule.status !== "confirmed" || !schedule.confirmedSlot) {
    return NextResponse.json(
      { error: "아직 확정되지 않은 모임입니다." },
      { status: 409 },
    );
  }

  const occurrence = resolveConfirmedOccurrence(schedule.confirmedSlot);
  const scheduleUrl = `${getAppBaseUrl()}/schedule/${encodeURIComponent(schedule.id)}`;
  const description = buildConfirmedEventDescription({
    scheduleUrl,
    participantNames: schedule.participants.map((p) => p.name),
  });

  // 동일 모임의 .ics를 다시 받아도 캘린더에 중복 등록되지 않도록 결정적 UID 사용
  const { icsContent } = buildIcs({
    uid: `moim-schedule-${schedule.id}@moim.app`,
    title: schedule.title,
    startAt: occurrence.start,
    endAt: occurrence.end,
    description,
  });

  return new NextResponse(icsContent, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": buildIcsContentDisposition(schedule.title),
      "Cache-Control": "no-store",
    },
  });
}
