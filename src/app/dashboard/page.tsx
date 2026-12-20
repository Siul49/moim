import Link from "next/link";
import { CalendarDays, Clock, CopyPlus, ExternalLink, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { formatDayShortLabel, formatSlot, parseCandidateDaysJson, parseTimeSlotJson } from "@/lib/scheduling/format";
import { MeetingCardActions } from "./MeetingCardActions";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const schedules = await prisma.schedule.findMany({
    where: { OR: [{ creatorId: user.id }, { participants: { some: { userId: user.id } } }] },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { participants: true } } },
  });

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-brand-text-primary">내 모임 일정 관리</h1>
          <p className="mt-1 text-xs text-brand-text-muted">내가 만들었거나 참여한 모임 일정의 현황입니다.</p>
        </div>
        <Link href="/schedule/create" className="inline-flex h-10 items-center justify-center rounded-xl bg-brand-purple px-5 text-xs font-bold text-white shadow-md hover:bg-brand-purple-hover no-underline">
          새 모임 만들기
        </Link>
      </div>

      {schedules.length === 0 ? (
        <div className="space-y-3 rounded-[1.5rem] border border-brand-border-muted bg-white p-12 text-center text-brand-text-muted shadow-premium">
          <CalendarDays className="mx-auto h-12 w-12 text-brand-purple/40" />
          <p className="text-sm font-extrabold text-brand-text-primary">조율 중인 모임이 없습니다.</p>
          <p className="mx-auto max-w-md text-xs">새 모임을 만들어 초대 링크를 단톡방에 공유해 보세요.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {schedules.map((sched) => {
            const isConfirmed = sched.status === "confirmed";
            const isHost = sched.creatorId === user.id;
            const candidateDays = parseCandidateDaysJson(sched.candidateDays);
            const confirmedSlot = isConfirmed ? parseTimeSlotJson(sched.confirmedSlot) : undefined;
            return (
              <div key={sched.id} className="flex flex-col justify-between rounded-[1.5rem] border border-brand-border-muted bg-white p-5 shadow-premium transition-all hover:shadow-premium-lg">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold ${isConfirmed ? "bg-green-50 text-green-600" : "bg-brand-purple-ring text-brand-purple"}`}>
                        {isConfirmed ? "확정 완료" : "시간 조율 중"}
                      </span>
                      <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${isHost ? "border-brand-purple/20 bg-brand-bg-light text-brand-purple" : "border-brand-border-gray bg-white text-brand-text-muted"}`}>
                        {isHost ? "호스트" : "참여"}
                      </span>
                    </div>
                    <span className="text-[10px] font-semibold text-brand-text-muted">{new Date(sched.createdAt).toLocaleDateString("ko-KR")}</span>
                  </div>

                  <div>
                    <h3 className="truncate text-base font-extrabold text-brand-text-primary">{sched.title}</h3>
                    {confirmedSlot && <p className="mt-1.5 text-xs font-bold text-green-700">확정: {formatSlot(confirmedSlot)}</p>}
                    <div className="mt-2 flex flex-wrap gap-2 text-[10px] font-bold text-brand-text-muted">
                      <span className="inline-flex items-center gap-1 rounded-lg border border-brand-border-muted bg-brand-bg-muted px-2 py-1"><Clock className="h-3 w-3 text-brand-purple" />{sched.durationMinutes}분 소요</span>
                      <span className="inline-flex items-center gap-1 rounded-lg border border-brand-border-muted bg-brand-bg-muted px-2 py-1"><Users className="h-3 w-3 text-brand-purple" />{sched._count.participants}명 참여</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1 border-t border-brand-border-muted pt-3">
                    {candidateDays.slice(0, 4).map((day) => (
                      <span key={day} className="inline-flex h-6 items-center justify-center rounded-lg border border-brand-purple-light/30 bg-brand-purple-ring px-2 text-[10px] font-extrabold text-brand-purple">
                        {formatDayShortLabel(day)}
                      </span>
                    ))}
                    {candidateDays.length > 4 && (
                      <span className="inline-flex h-6 items-center justify-center rounded-lg border border-brand-border-gray bg-white px-2 text-[10px] font-bold text-brand-text-muted">+{candidateDays.length - 4}일</span>
                    )}
                  </div>
                </div>

                <div className="mt-6 flex gap-2 border-t border-brand-border-muted pt-3">
                  <Link href={`/schedule/${sched.id}`} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-brand-border-gray bg-white text-xs font-bold text-brand-text-primary shadow-sm hover:border-brand-purple no-underline">
                    방 진입<ExternalLink className="h-3.5 w-3.5 text-brand-text-muted" />
                  </Link>
                  <Link href={`/schedule/create?from=${encodeURIComponent(sched.id)}`} title="이 모임 설정으로 새 모임 만들기" className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl border border-brand-border-gray bg-white px-2.5 text-xs font-bold text-brand-text-secondary shadow-sm hover:border-brand-purple no-underline">
                    <CopyPlus className="h-3.5 w-3.5" />복제
                  </Link>
                  <MeetingCardActions scheduleId={sched.id} isHost={isHost} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
