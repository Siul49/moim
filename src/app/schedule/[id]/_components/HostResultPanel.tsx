"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarClock, Check, CheckCircle2, Clock3, Copy, CopyPlus, Download, ExternalLink, MessageCircle, Pencil, Sparkles, Users } from "lucide-react";
import { HeatmapGrid } from "@/components/moim/HeatmapGrid";
import { useCopyFeedback } from "@/hooks/useCopyFeedback";
import { buildConfirmedShareText, buildGoogleCalendarWebUrl, buildReminderShareText, formatConfirmedDateLabel } from "@/lib/scheduling/confirmed-calendar";
import { findBestFallbackSlots } from "@/lib/scheduling/fallback-slots";
import { formatHour, formatSlot } from "@/lib/scheduling/format";
import { cn } from "@/lib/utils";
import type { TimeSlot } from "@/types/schedule";
import { formatDayWithDate, type HostSchedule } from "./types";

interface HostViewProps {
  schedule: HostSchedule;
  hostToken: string;
  onScheduleUpdate: (schedule: HostSchedule) => void;
  canManage: boolean;
  onEditMyAvailability?: () => void;
  hasSubmittedAvailability?: boolean;
}

export function HostView({ schedule, hostToken, onScheduleUpdate, canManage, onEditMyAvailability, hasSubmittedAvailability = false }: HostViewProps) {
  return (
    <section className="mx-auto max-w-6xl px-6 pb-28 pt-12">
      <div className="mb-10 grid gap-4 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="text-sm font-extrabold text-brand-purple-light">일정 조율 현황</p>
          <h1 className="mt-3 text-4xl font-extrabold text-brand-text-primary sm:text-5xl">{schedule.title}</h1>
          <p className="mt-4 text-lg font-medium text-brand-text-secondary">
            {schedule.participantCount}명이 응답했습니다. 공통 가능 시간을 {canManage ? "확인하고 최종 일정을 확정하세요." : "확인할 수 있습니다."}
          </p>
        </div>
        <div className="flex h-fit flex-wrap items-center gap-2.5">
          {schedule.status === "open" && onEditMyAvailability && (
            <button type="button" onClick={onEditMyAvailability} className="inline-flex items-center gap-1.5 rounded-xl border border-brand-border-gray bg-white px-4 py-2 text-sm font-bold text-brand-text-primary shadow-sm hover:border-brand-purple hover:text-brand-purple">
              <Pencil className="h-3.5 w-3.5" />
              {hasSubmittedAvailability ? "내 가능 시간 수정" : "내 가능 시간 입력"}
            </button>
          )}
          <div className="rounded-xl border border-brand-border-muted bg-brand-bg-light px-4 py-2 text-sm font-bold text-brand-purple">
            {schedule.status === "confirmed" && schedule.confirmedSlot ? "확정 완료" : "응답 수집 중"}
          </div>
        </div>
      </div>
      <HostResultPanel schedule={schedule} hostToken={hostToken} onScheduleUpdate={onScheduleUpdate} canManage={canManage} />
    </section>
  );
}

export function HostResultPanel({ schedule, hostToken, onScheduleUpdate, canManage }: Omit<HostViewProps, "onEditMyAvailability" | "hasSubmittedAvailability">) {
  const [confirmingKey, setConfirmingKey] = useState("");
  const [confirmError, setConfirmError] = useState("");
  const [insight, setInsight] = useState<{ text: string | null; source: "gemini" | "summary" | null }>({ text: null, source: null });
  const noticeCopy = useCopyFeedback(2000);
  const reminderCopy = useCopyFeedback(2000);

  const participantNames = useMemo(() => schedule.participants.map((p) => p.name), [schedule.participants]);
  const canonicalUrl = typeof window !== "undefined"
    ? `${window.location.origin}/schedule/${encodeURIComponent(schedule.id)}`
    : `/schedule/${encodeURIComponent(schedule.id)}`;

  const fallbackSlots = useMemo(
    () =>
      schedule.commonSlots.length > 0 || schedule.participants.length < 2
        ? []
        : findBestFallbackSlots({
            participants: schedule.participants,
            candidateDays: schedule.candidateDays,
            candidateStartHour: schedule.candidateStartHour,
            candidateEndHour: schedule.candidateEndHour,
            durationMinutes: schedule.durationMinutes,
            limit: 3,
          }),
    [schedule],
  );

  const insightKey = useMemo(() => {
    if (schedule.commonSlots.length > 0) {
      return `c:${schedule.commonSlots.slice(0, 3).map((s) => `${s.day}-${s.startHour}-${s.endHour}`).join("|")}:p${schedule.participants.length}`;
    }
    return fallbackSlots.length > 0
      ? `f:${fallbackSlots.map((i) => `${i.slot.day}-${i.slot.startHour}-${i.slot.endHour}-${i.availableCount}/${i.totalCount}`).join("|")}`
      : "";
  }, [schedule.commonSlots, schedule.participants.length, fallbackSlots]);

  useEffect(() => {
    if (!insightKey) return setInsight({ text: null, source: null });
    const controller = new AbortController();
    setInsight({ text: null, source: null });
    fetch(`/api/schedules/${schedule.id}/insight`, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return { text: null, source: null };
        const d = await res.json();
        return {
          text: typeof d.insight === "string" ? d.insight : null,
          source: d.source === "gemini" || d.source === "summary" ? (d.source as "gemini" | "summary") : null,
        };
      })
      .then(setInsight)
      .catch(() => setInsight({ text: null, source: null }));
    return () => controller.abort();
  }, [schedule.id, insightKey]);

  const heatmap = useMemo(() => {
    const rows = Array.from({ length: schedule.candidateEndHour - schedule.candidateStartHour }, (_, i) => formatHour(schedule.candidateStartHour + i));
    const days = schedule.candidateDays.map((d) => formatDayWithDate(d));
    const total = schedule.participants.length;
    const colors: string[][] = [];
    const tooltips: string[][] = [];
    for (let r = 0; r < rows.length; r += 1) {
      const hour = schedule.candidateStartHour + r;
      const colorRow: string[] = [];
      const tipRow: string[] = [];
      for (const day of schedule.candidateDays) {
        const names = schedule.participants.filter((p) => p.available.some((s) => s.day === day && s.startHour <= hour && s.endHour >= hour + 1)).map((p) => p.name);
        const ratio = total === 0 ? 0 : names.length / total;
        colorRow.push(names.length === 0 ? "bg-brand-bg-light" : ratio <= 0.25 ? "bg-brand-purple/10" : ratio <= 0.5 ? "bg-brand-purple/30" : ratio <= 0.75 ? "bg-brand-purple/60" : "bg-brand-purple-light ring-2 ring-white");
        tipRow.push(total === 0 ? "선택한 참여자 없음" : names.length === 0 ? "가능한 참여자 없음" : `${names.join(", ")} (${names.length}/${total}명)`);
      }
      colors.push(colorRow);
      tooltips.push(tipRow);
    }
    return { rows, days, colors, tooltips };
  }, [schedule]);

  async function confirmSlot(slot: TimeSlot) {
    setConfirmError("");
    const key = `${slot.day}-${slot.startHour}-${slot.endHour}`;
    setConfirmingKey(key);
    try {
      const res = await fetch(`/api/schedules/${schedule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hostToken, confirmedSlot: slot }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error ?? "일정을 확정할 수 없습니다.");
      onScheduleUpdate(result.schedule);
    } catch (caught) {
      setConfirmError(caught instanceof Error ? caught.message : "요청에 실패했습니다.");
    } finally {
      setConfirmingKey("");
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <section className="grid gap-6 rounded-[2rem] border border-brand-border-muted bg-white p-6 shadow-premium-lg sm:p-8">
        {schedule.status === "confirmed" && schedule.confirmedSlot && (
          <div className="rounded-[1.5rem] border border-green-100 bg-green-50/70 p-5 text-green-800 shadow-sm">
            <p className="flex items-center gap-2 text-lg font-extrabold"><CheckCircle2 className="h-5 w-5" />시간이 확정되었습니다</p>
            <p className="mt-2 text-2xl font-black">{formatConfirmedDateLabel(schedule.confirmedSlot)}</p>
            <p className="mt-1 text-xs font-semibold text-green-700/90">{formatSlot(schedule.confirmedSlot)} · 참여 {schedule.participants.length}명</p>
          </div>
        )}

        <div>
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-extrabold text-brand-text-primary">모두가 가능한 시간</h2>
              <p className="mt-1 text-sm font-medium text-brand-text-muted">색이 진할수록 더 많은 참여자가 선택한 시간입니다.</p>
            </div>
            <Clock3 className="h-6 w-6 text-brand-purple-light" />
          </div>
          <HeatmapGrid rows={heatmap.rows} days={heatmap.days} colors={heatmap.colors} cellTooltips={heatmap.tooltips} />
        </div>

        {schedule.participants.length === 0 ? (
          <p className="rounded-2xl border border-brand-border-muted bg-brand-bg-light p-4 text-sm font-bold text-brand-text-muted">아직 제출한 참여자가 없습니다</p>
        ) : (
          <div className="grid gap-3" data-testid="common-slots">
            <h3 className="text-lg font-extrabold text-brand-text-primary">추천 시간</h3>
            {insight.text && (
              <div data-testid="ai-insight" className="rounded-[1.5rem] border border-brand-border-muted bg-gradient-to-br from-brand-bg-light to-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-600">
                    <Sparkles className="h-3.5 w-3.5" />{insight.source === "gemini" ? "Gemini AI" : "일정 분석 요약"}
                  </span>
                  {schedule.commonSlots.length === 0 && fallbackSlots.length > 0 && (
                    <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">대안 시간 분석</span>
                  )}
                </div>
                <p className="mt-3 text-sm font-bold leading-relaxed text-brand-text-primary sm:text-base">{insight.text}</p>
              </div>
            )}

            {schedule.commonSlots.length > 0 ? (
              <ul className="grid gap-3">
                {schedule.commonSlots.map((slot, index) => {
                  const key = `${slot.day}-${slot.startHour}-${slot.endHour}`;
                  return (
                    <li key={key} className="grid gap-4 rounded-[1.5rem] border border-brand-border-muted bg-gradient-to-br from-brand-bg-light to-white p-5 shadow-premium sm:grid-cols-[1fr_auto] sm:items-center">
                      <div>
                        <span className="inline-flex rounded-full bg-brand-bg-muted px-3 py-1 text-xs font-bold text-brand-purple">{index + 1}순위 추천</span>
                        <p className="mt-2 text-xl font-extrabold text-brand-text-primary">{formatSlot(slot)}</p>
                        <p className="mt-1 text-xs font-bold text-brand-purple-light">{schedule.participants.length}명 기준 전원 가능</p>
                      </div>
                      {canManage ? (
                        <button type="button" className="moim-btn-primary h-11 px-5 text-sm font-bold" disabled={schedule.status === "confirmed" || confirmingKey === key} onClick={() => confirmSlot(slot)}>
                          {confirmingKey === key ? "확정 중" : "이 시간 확정"}
                        </button>
                      ) : (
                        <span className="inline-flex h-11 items-center justify-center rounded-xl border border-brand-border-muted bg-white px-5 text-sm font-bold text-brand-purple">추천 시간</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : fallbackSlots.length > 0 ? (
              <div className="grid gap-3">
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm font-bold text-amber-900">
                  전원 가능한 시간은 아직 없지만, 불참자가 가장 적은 대안 시간입니다.
                </div>
                <ul className="grid gap-3" data-testid="fallback-slots">
                  {fallbackSlots.map((item, idx) => (
                    <li key={`${item.slot.day}-${item.slot.startHour}-${item.slot.endHour}`} className="grid gap-2 rounded-[1.5rem] border border-brand-border-muted bg-gradient-to-br from-brand-bg-light to-white p-5 shadow-premium">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-brand-bg-muted px-3 py-1 text-xs font-bold text-brand-purple">최다 참석 대안 {idx + 1}</span>
                        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">{item.availableCount}/{item.totalCount}명 가능</span>
                      </div>
                      <p className="mt-1 text-xl font-extrabold text-brand-text-primary">{formatSlot(item.slot)}</p>
                      <p className="text-xs font-semibold text-brand-text-secondary">가능: {item.availableNames.join(", ")}</p>
                      {item.absentNames.length > 0 && <p className="text-xs font-bold text-amber-700">불참(조율 필요): {item.absentNames.join(", ")}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="rounded-2xl border border-brand-border-muted bg-brand-bg-light p-4 text-sm font-bold text-brand-text-muted">아직 겹치는 시간이 없습니다</p>
            )}
            {confirmError && <p role="alert" className="text-sm font-semibold text-destructive">{confirmError}</p>}
          </div>
        )}
      </section>

      <aside className="grid h-fit gap-5">
        <section className="rounded-[2rem] border border-brand-border-muted bg-white p-6 shadow-premium">
          <div className="mb-5 flex items-center gap-2 text-xl font-extrabold text-brand-text-primary"><Users className="h-5 w-5 text-brand-purple" />참여자 현황</div>
          <ul className="grid gap-3">
            {schedule.participants.length > 0 ? schedule.participants.map((p) => (
              <li key={p.id} className="grid gap-2 rounded-2xl border border-brand-border-muted bg-brand-bg-light p-4">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-brand-bg-muted text-sm font-bold text-brand-purple">{p.name.slice(0, 1)}</span>
                  <div>
                    <p className="font-extrabold text-brand-text-primary">{p.name}</p>
                    <p className="text-xs font-semibold text-brand-purple-light">응답 완료</p>
                  </div>
                </div>
                <p className="text-xs font-semibold leading-relaxed text-brand-text-muted">{p.available.map(formatSlot).join(", ")}</p>
              </li>
            )) : <li className="rounded-2xl border border-brand-border-muted bg-brand-bg-light p-4 text-sm font-bold text-brand-text-muted">대기 중</li>}
          </ul>
        </section>

        {canManage && schedule.status === "open" && (
          <button
            type="button"
            onClick={() => reminderCopy.copy(buildReminderShareText({ title: schedule.title, participantCount: schedule.participantCount, candidateDays: schedule.candidateDays, candidateStartHour: schedule.candidateStartHour, candidateEndHour: schedule.candidateEndHour, scheduleUrl: canonicalUrl }))}
            className={cn("inline-flex h-14 items-center justify-center gap-2 rounded-[1.25rem] text-base font-extrabold shadow-sm", reminderCopy.copied ? "bg-[#e7f8ee] text-[#1f9254]" : "bg-[#fee500] text-[#191919] hover:bg-[#ebd200]")}
          >
            {reminderCopy.copied ? <Check className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}
            {reminderCopy.copied ? "단톡방 리마인드 문구 복사됨" : "미응답자 카톡 리마인드 복사"}
          </button>
        )}

        {schedule.status === "confirmed" && schedule.confirmedSlot ? (
          <section className="rounded-[2rem] border border-brand-border-muted bg-brand-bg-light p-6">
            <div className="mb-2 flex items-center gap-2 text-lg font-extrabold text-brand-text-primary"><CalendarClock className="h-5 w-5 text-brand-purple" />캘린더에 추가 · 공유</div>
            <p className="mb-4 text-xs font-semibold leading-relaxed text-brand-text-muted">확정된 일정({formatConfirmedDateLabel(schedule.confirmedSlot)})을 등록하거나 공유하세요.</p>
            <div className="grid gap-2.5">
              <a href={buildGoogleCalendarWebUrl({ title: schedule.title, slot: schedule.confirmedSlot, scheduleUrl: canonicalUrl, participantNames })} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-brand-border-muted bg-white text-sm font-bold text-brand-text-primary shadow-sm hover:border-brand-purple no-underline">
                <ExternalLink className="h-4 w-4 text-brand-purple" />Google 캘린더 웹으로 추가
              </a>
              <a href={`/api/schedules/${encodeURIComponent(schedule.id)}/ics`} download className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-text-primary text-sm font-bold text-white shadow-sm no-underline">
                <Download className="h-4 w-4" />Apple · Outlook 캘린더 (.ics)
              </a>
              <button
                type="button"
                onClick={() => schedule.confirmedSlot && noticeCopy.copy(buildConfirmedShareText({ title: schedule.title, slot: schedule.confirmedSlot, scheduleUrl: canonicalUrl, participantNames }))}
                className={cn("inline-flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold shadow-sm", noticeCopy.copied ? "bg-[#e7f8ee] text-[#1f9254]" : "bg-[#fee500] text-[#191919] hover:bg-[#ebd200]")}
              >
                {noticeCopy.copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {noticeCopy.copied ? "확정 안내 문구 복사됨" : "단톡방 확정 공지 복사"}
              </button>
              {canManage && (
                <Link href={`/schedule/create?from=${encodeURIComponent(schedule.id)}`} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-brand-border-muted bg-white text-sm font-bold text-brand-purple shadow-sm no-underline">
                  <CopyPlus className="h-4 w-4" />같은 설정으로 다음 모임 만들기
                </Link>
              )}
            </div>
          </section>
        ) : (
          <section className="rounded-[2rem] border border-brand-border-muted bg-brand-bg-light p-6">
            <div className="mb-3 flex items-center gap-2 text-lg font-extrabold text-brand-text-primary"><CalendarClock className="h-5 w-5 text-brand-purple" />다음 단계</div>
            <p className="text-xs font-semibold leading-relaxed text-brand-text-muted">시간이 확정되면 확정 공지 복사, .ics 다운로드, Google 캘린더 추가 버튼이 표시됩니다.</p>
          </section>
        )}
      </aside>
    </div>
  );
}
