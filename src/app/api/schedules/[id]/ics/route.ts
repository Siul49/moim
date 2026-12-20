import { NextResponse } from "next/server";
import { getScheduleResult } from "@/lib/schedules/store";
import { buildIcs } from "@/lib/ics/builder";
import { getAppBaseUrl } from "@/lib/og/schedule-og";
import { buildConfirmedEventDescription, buildIcsContentDisposition, resolveConfirmedOccurrence } from "@/lib/scheduling/confirmed-calendar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const schedule = await getScheduleResult(id);
  if (!schedule) return NextResponse.json({ error: "모임을 찾을 수 없습니다." }, { status: 404 });
  if (schedule.status !== "confirmed" || !schedule.confirmedSlot) {
    return NextResponse.json({ error: "아직 확정되지 않은 모임입니다." }, { status: 409 });
  }

  const occ = resolveConfirmedOccurrence(schedule.confirmedSlot);
  const { icsContent } = buildIcs({
    uid: `moim-schedule-${schedule.id}@moim.app`,
    title: schedule.title,
    startAt: occ.start,
    endAt: occ.end,
    description: buildConfirmedEventDescription({
      scheduleUrl: `${getAppBaseUrl()}/schedule/${encodeURIComponent(schedule.id)}`,
      participantNames: schedule.participants.map((p) => p.name),
    }),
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
