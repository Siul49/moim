"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { Loader2 } from "lucide-react";
import { MoimTopBar } from "@/components/moim/MoimTopBar";
import { useGridDragSelection } from "@/hooks/useGridDragSelection";
import { formatCandidateDaysSummary } from "@/lib/og/schedule-og";
import { formatDayLabel, formatHour } from "@/lib/scheduling/format";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { ScheduleDayKey, TimeSlot } from "@/types/schedule";
import {
  ConfirmedGuestPanel,
  SubmissionDonePanel,
} from "./_components/GuestStatusPanels";
import { HostView } from "./_components/HostResultPanel";
import {
  expandTimeSlotsToKeys,
  findMyParticipant,
  forgetSubmittedName,
  formatDayWithDate,
  readSubmittedName,
  rememberSubmittedName,
  type HostSchedule,
  type PublicSchedule,
} from "./_components/types";

export function ScheduleRoomClient({
  scheduleId,
  hostToken,
  forceParticipant = false,
}: {
  scheduleId: string;
  hostToken: string;
  forceParticipant?: boolean;
}) {
  const [schedule, setSchedule] = useState<
    PublicSchedule | HostSchedule | null
  >(null);
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submittedName, setSubmittedName] = useState("");
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [serverSaysHost, setServerSaysHost] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isEditing, setIsEditing] = useState(forceParticipant);
  const [forceResult, setForceResult] = useState(false);

  const candidateDays = useMemo(
    () => schedule?.candidateDays ?? [],
    [schedule],
  );
  const candidateHours = useMemo(
    () =>
      schedule
        ? Array.from(
            { length: schedule.candidateEndHour - schedule.candidateStartHour },
            (_, i) => schedule.candidateStartHour + i,
          )
        : [],
    [schedule],
  );
  const gridDrag = useGridDragSelection({
    days: candidateDays,
    hours: candidateHours,
    selected,
    onChange: setSelected,
  });

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      setCurrentUser(user);
      supabase
        .from("profiles")
        .select("nickname")
        .eq("id", user.id)
        .maybeSingle()
        .then(({ data: profile }) => {
          const nick =
            profile?.nickname ||
            user.user_metadata?.nickname ||
            user.email?.split("@")[0] ||
            "";
          if (nick) setName((prev) => prev || nick);
        });
    });
  }, []);

  const fetchSchedule = useCallback(
    async (syncInitial: boolean) => {
      const query = hostToken
        ? `?hostToken=${encodeURIComponent(hostToken)}`
        : "";
      const res = await fetch(`/api/schedules/${scheduleId}${query}`, {
        cache: "no-store",
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error ?? "모임을 찾을 수 없습니다.");
      setSchedule(result.schedule);
      setServerSaysHost(Boolean(result.isHost));
      if (syncInitial) {
        const saved = readSubmittedName(scheduleId);
        const serverDone = Boolean(result.hasSubmittedAvailability);
        if (result.isAuthenticated && !serverDone)
          forgetSubmittedName(scheduleId);
        const showRes =
          !result.isHost &&
          (serverDone || (!result.isAuthenticated && Boolean(saved)));
        setHasSubmitted(showRes);
        if (showRes) setSubmittedName(result.participantName ?? saved);
      }
      return result;
    },
    [hostToken, scheduleId],
  );

  useEffect(() => {
    fetchSchedule(true)
      .catch((e) =>
        setError(e instanceof Error ? e.message : "요청에 실패했습니다."),
      )
      .finally(() => setIsLoading(false));
  }, [fetchSchedule]);

  const slotMap = useMemo(() => {
    const map = new Map<string, TimeSlot>();
    for (const day of candidateDays)
      for (const hour of candidateHours)
        map.set(`${day}-${hour}`, { day, startHour: hour, endHour: hour + 1 });
    return map;
  }, [candidateDays, candidateHours]);

  const isHostView = Boolean(
    serverSaysHost ||
    (schedule &&
      "participants" in schedule &&
      (hostToken || (currentUser && schedule.creatorId === currentUser.id))),
  );
  const shouldShowResult = Boolean(
    schedule &&
    "participants" in schedule &&
    !isEditing &&
    !submitted &&
    (forceResult || (!forceParticipant && (isHostView || hasSubmitted))),
  );
  const canReturnToResult = Boolean(
    schedule && "participants" in schedule && (isHostView || hasSubmitted),
  );

  function startEdit() {
    const mine = findMyParticipant(schedule, {
      userId: currentUser?.id,
      submittedName,
    });
    if (mine) {
      setName(mine.name);
      setSelected(expandTimeSlotsToKeys(mine.available));
    } else if (submittedName) setName(submittedName);
    setError("");
    setSubmitted(false);
    setForceResult(false);
    setIsEditing(true);
    if (typeof window !== "undefined")
      window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function returnToResult() {
    setError("");
    setSubmitted(false);
    setIsEditing(false);
    setForceResult(true);
    if (typeof window !== "undefined")
      window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!schedule || isSubmitting) return;
    const trimmed = name.trim();
    if (!trimmed) return setError("이름을 입력해 주세요.");
    if (selected.length === 0)
      return setError("가능한 시간을 최소 1개 이상 선택해 주세요.");
    setError("");
    setIsSubmitting(true);
    try {
      const available = selected
        .map((k) => slotMap.get(k))
        .filter((s): s is TimeSlot => Boolean(s));
      const res = await fetch(`/api/schedules/${schedule.id}/availability`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed, available }),
      });
      const result = await res.json();
      if (!res.ok)
        throw new Error(
          result.error ?? result.message ?? "가능 시간을 제출할 수 없습니다.",
        );
      try {
        await fetchSchedule(false);
      } catch {
        if (result.schedule) setSchedule(result.schedule);
      }
      rememberSubmittedName(schedule.id, trimmed);
      setSubmittedName(trimmed);
      setSubmitted(true);
      setHasSubmitted(true);
      setIsEditing(false);
      setForceResult(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "요청에 실패했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-white text-brand-text-primary">
      <MoimTopBar />
      {isLoading && (
        <section className="flex h-[50vh] flex-col items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-brand-purple" />
          <p className="mt-4 text-lg font-bold text-brand-text-muted">
            불러오는 중...
          </p>
        </section>
      )}
      {!isLoading && !schedule && (
        <section className="mx-auto max-w-6xl px-6 py-20">
          <h1 className="text-3xl font-extrabold">모임을 열 수 없습니다</h1>
          {error && (
            <p role="alert" className="mt-4 text-sm text-destructive">
              {error}
            </p>
          )}
        </section>
      )}
      {shouldShowResult && (
        <HostView
          schedule={schedule as HostSchedule}
          hostToken={hostToken}
          onScheduleUpdate={setSchedule}
          canManage={isHostView}
          hasSubmittedAvailability={hasSubmitted}
          onEditMyAvailability={startEdit}
        />
      )}
      {schedule && !shouldShowResult && (
        <section className="mx-auto grid max-w-6xl gap-8 px-6 py-12 lg:grid-cols-[0.9fr_1.1fr]">
          <aside className="h-fit rounded-[2.5rem] border border-brand-border-muted bg-gradient-to-br from-brand-bg-light via-brand-bg-muted to-white p-8 shadow-premium">
            <p className="text-xs font-extrabold text-brand-purple-light">
              모임 일정 초대
            </p>
            <h1 className="mt-4 text-3xl font-extrabold leading-tight text-brand-text-primary sm:text-4xl">
              가능한 시간을 선택해 주세요
            </h1>
            <div className="mt-8 rounded-[2rem] border border-brand-border-muted bg-white p-6 shadow-premium">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold text-brand-purple-light">
                    초대받은 모임
                  </p>
                  <h2 className="mt-2 text-2xl font-extrabold text-brand-text-primary sm:text-3xl">
                    {schedule.title}
                  </h2>
                </div>
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-brand-bg-muted text-sm font-bold text-brand-purple">
                  {schedule.participantCount}
                </span>
              </div>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-brand-bg-light p-4">
                  <p className="text-xs font-bold text-brand-text-muted">
                    후보 날짜
                  </p>
                  <p className="mt-1 text-base font-extrabold">
                    {formatCandidateDaysSummary(schedule.candidateDays)}
                  </p>
                </div>
                <div className="rounded-2xl bg-brand-bg-light p-4">
                  <p className="text-xs font-bold text-brand-text-muted">
                    소요 시간
                  </p>
                  <p className="mt-1 text-base font-extrabold">
                    {schedule.durationMinutes}분
                  </p>
                </div>
                <div className="rounded-2xl bg-brand-bg-light p-4 sm:col-span-2">
                  <p className="text-xs font-bold text-brand-text-muted">
                    후보 시간
                  </p>
                  <p className="mt-1 text-base font-extrabold">
                    {formatHour(schedule.candidateStartHour)}-
                    {formatHour(schedule.candidateEndHour)}
                  </p>
                </div>
              </div>
            </div>
          </aside>

          {schedule.status === "confirmed" && schedule.confirmedSlot ? (
            <ConfirmedGuestPanel
              scheduleId={schedule.id}
              title={schedule.title}
              slot={schedule.confirmedSlot}
              onOpenResult={returnToResult}
            />
          ) : submitted ? (
            <SubmissionDonePanel
              name={submittedName}
              isLoggedIn={Boolean(currentUser)}
              onOpenResult={returnToResult}
              onEditAvailability={startEdit}
            />
          ) : (
            <form
              noValidate
              onSubmit={handleSubmit}
              className="grid h-fit gap-6 rounded-[2rem] border border-brand-border-muted bg-white p-6 shadow-premium-lg sm:p-8"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold text-brand-purple-light">
                    {hasSubmitted ? "응답 수정" : "가능 시간 입력"}
                  </p>
                  <h2 className="mt-1 text-3xl font-extrabold text-brand-text-primary">
                    가능한 시간을 알려주세요
                  </h2>
                </div>
                {canReturnToResult && (
                  <button
                    type="button"
                    onClick={returnToResult}
                    className="rounded-xl border border-brand-border-gray bg-white px-3.5 py-2 text-xs font-bold text-brand-text-secondary hover:border-brand-purple"
                  >
                    결과 화면으로 돌아가기
                  </button>
                )}
              </div>
              {error && (
                <p
                  role="alert"
                  className="text-sm font-semibold text-destructive"
                >
                  {error}
                </p>
              )}
              <label className="grid gap-3 text-lg font-extrabold text-brand-text-primary">
                이름
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="moim-input"
                  maxLength={40}
                  placeholder="이름을 입력하세요"
                  required
                />
              </label>

              <fieldset className="grid gap-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <legend className="text-lg font-extrabold text-brand-text-primary">
                      가능 시간 선택
                    </legend>
                    <span
                      aria-live="polite"
                      className={cn(
                        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold",
                        gridDrag.dragSummary
                          ? gridDrag.dragMode === "deselect"
                            ? "border border-rose-200 bg-rose-50 text-rose-700"
                            : "bg-brand-purple text-white"
                          : "border border-brand-border-muted bg-brand-bg-muted text-brand-purple",
                      )}
                    >
                      {gridDrag.dragSummary ?? `${selected.length}시간 선택됨`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelected(Array.from(slotMap.keys()))}
                      className="rounded-lg border border-brand-border-muted bg-white px-2.5 py-1 text-xs font-bold text-brand-text-secondary"
                    >
                      전체 선택
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelected([])}
                      disabled={selected.length === 0}
                      className="rounded-lg border border-brand-border-muted bg-white px-2.5 py-1 text-xs font-bold text-brand-purple disabled:opacity-40"
                    >
                      초기화
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto scroller-style rounded-2xl border border-brand-border-muted bg-brand-bg-light p-3 shadow-inner sm:p-4">
                  <div
                    role="grid"
                    aria-label="가능 시간 선택 그리드"
                    className="grid select-none gap-1"
                    style={{
                      gridTemplateColumns: `56px repeat(${candidateDays.length}, minmax(0, 1fr))`,
                      minWidth: `${Math.max(360, 56 + candidateDays.length * 76)}px`,
                    }}
                  >
                    <div className="sticky left-0 z-20 bg-brand-bg-light touch-pan-x touch-pan-y" />
                    {candidateDays.map((day) => (
                      <div
                        key={day}
                        className="flex h-8 items-center justify-center pb-1 text-center text-xs font-bold text-brand-purple sm:text-sm touch-pan-x touch-pan-y"
                      >
                        {formatDayWithDate(day)}
                      </div>
                    ))}
                    {candidateHours.map((hour) => (
                      <div key={hour} className="contents">
                        <div className="sticky left-0 z-10 flex h-11 items-center justify-end bg-brand-bg-light pr-2 text-[11px] font-semibold text-brand-text-light sm:h-10 sm:text-xs touch-pan-x touch-pan-y">
                          {formatHour(hour)}
                        </div>
                        {candidateDays.map((day) => {
                          const key = `${day}-${hour}`;
                          const isSelected = selected.includes(key);
                          const inRange = gridDrag.activeRangeKeys.has(key);
                          return (
                            <div
                              key={key}
                              data-slot-key={key}
                              role="gridcell"
                              tabIndex={0}
                              aria-selected={isSelected}
                              aria-label={`${formatDayLabel(day as ScheduleDayKey)} ${formatHour(hour)} ${isSelected ? "선택됨" : "선택 안 됨"}`}
                              onPointerDown={(e) =>
                                gridDrag.handleCellPointerDown(e, key)
                              }
                              onPointerMove={(e) =>
                                gridDrag.handleCellPointerMove(e, key)
                              }
                              onPointerUp={gridDrag.handleCellPointerUp}
                              onPointerCancel={gridDrag.handleCellPointerCancel}
                              onKeyDown={(e) =>
                                gridDrag.handleCellKeyDown(e, key)
                              }
                              className={cn(
                                "h-11 cursor-pointer select-none rounded-md border transition-colors touch-none sm:h-10",
                                isSelected
                                  ? "border-brand-purple bg-gradient-to-r from-brand-purple-light to-brand-purple"
                                  : "border-brand-border-gray bg-white hover:bg-brand-bg-light",
                                inRange &&
                                  (gridDrag.dragMode === "deselect"
                                    ? "ring-2 ring-inset ring-rose-400/70"
                                    : "ring-2 ring-inset ring-brand-purple-dark/60"),
                              )}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </fieldset>
              <button
                type="submit"
                disabled={isSubmitting || selected.length === 0}
                className="moim-btn-primary w-full font-bold tracking-wide"
              >
                {isSubmitting
                  ? "저장 중..."
                  : hasSubmitted
                    ? "가능 시간 수정 저장"
                    : "가능 시간 제출"}
              </button>
            </form>
          )}
        </section>
      )}
    </main>
  );
}
