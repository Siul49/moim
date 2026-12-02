"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useGridDragSelection } from "@/hooks/useGridDragSelection";
import { createClient } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";
import { Loader2 } from "lucide-react";
import {
  EmptyAvatar,
  MoimShell,
  MoimTopBar,
  PurpleButton,
} from "@/components/moim/reference-ui";
import { cn } from "@/lib/utils";
import type { ScheduleDayKey, TimeSlot } from "@/types/schedule";
import { formatDayLabel, formatHour } from "@/lib/scheduling/format";
import { formatCandidateDaysSummary } from "@/lib/og/schedule-og";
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

function InviteMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-brand-bg-light p-4">
      <p className="text-xs font-bold text-brand-text-muted">{label}</p>
      <p className="mt-1 text-base font-extrabold text-brand-text-primary">
        {value}
      </p>
    </div>
  );
}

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
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [serverSaysHost, setServerSaysHost] = useState(false);
  const [hasSubmittedAvailability, setHasSubmittedAvailability] =
    useState(false);
  const [isEditingAvailability, setIsEditingAvailability] =
    useState(forceParticipant);
  const [forceResultView, setForceResultView] = useState(false);

  const candidateDays = useMemo(
    () => schedule?.candidateDays ?? [],
    [schedule],
  );
  const candidateHours = useMemo(() => {
    if (!schedule) return [];
    return Array.from(
      { length: schedule.candidateEndHour - schedule.candidateStartHour },
      (_, i) => schedule.candidateStartHour + i,
    );
  }, [schedule]);

  const gridDrag = useGridDragSelection({
    days: candidateDays,
    hours: candidateHours,
    selected,
    onChange: setSelected,
  });

  const handleSelectAllCandidateSlots = () => {
    const allKeys: string[] = [];
    for (const day of candidateDays) {
      for (const hour of candidateHours) {
        allKeys.push(`${day}-${hour}`);
      }
    }
    setSelected(allKeys);
  };

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setIsLoggedIn(true);
        setCurrentUser(user);
        supabase
          .from("profiles")
          .select("nickname")
          .eq("id", user.id)
          .maybeSingle()
          .then(({ data: profile }) => {
            const nickname =
              profile?.nickname ||
              user.user_metadata?.nickname ||
              user.email?.split("@")[0] ||
              "";
            if (nickname) setName((prev) => prev || nickname);
          });
      }
    });
  }, []);

  const fetchScheduleData = useCallback(
    async (options?: { syncInitialView?: boolean }) => {
      const syncInitialView = options?.syncInitialView ?? true;
      const query = hostToken
        ? `?hostToken=${encodeURIComponent(hostToken)}`
        : "";

      const response = await fetch(`/api/schedules/${scheduleId}${query}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error ?? "모임을 찾을 수 없습니다.");
      }

      setSchedule(result.schedule);
      setServerSaysHost(Boolean(result.isHost));

      if (syncInitialView) {
        const savedSubmittedName = readSubmittedName(scheduleId);
        const serverHasSubmitted = Boolean(result.hasSubmittedAvailability);
        if (result.isAuthenticated && !serverHasSubmitted) {
          forgetSubmittedName(scheduleId);
        }
        const shouldShowParticipantResult =
          !result.isHost &&
          (serverHasSubmitted ||
            (!result.isAuthenticated && Boolean(savedSubmittedName)));
        setHasSubmittedAvailability(shouldShowParticipantResult);
        if (shouldShowParticipantResult) {
          setSubmittedName(result.participantName ?? savedSubmittedName);
        }
      }

      return result;
    },
    [hostToken, scheduleId],
  );

  useEffect(() => {
    fetchScheduleData({ syncInitialView: true })
      .catch((caught) => {
        setError(
          caught instanceof Error ? caught.message : "요청에 실패했습니다.",
        );
      })
      .finally(() => setIsLoading(false));
  }, [fetchScheduleData]);

  const slotOptions = useMemo(() => {
    if (!schedule) return [];

    const slots: { key: string; slot: TimeSlot; label: string }[] = [];
    for (const day of schedule.candidateDays) {
      for (
        let hour = schedule.candidateStartHour;
        hour < schedule.candidateEndHour;
        hour += 1
      ) {
        slots.push({
          key: `${day}-${hour}`,
          slot: { day, startHour: hour, endHour: hour + 1 },
          label: `${formatDayWithDate(day)} ${formatHour(hour)}-${formatHour(hour + 1)}`,
        });
      }
    }
    return slots;
  }, [schedule]);

  const isHostView = useMemo(() => {
    if (serverSaysHost) return true;
    if (!schedule || !("participants" in schedule)) return false;
    if (hostToken) return true;
    if (currentUser && schedule.creatorId === currentUser.id) return true;
    return false;
  }, [schedule, hostToken, currentUser, serverSaysHost]);

  const shouldShowResultView = Boolean(
    schedule &&
      "participants" in schedule &&
      !isEditingAvailability &&
      !submitted &&
      (forceResultView ||
        (!forceParticipant && (isHostView || hasSubmittedAvailability))),
  );

  function handleStartEditAvailability() {
    const mine = findMyParticipant(schedule, {
      userId: currentUser?.id,
      submittedName,
    });
    if (mine) {
      setName(mine.name);
      setSelected(expandTimeSlotsToKeys(mine.available));
    } else if (submittedName) {
      setName(submittedName);
    }
    setError("");
    setSubmitted(false);
    setForceResultView(false);
    setIsEditingAvailability(true);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function handleReturnToResult() {
    setError("");
    setSubmitted(false);
    setIsEditingAvailability(false);
    setForceResultView(true);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  async function handleSubmit(event?: FormEvent<HTMLFormElement>) {
    if (event) event.preventDefault();
    if (!schedule || isSubmitting) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("이름을 입력해 주세요.");
      return;
    }
    if (selected.length === 0) {
      setError("가능한 시간을 최소 1개 이상 선택해 주세요.");
      return;
    }

    setError("");
    setIsSubmitting(true);

    try {
      const available = slotOptions
        .filter((option) => selected.includes(option.key))
        .map((option) => option.slot);

      const response = await fetch(
        `/api/schedules/${schedule.id}/availability`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: trimmedName, available }),
        },
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error ?? result.message ?? "가능 시간을 제출할 수 없습니다.",
        );
      }

      try {
        await fetchScheduleData({ syncInitialView: false });
      } catch {
        if (result.schedule) {
          setSchedule(result.schedule);
        }
      }

      rememberSubmittedName(schedule.id, trimmedName);
      setSubmittedName(trimmedName);
      setSubmitted(true);
      setHasSubmittedAvailability(true);
      setIsEditingAvailability(false);
      setForceResultView(false);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "요청에 실패했습니다.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const canReturnToResult = Boolean(
    schedule &&
      "participants" in schedule &&
      (isHostView || hasSubmittedAvailability),
  );

  return (
    <MoimShell className="bg-white">
      <MoimTopBar />

      {isLoading ? (
        <section className="flex h-[50vh] flex-col items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-brand-purple" />
          <p className="mt-4 text-lg font-bold text-brand-text-muted">
            불러오는 중...
          </p>
        </section>
      ) : null}

      {!isLoading && !schedule ? (
        <section className="mx-auto max-w-6xl px-6 py-20">
          <h1 className="text-3xl font-extrabold">모임을 열 수 없습니다</h1>
          {error ? (
            <p role="alert" className="mt-4 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </section>
      ) : null}

      {shouldShowResultView ? (
        <HostView
          schedule={schedule as HostSchedule}
          hostToken={hostToken}
          onScheduleUpdate={setSchedule}
          canManage={isHostView}
          hasSubmittedAvailability={hasSubmittedAvailability}
          onEditMyAvailability={handleStartEditAvailability}
        />
      ) : null}

      {schedule && !shouldShowResultView ? (
        <section className="mx-auto grid max-w-6xl gap-8 px-6 py-12 lg:grid-cols-[0.9fr_1.1fr]">
          <aside className="h-fit rounded-[2.5rem] border border-brand-border-muted bg-gradient-to-br from-brand-bg-light via-brand-bg-muted to-white p-8 shadow-premium">
            <p className="text-xs font-extrabold text-brand-purple-light">
              모임 일정 초대
            </p>
            <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-normal text-brand-text-primary sm:text-4xl">
              가능한 시간을 선택해 주세요
            </h1>

            <div className="mt-8 rounded-[2rem] border border-brand-border-muted bg-white p-6 shadow-premium">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold text-brand-purple-light">
                    초대받은 모임
                  </p>
                  <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-brand-text-primary sm:text-3xl">
                    {schedule.title}
                  </h2>
                </div>
                <EmptyAvatar>{schedule.participantCount}</EmptyAvatar>
              </div>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <InviteMetric
                  label="후보 날짜"
                  value={formatCandidateDaysSummary(schedule.candidateDays)}
                />
                <InviteMetric
                  label="소요 시간"
                  value={`${schedule.durationMinutes}분`}
                />
                <div className="sm:col-span-2">
                  <InviteMetric
                    label="후보 시간"
                    value={`${formatHour(schedule.candidateStartHour)}-${formatHour(
                      schedule.candidateEndHour,
                    )}`}
                  />
                </div>
              </div>
              <div className="mt-6 rounded-2xl border border-brand-border-muted bg-brand-bg-light p-4 text-xs font-semibold leading-relaxed text-brand-text-muted">
                로그인 없이 이름과 가능한 시간만 터치나 마우스로 드래그해
                제출하면 됩니다.
              </div>
            </div>
          </aside>

          {schedule.status === "confirmed" && schedule.confirmedSlot ? (
            <ConfirmedGuestPanel
              scheduleId={schedule.id}
              title={schedule.title}
              slot={schedule.confirmedSlot}
              onOpenResult={handleReturnToResult}
            />
          ) : submitted ? (
            <SubmissionDonePanel
              name={submittedName}
              isLoggedIn={isLoggedIn}
              onOpenResult={handleReturnToResult}
              onEditAvailability={handleStartEditAvailability}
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
                    {hasSubmittedAvailability ? "응답 수정" : "가능 시간 입력"}
                  </p>
                  <h2 className="mt-1 text-3xl font-extrabold tracking-normal text-brand-text-primary">
                    가능한 시간을 알려주세요
                  </h2>
                </div>
                {canReturnToResult ? (
                  <button
                    type="button"
                    onClick={handleReturnToResult}
                    className="rounded-xl border border-brand-border-gray bg-white px-3.5 py-2 text-xs font-bold text-brand-text-secondary hover:border-brand-purple hover:text-brand-purple transition-colors"
                  >
                    결과 화면으로 돌아가기
                  </button>
                ) : null}
              </div>

              {error ? (
                <p
                  role="alert"
                  className="text-sm font-semibold text-destructive"
                >
                  {error}
                </p>
              ) : null}

              <label className="grid gap-3 text-lg font-extrabold text-brand-text-primary">
                이름
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="h-12 rounded-xl border border-brand-border-gray px-4 text-base font-normal outline-none focus:border-brand-purple-light focus:ring-2 focus:ring-brand-purple-ring transition-all"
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
                        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold transition-colors",
                        gridDrag.dragSummary
                          ? gridDrag.dragMode === "deselect"
                            ? "border border-rose-200 bg-rose-50 text-rose-700"
                            : "bg-brand-purple text-white shadow-sm"
                          : "border border-brand-border-muted bg-brand-bg-muted text-brand-purple",
                      )}
                    >
                      {gridDrag.dragSummary ?? `${selected.length}시간 선택됨`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleSelectAllCandidateSlots}
                      className="rounded-lg border border-brand-border-muted bg-white px-2.5 py-1 text-xs font-bold text-brand-text-secondary hover:bg-brand-bg-light transition-colors active:scale-95"
                    >
                      전체 선택
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelected([])}
                      disabled={selected.length === 0}
                      className="rounded-lg border border-brand-border-muted bg-white px-2.5 py-1 text-xs font-bold text-brand-purple hover:bg-brand-bg-light disabled:opacity-40 transition-colors active:scale-95"
                    >
                      초기화
                    </button>
                  </div>
                </div>
                <p className="text-xs font-medium text-brand-text-muted">
                  칸을 누른 채 위아래·대각선으로 드래그해 한 번에 선택하거나
                  해제할 수 있습니다. 화면 이동은 왼쪽 시간 열이나 날짜 헤더를
                  잡고 스크롤하세요.
                </p>
                <div className="overflow-x-auto scroller-style rounded-2xl border border-brand-border-muted bg-brand-bg-light p-3 sm:p-4 shadow-inner">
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
                          const isInDragRange =
                            gridDrag.activeRangeKeys.has(key);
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
                                "h-11 cursor-pointer select-none rounded-md border transition-colors touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple sm:h-10",
                                isSelected
                                  ? "border-brand-purple bg-gradient-to-r from-brand-purple-light to-brand-purple shadow-[inset_0_1px_3px_rgba(0,0,0,0.15)]"
                                  : "border-brand-border-gray bg-white hover:bg-brand-bg-light",
                                isInDragRange &&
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

              <PurpleButton
                type="submit"
                disabled={isSubmitting || selected.length === 0}
                className={cn(
                  "w-full text-base font-bold tracking-wide transition-all active:scale-[0.98]",
                  (isSubmitting || selected.length === 0) &&
                    "cursor-not-allowed opacity-50",
                )}
              >
                {isSubmitting
                  ? "저장 중..."
                  : hasSubmittedAvailability
                    ? "가능 시간 수정 저장"
                    : "가능 시간 제출"}
              </PurpleButton>
            </form>
          )}
        </section>
      ) : null}
    </MoimShell>
  );
}
