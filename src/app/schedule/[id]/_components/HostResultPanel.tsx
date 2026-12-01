"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  CopyPlus,
  Download,
  ExternalLink,
  Loader2,
  MessageCircle,
  Sparkles,
  Users,
} from "lucide-react";
import {
  EmptyAvatar,
  HeatmapGrid,
  PurpleButton,
} from "@/components/moim/reference-ui";
import { useCopyFeedback } from "@/hooks/useCopyFeedback";
import {
  buildConfirmedEventDescription,
  buildConfirmedShareText,
  buildGoogleCalendarWebUrl,
  buildReminderShareText,
  formatConfirmedDateLabel,
  formatKstIsoDateTime,
  resolveConfirmedOccurrence,
} from "@/lib/scheduling/confirmed-calendar";
import { findBestFallbackSlots } from "@/lib/scheduling/fallback-slots";
import { formatHour, formatSlot } from "@/lib/scheduling/format";
import { cn } from "@/lib/utils";
import type { TimeSlot } from "@/types/schedule";
import { formatDayWithDate, type HostSchedule } from "./types";

export function HostView({
  schedule,
  hostToken,
  onScheduleUpdate,
  canManage,
}: {
  schedule: HostSchedule;
  hostToken: string;
  onScheduleUpdate: (schedule: HostSchedule) => void;
  canManage: boolean;
}) {
  return (
    <section className="mx-auto max-w-6xl px-6 pb-28 pt-12">
      <div className="mb-10 grid gap-4 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="text-sm font-extrabold text-brand-purple-light">
            일정 조율 현황
          </p>
          <h1 className="mt-3 text-4xl font-extrabold tracking-normal text-brand-text-primary sm:text-5xl">
            {schedule.title}
          </h1>
          <p className="mt-4 text-lg font-medium text-brand-text-secondary">
            {schedule.participantCount}명이 응답했습니다. 공통 가능 시간을
            {canManage
              ? " 확인하고 최종 일정을 확정하세요."
              : " 확인할 수 있습니다."}
          </p>
        </div>
        <div className="rounded-xl border border-brand-border-muted bg-brand-bg-light px-4 py-2 text-sm font-bold text-brand-purple h-fit">
          {schedule.status === "confirmed" && schedule.confirmedSlot
            ? "확정 완료"
            : "응답 수집 중"}
        </div>
      </div>

      <HostResultPanel
        schedule={schedule}
        hostToken={hostToken}
        onScheduleUpdate={onScheduleUpdate}
        canManage={canManage}
      />
    </section>
  );
}

export function HostResultPanel({
  schedule,
  hostToken,
  onScheduleUpdate,
  canManage,
}: {
  schedule: HostSchedule;
  hostToken: string;
  onScheduleUpdate: (schedule: HostSchedule) => void;
  canManage: boolean;
}) {
  const [confirmingKey, setConfirmingKey] = useState("");
  const [confirmError, setConfirmError] = useState("");
  const [insight, setInsight] = useState<string | null>(null);
  const [insightSource, setInsightSource] = useState<"gemini" | "summary" | null>(
    null,
  );
  const [googleLinked, setGoogleLinked] = useState(false);
  const [registeringGoogle, setRegisteringGoogle] = useState(false);
  const [googleEventLink, setGoogleEventLink] = useState<string | null>(null);
  const [calendarRegisterMessage, setCalendarRegisterMessage] = useState("");
  const { copied: copiedNotice, copy: copyNoticeText } = useCopyFeedback(2000);
  const { copied: copiedReminder, copy: copyReminderText } =
    useCopyFeedback(2000);

  // 확정된 화면에서 연동 캘린더 원클릭 등록 버튼을 제공하기 위해 연동 상태를 확인한다.
  useEffect(() => {
    if (schedule.status !== "confirmed") return;
    let active = true;
    fetch("/api/calendar/status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setGoogleLinked(Boolean(data.googleConnected));
      })
      .catch(() => {
        // 비로그인/네트워크 실패 시 웹 추가·ICS 다운로드만 노출
      });
    return () => {
      active = false;
    };
  }, [schedule.status]);

  const participantNames = useMemo(
    () => schedule.participants.map((p) => p.name),
    [schedule.participants],
  );

  const canonicalScheduleUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/schedule/${encodeURIComponent(schedule.id)}`
      : `/schedule/${encodeURIComponent(schedule.id)}`;

  async function registerToConnectedGoogleCalendar() {
    if (!schedule.confirmedSlot || registeringGoogle) return;
    setRegisteringGoogle(true);
    setCalendarRegisterMessage("");

    try {
      const occ = resolveConfirmedOccurrence(schedule.confirmedSlot);
      const description = buildConfirmedEventDescription({
        scheduleUrl: canonicalScheduleUrl,
        participantNames,
      });

      const response = await fetch("/api/google/events/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          calendarId: "primary",
          summary: schedule.title,
          startDateTime: formatKstIsoDateTime(occ.start),
          endDateTime: formatKstIsoDateTime(occ.end),
          timeZone: "Asia/Seoul",
          description,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(
          result.error ?? "Google 캘린더에 일정을 등록하지 못했습니다.",
        );
      }

      setGoogleEventLink(result.event?.htmlLink ?? null);
      setCalendarRegisterMessage("내 Google 캘린더에 일정이 등록되었습니다!");
    } catch (caught) {
      setCalendarRegisterMessage(
        caught instanceof Error
          ? caught.message
          : "캘린더 등록 중 오류가 발생했습니다.",
      );
    } finally {
      setRegisteringGoogle(false);
    }
  }

  async function copyConfirmedAnnouncement() {
    if (!schedule.confirmedSlot) return;
    const text = buildConfirmedShareText({
      title: schedule.title,
      slot: schedule.confirmedSlot,
      scheduleUrl: canonicalScheduleUrl,
      participantNames,
    });
    await copyNoticeText(text);
  }

  const fallbackSlots = useMemo(() => {
    if (schedule.commonSlots.length > 0 || schedule.participants.length < 2) {
      return [];
    }
    return findBestFallbackSlots({
      participants: schedule.participants,
      candidateDays: schedule.candidateDays,
      candidateStartHour: schedule.candidateStartHour,
      candidateEndHour: schedule.candidateEndHour,
      durationMinutes: schedule.durationMinutes,
      limit: 3,
    });
  }, [
    schedule.commonSlots.length,
    schedule.participants,
    schedule.candidateDays,
    schedule.candidateStartHour,
    schedule.candidateEndHour,
    schedule.durationMinutes,
  ]);

  // 추천 시간 또는 최다 참석 대안 시간이 있을 때 AI/요약 해설을 불러온다.
  // 슬롯 구성이나 참여자 가용 상태가 바뀌면 다시 요청한다.
  const insightKey = useMemo(() => {
    if (schedule.commonSlots.length > 0) {
      return `common:${schedule.commonSlots
        .slice(0, 3)
        .map((s) => `${s.day}-${s.startHour}-${s.endHour}`)
        .join("|")}:p${schedule.participants.length}`;
    }
    if (fallbackSlots.length > 0) {
      return `fallback:${fallbackSlots
        .map(
          (item) =>
            `${item.slot.day}-${item.slot.startHour}-${item.slot.endHour}-${item.availableCount}/${item.totalCount}`,
        )
        .join("|")}`;
    }
    return "";
  }, [schedule.commonSlots, schedule.participants.length, fallbackSlots]);

  useEffect(() => {
    if (!insightKey) {
      setInsight(null);
      setInsightSource(null);
      return;
    }
    const controller = new AbortController();
    // 추천이나 대안이 바뀌면 이전 해설을 먼저 비워 stale 노출을 막는다.
    setInsight(null);
    setInsightSource(null);
    fetch(`/api/schedules/${schedule.id}/insight`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return { insight: null, source: null };
        const data = await res.json();
        return {
          insight: typeof data.insight === "string" ? data.insight : null,
          source:
            data.source === "gemini" || data.source === "summary"
              ? data.source
              : null,
        };
      })
      .then((next) => {
        setInsight(next.insight);
        setInsightSource(next.source);
      })
      .catch(() => {
        // 해설은 부가 기능이므로 실패 시 노출하지 않는다(abort 포함).
        setInsight(null);
        setInsightSource(null);
      });
    return () => {
      controller.abort();
    };
  }, [schedule.id, insightKey]);

  async function copyReminderMessage() {
    const text = buildReminderShareText({
      title: schedule.title,
      participantCount: schedule.participantCount,
      candidateDays: schedule.candidateDays,
      candidateStartHour: schedule.candidateStartHour,
      candidateEndHour: schedule.candidateEndHour,
      scheduleUrl: canonicalScheduleUrl,
    });
    await copyReminderText(text);
  }

  const heatmapRows = useMemo(() => {
    const r = [];
    for (
      let h = schedule.candidateStartHour;
      h < schedule.candidateEndHour;
      h++
    ) {
      r.push(formatHour(h));
    }
    return r;
  }, [schedule.candidateStartHour, schedule.candidateEndHour]);

  const heatmapDays = useMemo(() => {
    return schedule.candidateDays.map((d) => formatDayWithDate(d));
  }, [schedule.candidateDays]);

  const heatmapColors = useMemo(() => {
    const total = schedule.participants.length;
    return heatmapRows.map((_, rowIndex) => {
      const hour = schedule.candidateStartHour + rowIndex;
      return schedule.candidateDays.map((dayCode) => {
        if (total === 0) return "bg-brand-bg-light";
        const count = schedule.participants.filter((p) =>
          p.available.some(
            (slot) =>
              slot.day === dayCode &&
              slot.startHour <= hour &&
              slot.endHour >= hour + 1,
          ),
        ).length;
        const ratio = count / total;
        if (count === 0) return "bg-brand-bg-light";
        if (ratio <= 0.25) return "bg-brand-purple/10";
        if (ratio <= 0.5) return "bg-brand-purple/30";
        if (ratio <= 0.75) return "bg-brand-purple/60";
        return "bg-brand-purple-light ring-2 ring-white";
      });
    });
  }, [
    schedule.participants,
    schedule.candidateDays,
    schedule.candidateStartHour,
    heatmapRows,
  ]);

  const heatmapTooltips = useMemo(() => {
    const total = schedule.participants.length;
    return heatmapRows.map((_, rowIndex) => {
      const hour = schedule.candidateStartHour + rowIndex;
      return schedule.candidateDays.map((dayCode) => {
        if (total === 0) return "선택한 참여자 없음";
        const availableParticipants = schedule.participants
          .filter((p) =>
            p.available.some(
              (slot) =>
                slot.day === dayCode &&
                slot.startHour <= hour &&
                slot.endHour >= hour + 1,
            ),
          )
          .map((p) => p.name);

        if (availableParticipants.length === 0) {
          return "가능한 참여자 없음";
        }
        return `${availableParticipants.join(", ")} (${availableParticipants.length}/${total}명)`;
      });
    });
  }, [
    schedule.participants,
    schedule.candidateDays,
    schedule.candidateStartHour,
    heatmapRows,
  ]);

  async function confirmSlot(slot: TimeSlot) {
    setConfirmError("");
    const key = `${slot.day}-${slot.startHour}-${slot.endHour}`;
    setConfirmingKey(key);

    try {
      const response = await fetch(`/api/schedules/${schedule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hostToken, confirmedSlot: slot }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error ?? "일정을 확정할 수 없습니다.");
      }
      onScheduleUpdate(result.schedule);
    } catch (caught) {
      setConfirmError(
        caught instanceof Error ? caught.message : "요청에 실패했습니다.",
      );
    } finally {
      setConfirmingKey("");
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <section className="grid gap-6 rounded-[2rem] border border-brand-border-muted bg-white p-6 shadow-premium-lg sm:p-8">
        {schedule.status === "confirmed" && schedule.confirmedSlot ? (
          <div className="rounded-[1.5rem] bg-green-50/70 p-5 text-green-800 border border-green-100 shadow-sm animate-fadeIn">
            <p className="text-lg font-extrabold flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-800" />
              시간이 확정되었습니다
            </p>
            <p className="mt-2 font-black text-2xl">
              {formatConfirmedDateLabel(schedule.confirmedSlot)}
            </p>
            <p className="mt-1 text-xs font-semibold text-green-700/90">
              {formatSlot(schedule.confirmedSlot)} · 참여{" "}
              {schedule.participants.length}명
            </p>
          </div>
        ) : null}

        <div>
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-brand-text-primary">
                모두가 가능한 시간
              </h2>
              <p className="mt-1 text-sm font-medium text-brand-text-muted">
                색이 진할수록 더 많은 참여자가 선택한 시간입니다.
              </p>
            </div>
            <Clock3 className="h-6 w-6 text-brand-purple-light" />
          </div>
          <HeatmapGrid
            rows={heatmapRows}
            days={heatmapDays}
            colors={heatmapColors}
            cellTooltips={heatmapTooltips}
          />
        </div>

        {schedule.participants.length === 0 ? (
          <p className="rounded-2xl bg-brand-bg-light p-4 text-sm font-bold text-brand-text-muted border border-brand-border-muted">
            아직 제출한 참여자가 없습니다
          </p>
        ) : (
          <div className="grid gap-3" data-testid="common-slots">
            <h3 className="text-lg font-extrabold text-brand-text-primary">
              추천 시간
            </h3>
            {insight ? (
              <div
                data-testid="ai-insight"
                className="rounded-[1.5rem] border border-brand-border-muted bg-gradient-to-br from-brand-bg-light to-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-600">
                    <Sparkles className="h-3.5 w-3.5" />
                    {insightSource === "gemini" ? "Gemini AI" : "일정 분석 요약"}
                  </span>
                  {schedule.commonSlots.length === 0 &&
                  fallbackSlots.length > 0 ? (
                    <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">
                      대안 시간 분석
                    </span>
                  ) : null}
                </div>
                <p className="mt-3 text-sm font-bold leading-relaxed text-brand-text-primary sm:text-base">
                  {insight}
                </p>
              </div>
            ) : null}
            {schedule.commonSlots.length > 0 ? (
              <ul className="grid gap-3">
                {schedule.commonSlots.map((slot, index) => {
                  const key = `${slot.day}-${slot.startHour}-${slot.endHour}`;
                  return (
                    <li
                      key={key}
                      className="grid gap-4 rounded-[1.5rem] border border-brand-border-muted bg-gradient-to-br from-brand-bg-light to-white p-5 sm:grid-cols-[1fr_auto] sm:items-center shadow-premium hover:border-brand-purple-light transition-all duration-200"
                    >
                      <div>
                        <span className="inline-flex items-center rounded-full bg-brand-bg-muted px-3 py-1 text-xs font-bold text-brand-purple">
                          {index + 1}순위 추천
                        </span>
                        <p className="mt-2 text-xl font-extrabold text-brand-text-primary">
                          {formatSlot(slot)}
                        </p>
                        <p className="mt-1 text-xs font-bold text-brand-purple-light">
                          {schedule.participants.length}명 기준 전원 가능
                        </p>
                      </div>
                      {canManage ? (
                        <PurpleButton
                          type="button"
                          className="h-11 px-5 text-sm font-bold shadow-sm"
                          disabled={
                            schedule.status === "confirmed" ||
                            confirmingKey === key
                          }
                          onClick={() => confirmSlot(slot)}
                        >
                          {confirmingKey === key ? "확정 중" : "이 시간 확정"}
                        </PurpleButton>
                      ) : (
                        <span className="inline-flex h-11 items-center justify-center rounded-xl border border-brand-border-muted bg-white px-5 text-sm font-bold text-brand-purple shadow-sm">
                          추천 시간
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : fallbackSlots.length > 0 ? (
              <div className="grid gap-3">
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm font-bold text-amber-900">
                  <p>전원 가능한 시간은 아직 없지만, 불참자가 가장 적은 대안 시간입니다.</p>
                  <p className="mt-1 text-xs font-semibold text-amber-800/90">
                    일정 확정은 전원 가능 시간이 생겼을 때 진행할 수 있습니다.
                  </p>
                </div>
                <ul className="grid gap-3" data-testid="fallback-slots">
                  {fallbackSlots.map((item, index) => {
                    const key = `${item.slot.day}-${item.slot.startHour}-${item.slot.endHour}`;
                    return (
                      <li
                        key={key}
                        className="grid gap-2 rounded-[1.5rem] border border-brand-border-muted bg-gradient-to-br from-brand-bg-light to-white p-5 shadow-premium"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center rounded-full bg-brand-bg-muted px-3 py-1 text-xs font-bold text-brand-purple">
                            최다 참석 대안 {index + 1}
                          </span>
                          <span className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                            {item.availableCount}/{item.totalCount}명 가능
                          </span>
                        </div>
                        <p className="mt-1 text-xl font-extrabold text-brand-text-primary">
                          {formatSlot(item.slot)}
                        </p>
                        <p className="text-xs font-semibold text-brand-text-secondary">
                          가능: {item.availableNames.join(", ")}
                        </p>
                        {item.absentNames.length > 0 ? (
                          <p className="text-xs font-bold text-amber-700">
                            불참(조율 필요): {item.absentNames.join(", ")}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <p className="rounded-2xl bg-brand-bg-light p-4 text-sm font-bold text-brand-text-muted border border-brand-border-muted">
                아직 겹치는 시간이 없습니다
              </p>
            )}
            {confirmError ? (
              <p
                role="alert"
                className="text-sm text-destructive font-semibold"
              >
                {confirmError}
              </p>
            ) : null}
          </div>
        )}
      </section>

      <aside className="grid h-fit gap-5">
        <section className="rounded-[2rem] border border-brand-border-muted bg-white p-6 shadow-premium">
          <div className="mb-5 flex items-center gap-2 text-xl font-extrabold text-brand-text-primary">
            <Users className="h-5 w-5 text-brand-purple" />
            참여자 현황
          </div>
          <ul className="grid gap-3">
            {schedule.participants.length > 0 ? (
              schedule.participants.map((participant) => (
                <li
                  key={participant.id}
                  className="grid gap-2 rounded-2xl bg-brand-bg-light p-4 border border-brand-border-muted hover:border-brand-purple-light transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <EmptyAvatar>{participant.name.slice(0, 1)}</EmptyAvatar>
                    <div>
                      <p className="font-extrabold text-brand-text-primary">
                        {participant.name}
                      </p>
                      <p className="text-xs font-semibold text-brand-purple-light">
                        응답 완료
                      </p>
                    </div>
                  </div>
                  <p className="text-xs font-semibold leading-relaxed text-brand-text-muted">
                    {participant.available.map(formatSlot).join(", ")}
                  </p>
                </li>
              ))
            ) : (
              <li className="rounded-2xl bg-brand-bg-light p-4 text-sm font-bold text-brand-text-muted border border-brand-border-muted">
                대기 중
              </li>
            )}
          </ul>
        </section>

        {canManage && schedule.status === "open" ? (
          <button
            type="button"
            onClick={copyReminderMessage}
            className={cn(
              "inline-flex h-14 items-center justify-center gap-2 rounded-[1.25rem] text-base font-extrabold transition-all hover:scale-[1.02] active:scale-[0.98] shadow-sm cursor-pointer",
              copiedReminder
                ? "bg-[#e7f8ee] text-[#1f9254]"
                : "bg-[#fee500] text-[#191919] hover:bg-[#ebd200]",
            )}
          >
            {copiedReminder ? (
              <>
                <Check className="h-5 w-5" />
                단톡방 리마인드 문구 복사됨
              </>
            ) : (
              <>
                <MessageCircle className="h-5 w-5" />
                미응답자 카톡 리마인드 복사
              </>
            )}
          </button>
        ) : null}

        {schedule.status === "confirmed" && schedule.confirmedSlot ? (
          <section className="rounded-[2rem] border border-brand-border-muted bg-brand-bg-light p-6">
            <div className="mb-2 flex items-center gap-2 text-lg font-extrabold text-brand-text-primary">
              <CalendarClock className="h-5 w-5 text-brand-purple" />
              캘린더에 추가 · 공유
            </div>
            <p className="mb-4 text-xs font-semibold leading-relaxed text-brand-text-muted">
              확정된 일정({formatConfirmedDateLabel(schedule.confirmedSlot)})을
              원클릭으로 캘린더에 등록하거나 단톡방에 공유하세요.
            </p>
            <div className="grid gap-2.5">
              {googleLinked ? (
                <button
                  type="button"
                  onClick={registerToConnectedGoogleCalendar}
                  disabled={registeringGoogle || Boolean(googleEventLink)}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-purple text-sm font-bold text-white hover:bg-brand-purple-hover disabled:opacity-60 transition-all shadow-sm"
                >
                  {registeringGoogle ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Google 캘린더 등록 중...
                    </>
                  ) : googleEventLink ? (
                    <>
                      <Check className="h-4 w-4" />내 Google 캘린더 등록 완료
                    </>
                  ) : (
                    <>
                      <CalendarPlus className="h-4 w-4" />내 Google 캘린더에
                      바로 등록
                    </>
                  )}
                </button>
              ) : null}

              <a
                href={buildGoogleCalendarWebUrl({
                  title: schedule.title,
                  slot: schedule.confirmedSlot,
                  scheduleUrl: canonicalScheduleUrl,
                  participantNames,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-brand-border-muted bg-white text-sm font-bold text-brand-text-primary hover:border-brand-purple transition-all no-underline shadow-sm"
              >
                <ExternalLink className="h-4 w-4 text-brand-purple" />
                Google 캘린더 웹으로 추가
              </a>

              <a
                href={`/api/schedules/${encodeURIComponent(schedule.id)}/ics`}
                download
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-text-primary text-sm font-bold text-white hover:opacity-90 transition-all no-underline shadow-sm"
              >
                <Download className="h-4 w-4" />
                Apple · Outlook 캘린더 (.ics)
              </a>

              <button
                type="button"
                onClick={copyConfirmedAnnouncement}
                className={cn(
                  "inline-flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold transition-all shadow-sm",
                  copiedNotice
                    ? "bg-[#e7f8ee] text-[#1f9254]"
                    : "bg-[#fee500] text-[#191919] hover:bg-[#ebd200]",
                )}
              >
                {copiedNotice ? (
                  <>
                    <Check className="h-4 w-4" />
                    확정 안내 문구 복사됨
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    단톡방 확정 공지 복사
                  </>
                )}
              </button>

              {canManage ? (
                <Link
                  href={`/schedule/create?from=${encodeURIComponent(schedule.id)}`}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-brand-border-muted bg-white text-sm font-bold text-brand-purple hover:border-brand-purple hover:bg-brand-bg-muted/50 transition-all no-underline shadow-sm"
                >
                  <CopyPlus className="h-4 w-4" />
                  같은 설정으로 다음 모임 만들기
                </Link>
              ) : null}

              {calendarRegisterMessage ? (
                <div className="rounded-xl border border-brand-border-muted bg-white p-3 text-xs font-semibold text-brand-text-secondary">
                  <p>{calendarRegisterMessage}</p>
                  {googleEventLink ? (
                    <a
                      href={googleEventLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 font-bold text-brand-purple hover:underline"
                    >
                      등록된 일정 열기
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>
          </section>
        ) : (
          <section className="rounded-[2rem] border border-brand-border-muted bg-brand-bg-light p-6">
            <div className="mb-4 flex items-center gap-2 text-lg font-extrabold text-brand-text-primary">
              <CalendarClock className="h-5 w-5 text-brand-purple" />
              다음 단계
            </div>
            <p className="text-xs font-semibold leading-relaxed text-brand-text-muted">
              시간이 확정되면 참여자에게 공유할 일정 카드와 장소 안내 화면을
              이어서 확인할 수 있습니다.
            </p>
          </section>
        )}
      </aside>
    </div>
  );
}
