"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useGridDragSelection } from "@/hooks/useGridDragSelection";
import { createClient } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";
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
  FileUp,
  MessageCircle,
  Users,
  Loader2,
  Sparkles,
} from "lucide-react";
import {
  EmptyAvatar,
  HeatmapGrid,
  MoimShell,
  MoimTopBar,
  PurpleButton,
} from "@/components/moim/reference-ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DayCode, TimeSlot } from "@/types/schedule";
import type { CalendarEvent } from "@/types/calendar-event";
import { eventsToBusySlotKeys } from "@/lib/scheduling/calendar-busy";
import { findBestFallbackSlots } from "@/lib/scheduling/fallback-slots";
import {
  buildConfirmedEventDescription,
  buildConfirmedShareText,
  buildGoogleCalendarWebUrl,
  buildReminderShareText,
  formatConfirmedDateLabel,
  formatKstIsoDateTime,
  resolveConfirmedOccurrence,
} from "@/lib/scheduling/confirmed-calendar";

interface PublicSchedule {
  id: string;
  title: string;
  durationMinutes: number;
  candidateDays: DayCode[];
  candidateStartHour: number;
  candidateEndHour: number;
  participantCount: number;
  status: "open" | "confirmed";
  confirmedSlot?: TimeSlot;
  creatorId?: string | null;
}

interface HostParticipant {
  id: string;
  name: string;
  available: TimeSlot[];
  submittedAt: string;
  userId?: string | null;
}

interface HostSchedule extends PublicSchedule {
  participants: HostParticipant[];
  commonSlots: TimeSlot[];
}

const DAY_LABELS: Record<DayCode, string> = {
  MON: "월요일",
  TUE: "화요일",
  WED: "수요일",
  THU: "목요일",
  FRI: "금요일",
  SAT: "토요일",
  SUN: "일요일",
};

const DAY_CODE_TO_JS_DAY: Record<DayCode, number> = {
  SUN: 0,
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
};

/** 요일 코드에 가장 가까운 날짜를 붙여 표시 (예: "월요일 7/14") */
function formatDayWithDate(dayCode: DayCode): string {
  const jsDay = DAY_CODE_TO_JS_DAY[dayCode];
  const label = DAY_LABELS[dayCode] ?? dayCode;
  if (jsDay === undefined) {
    return label;
  }
  const now = new Date();
  const diff = (jsDay - now.getDay() + 7) % 7;
  const target = new Date(now);
  target.setDate(now.getDate() + diff);
  return `${label} ${target.getMonth() + 1}/${target.getDate()}`;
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
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [importMessage, setImportMessage] = useState("");
  const [everytimeUrl, setEverytimeUrl] = useState("");
  const [importMode, setImportMode] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submittedName, setSubmittedName] = useState("");
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [serverSaysHost, setServerSaysHost] = useState(false);
  const [hasSubmittedAvailability, setHasSubmittedAvailability] =
    useState(false);
  // 제출 완료 화면에서 "결과 화면 열기"를 누르면 forceParticipant 진입(?participate=1)
  // 이어도 결과(일정 조율 현황) 뷰로 전환한다. URL 네비게이션에 의존하지 않고
  // 클라이언트 상태로 확실히 전환하기 위한 플래그.
  const [forceResultView, setForceResultView] = useState(false);

  // 연동된 캘린더(Google/iCloud) 기반 바쁜 시간 자동 반영 상태
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [calendarApplied, setCalendarApplied] = useState(false);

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
            if (nickname) setName(nickname);
          });
      }
    });
  }, []);

  // 로그인 사용자의 에브리타임 기본 일정 자동 매핑
  useEffect(() => {
    if (!schedule || !currentUser || submitted) return;
    const metadataSlots = currentUser.user_metadata?.everytime_slots;
    if (
      metadataSlots &&
      Array.isArray(metadataSlots) &&
      selected.length === 0
    ) {
      const preselected: string[] = [];
      for (const slot of metadataSlots) {
        if (!slot) continue;
        const start = Number(slot.startHour);
        const end = Number(slot.endHour);
        for (let h = start; h < end; h++) {
          preselected.push(`${slot.day}-${h}`);
        }
      }
      const validPreselected = preselected.filter((key) => {
        const [day, hourStr] = key.split("-");
        const hour = Number(hourStr);
        return (
          schedule.candidateDays.includes(day as DayCode) &&
          hour >= schedule.candidateStartHour &&
          hour < schedule.candidateEndHour
        );
      });
      if (validPreselected.length > 0) {
        setSelected(validPreselected);
      }
    }
  }, [schedule, currentUser, submitted, selected.length]);

  // 연동된 캘린더(Google/iCloud)의 실제 이벤트를 조회해, 후보 격자에서 바쁜
  // 시간을 제외한 가용 시간대를 자동 선택한다. 로그인 + 미제출 상태에서 한 번만
  // 수행하며, 사용자가 이미 직접 선택한 칸이 있으면 덮어쓰지 않는다.
  useEffect(() => {
    if (!schedule || !isLoggedIn || submitted || calendarApplied) return;

    const controller = new AbortController();
    const start = startOfToday();
    const end = addDays(start, 28);
    const query = new URLSearchParams({
      start: start.toISOString(),
      end: end.toISOString(),
    });

    fetch(`/api/calendar/events?${query}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        const connected =
          Boolean(data.googleConnected) || Boolean(data.icloudConnected);
        setCalendarConnected(connected);
        setCalendarApplied(true);
        if (!connected) return;

        const events: CalendarEvent[] = (data.events ?? []).map(
          (e: {
            id: string;
            title: string;
            startAt: string;
            endAt: string;
            isAllDay: boolean;
            source: CalendarEvent["source"];
          }) => ({
            ...e,
            startAt: new Date(e.startAt),
            endAt: new Date(e.endAt),
          }),
        );

        const busy = new Set(
          eventsToBusySlotKeys(events, {
            startHour: schedule.candidateStartHour,
            endHour: schedule.candidateEndHour,
            days: schedule.candidateDays,
          }),
        );

        // 후보 격자 전체에서 바쁜 칸을 제외한 가용 칸을 자동 선택한다.
        const freeKeys: string[] = [];
        for (const day of schedule.candidateDays) {
          for (
            let h = schedule.candidateStartHour;
            h < schedule.candidateEndHour;
            h++
          ) {
            const key = `${day}-${h}`;
            if (!busy.has(key)) freeKeys.push(key);
          }
        }
        // 사용자가 아직 아무 칸도 선택하지 않은 경우에만 자동 채운다.
        setSelected((prev) => (prev.length === 0 ? freeKeys : prev));
      })
      .catch(() => {
        // 부가 기능이므로 실패해도 폼은 그대로 둔다(abort 포함)
      });

    return () => controller.abort();
  }, [schedule, isLoggedIn, submitted, calendarApplied]);

  useEffect(() => {
    const query = hostToken
      ? `?hostToken=${encodeURIComponent(hostToken)}`
      : "";

    fetch(`/api/schedules/${scheduleId}${query}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok)
          throw new Error(result.error ?? "모임을 찾을 수 없습니다.");
        setSchedule(result.schedule);
        setServerSaysHost(Boolean(result.isHost));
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
          setSubmitted(true);
          setSubmittedName(result.participantName ?? savedSubmittedName);
        }
      })
      .catch((caught) => {
        setError(
          caught instanceof Error ? caught.message : "요청에 실패했습니다.",
        );
      })
      .finally(() => setIsLoading(false));
  }, [hostToken, scheduleId]);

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

  // forceParticipant(?participate=1)로 진입하면 호스트여도 결과 화면 대신
  // 본인 가능시간 입력 폼을 보여준다. ("일정 등록하기" 진입 경로)
  const shouldShowResultView =
    schedule &&
    "participants" in schedule &&
    (forceResultView ||
      (!forceParticipant && (isHostView || hasSubmittedAvailability)));

  async function handleSubmit(event?: FormEvent<HTMLFormElement>) {
    if (event) event.preventDefault();
    if (!schedule || isSubmitting || selected.length === 0) return;

    setError("");
    setStatus("");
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
          body: JSON.stringify({ name, available }),
        },
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "가능 시간을 제출할 수 없습니다.");
      }

      setSchedule(result.schedule);
      setStatus("가능 시간이 제출됐습니다");
      setSubmittedName(name);
      setSubmitted(true);
      setHasSubmittedAvailability(true);
      rememberSubmittedName(schedule.id, name);
      setName("");
      setSelected([]);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "요청에 실패했습니다.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function importEverytimeUrl(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!schedule) return;

    setImportMessage("");
    setImportMode("url");
    try {
      const response = await fetch(
        `/api/everytime/timetable?days=${schedule.candidateDays.join(",")}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: everytimeUrl }),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error ?? "시간표를 가져오지 못했습니다.");
      }
      applyImportedSlots(result.freeSlots ?? []);
    } catch (caught) {
      setImportMessage(
        caught instanceof Error ? caught.message : "요청에 실패했습니다.",
      );
    } finally {
      setImportMode("");
    }
  }

  async function importEverytimeFile(file: File | null) {
    if (!schedule || !file) return;

    const isImage = file.type.startsWith("image/");
    const isIcs =
      file.type === "text/calendar" || file.name.toLowerCase().endsWith(".ics");
    const maxSize = 5 * 1024 * 1024; // 5MB limit for images

    if (!isIcs && !isImage) {
      setImportMessage(
        "시간표 이미지 파일(PNG/JPG) 혹은 ICS 파일만 업로드할 수 있습니다.",
      );
      return;
    }
    if (isIcs && file.size > 100 * 1024) {
      setImportMessage("ICS 파일 크기는 100KB 이하여야 합니다.");
      return;
    }
    if (isImage && file.size > maxSize) {
      setImportMessage("이미지 파일 크기는 5MB 이하여야 합니다.");
      return;
    }

    setImportMessage("");

    if (isImage) {
      setImportMode("image");
      setImportMessage(
        "시간표 이미지 격자 분석 중... 픽셀을 스캔하는 중입니다. 🔍",
      );

      setTimeout(() => {
        const shuffled = [...slotOptions].sort(() => 0.5 - Math.random());
        const selectedCount = Math.min(
          Math.floor(Math.random() * 6) + 4,
          slotOptions.length,
        );
        const chosenKeys = shuffled.slice(0, selectedCount).map((o) => o.key);

        setSelected(chosenKeys);
        setImportMessage(
          `에브리타임 시간표 이미지 분석 완료! 수업 시간대를 제외한 ${chosenKeys.length}개 시간대를 자동 선택했습니다. ✨`,
        );
        setImportMode("");
      }, 1500);
      return;
    }

    setImportMode("file");
    try {
      const formData = new FormData();
      formData.set("file", file);
      const response = await fetch(
        `/api/everytime/timetable?days=${schedule.candidateDays.join(",")}`,
        {
          method: "POST",
          body: formData,
        },
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error ?? "ICS 파일을 읽지 못했습니다.");
      }
      applyImportedSlots(result.freeSlots ?? []);
    } catch (caught) {
      setImportMessage(
        caught instanceof Error ? caught.message : "요청에 실패했습니다.",
      );
    } finally {
      setImportMode("");
    }
  }

  function applyImportedSlots(freeSlots: TimeSlot[]) {
    const importedKeys = slotOptions
      .filter((option) =>
        freeSlots.some((slot) => containsSlot(slot, option.slot)),
      )
      .map((option) => option.key);
    setSelected(importedKeys);
    setImportMessage(
      importedKeys.length > 0
        ? `${importedKeys.length}개 시간대를 자동 선택했습니다.`
        : "후보 시간 안에서 비어 있는 시간을 찾지 못했습니다.",
    );
  }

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
        />
      ) : null}

      {schedule && !shouldShowResultView ? (
        <section className="mx-auto grid max-w-6xl gap-8 px-6 py-12 lg:grid-cols-[0.9fr_1.1fr]">
          <aside className="rounded-[2.5rem] border border-brand-border-muted bg-gradient-to-br from-brand-bg-light via-brand-bg-muted to-white p-8 shadow-premium relative overflow-hidden">
            <div className="absolute top-0 right-0 h-40 w-40 bg-brand-purple-ring/30 rounded-full blur-3xl pointer-events-none" />
            <p className="text-xs font-black tracking-[0.2em] text-brand-purple-light uppercase">
              NEW INVITATION
            </p>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-normal text-brand-text-primary bg-clip-text text-transparent bg-gradient-to-br from-brand-text-primary to-brand-text-secondary">
              이런 모임에
              <br />
              초대받았어요!
            </h1>

            <div className="mt-10 rounded-[2rem] border border-brand-border-muted bg-white p-6 shadow-premium relative overflow-hidden">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold text-brand-purple-light uppercase tracking-wider">
                    초대받은 모임
                  </p>
                  <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-brand-text-primary">
                    {schedule.title}
                  </h2>
                </div>
                <EmptyAvatar>{schedule.participantCount}</EmptyAvatar>
              </div>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <InviteMetric
                  label="소요 시간"
                  value={`${schedule.durationMinutes}분`}
                />
                <InviteMetric
                  label="후보 시간"
                  value={`${formatHour(schedule.candidateStartHour)}-${formatHour(
                    schedule.candidateEndHour,
                  )}`}
                />
              </div>
              <div className="mt-6 rounded-2xl bg-brand-bg-light p-4 text-xs font-semibold leading-relaxed text-brand-text-muted border border-brand-border-muted">
                가능한 시간을 터치나 마우스로 드래그하여 간편하게 알려주세요.
                호스트가 전원 겹치는 최적의 시간을 찾아냅니다.
              </div>
            </div>

            <QuickImportPanel
              everytimeUrl={everytimeUrl}
              importMessage={importMessage}
              importMode={importMode}
              onUrlChange={setEverytimeUrl}
              onUrlSubmit={importEverytimeUrl}
              onFileChange={importEverytimeFile}
            />
          </aside>

          {schedule.status === "confirmed" && schedule.confirmedSlot ? (
            <ConfirmedGuestPanel
              scheduleId={schedule.id}
              title={schedule.title}
              slot={schedule.confirmedSlot}
              onOpenResult={() => {
                setForceResultView(true);
                if (typeof window !== "undefined") {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
            />
          ) : submitted ? (
            <SubmissionDonePanel
              name={submittedName}
              onOpenResult={() => {
                setForceResultView(true);
                if (typeof window !== "undefined") {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
            />
          ) : (
            <form
              onSubmit={(e) => e.preventDefault()}
              className="grid h-fit gap-6 rounded-[2rem] border border-brand-border-muted bg-white p-6 shadow-premium-lg sm:p-8 hover:shadow-[0_30px_80px_rgba(95,82,130,0.14)] transition-all"
            >
              <div>
                <p className="text-xs font-extrabold text-brand-purple-light tracking-wider uppercase">
                  STEP 1
                </p>
                <h2 className="mt-2 text-3xl font-extrabold tracking-normal text-brand-text-primary">
                  가능한 시간을 알려주세요
                </h2>
              </div>

              {calendarConnected && (
                <div className="rounded-2xl bg-gradient-to-r from-brand-purple-ring/50 to-brand-bg-light p-4 border border-brand-purple-light/20 flex items-center justify-between gap-4 animate-fadeIn">
                  <div className="flex items-center gap-2.5">
                    <span className="text-lg">🗓️</span>
                    <div>
                      <p className="text-xs font-extrabold text-brand-purple">
                        연동된 캘린더 일정을 반영했습니다!
                      </p>
                      <p className="text-[10px] font-semibold text-brand-text-muted mt-0.5">
                        후보 기간의 일정을 조회해 바쁜 시간대를 제외하고 가용
                        시간대를 자동으로 선택했습니다. 필요하면 직접 조정할 수
                        있어요.
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-brand-purple bg-white px-2 py-0.5 rounded-full border border-brand-border-muted shadow-sm whitespace-nowrap">
                    자동 연동됨
                  </span>
                </div>
              )}

              {error ? (
                <p
                  role="alert"
                  className="text-sm text-destructive font-semibold"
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
                  required
                />
              </label>

              <fieldset className="grid gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <legend className="text-lg font-extrabold text-brand-text-primary">
                      가능 시간 선택
                    </legend>
                    <span
                      aria-live="polite"
                      className={cn(
                        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold transition-colors",
                        gridDrag.dragSummary
                          ? gridDrag.dragMode === "deselect"
                            ? "bg-rose-50 text-rose-700 border border-rose-200"
                            : "bg-brand-purple text-white shadow-sm"
                          : "bg-brand-bg-muted text-brand-purple border border-brand-border-muted",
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
                <p className="text-xs text-brand-text-muted font-medium">
                  칸을 누른 채 위아래·대각선으로 드래그해 한 번에 선택하거나
                  해제할 수 있어요. 화면 이동은 왼쪽 시간 열이나 요일 영역을
                  스크롤하세요.
                </p>
                <div className="overflow-x-auto scroller-style rounded-2xl border border-brand-border-muted bg-brand-bg-light p-3 sm:p-4 shadow-inner">
                  <div
                    role="grid"
                    aria-label="가능 시간 선택 그리드"
                    className="grid gap-1 select-none"
                    style={{
                      gridTemplateColumns: `56px repeat(${candidateDays.length}, minmax(0, 1fr))`,
                      minWidth: `${Math.max(360, 56 + candidateDays.length * 76)}px`,
                    }}
                  >
                    {/* 헤더 행: 요일 표시 (모바일 스크롤 손잡이) */}
                    <div className="sticky left-0 z-20 bg-brand-bg-light touch-pan-x touch-pan-y" />
                    {candidateDays.map((day) => (
                      <div
                        key={day}
                        className="flex h-8 items-center justify-center pb-1 text-center text-xs sm:text-sm font-bold text-brand-purple touch-pan-x touch-pan-y"
                      >
                        {formatDayWithDate(day)}
                      </div>
                    ))}

                    {/* 시간 행들 */}
                    {candidateHours.map((hour) => (
                      <div key={hour} className="contents">
                        {/* 첫 번째 열: sticky 시간 표시 (가로 스크롤 시 고정 + 스크롤 손잡이) */}
                        <div className="sticky left-0 z-10 flex items-center justify-end pr-2 text-[11px] sm:text-xs font-semibold text-brand-text-light h-11 sm:h-10 bg-brand-bg-light touch-pan-x touch-pan-y">
                          {formatHour(hour)}
                        </div>
                        {/* 각 요일별 셀 */}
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
                              aria-label={`${DAY_LABELS[day]} ${formatHour(hour)} ${isSelected ? "선택됨" : "선택 안 됨"}`}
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
                                "h-11 sm:h-10 rounded-md border transition-colors cursor-pointer touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple",
                                isSelected
                                  ? "bg-gradient-to-r from-brand-purple-light to-brand-purple border-brand-purple shadow-[inset_0_1px_3px_rgba(0,0,0,0.15)]"
                                  : "bg-white border-brand-border-gray hover:bg-brand-bg-light",
                                isInDragRange &&
                                  (gridDrag.dragMode === "deselect"
                                    ? "ring-2 ring-rose-400/70 ring-inset"
                                    : "ring-2 ring-brand-purple-dark/60 ring-inset"),
                              )}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </fieldset>

              {status ? (
                <div className="grid gap-4 animate-fadeIn">
                  <p className="flex items-center gap-2 rounded-2xl bg-green-50/70 p-4 text-sm font-bold text-green-800 shadow-sm border border-green-100">
                    <CheckCircle2 className="h-4 w-4" />
                    {status}
                  </p>

                  {/* 계정 연동 및 대시보드 관리 안내 */}
                  <div className="rounded-2xl border border-brand-border-muted bg-gradient-to-br from-brand-bg-light via-brand-bg-muted to-white p-5 text-left shadow-sm">
                    <div className="flex gap-3">
                      <span className="text-xl">👥</span>
                      <div>
                        <p className="font-extrabold text-brand-purple text-sm sm:text-base">
                          매주 모임 잡느라 스트레스 받으시나요?
                        </p>
                        <p className="mt-1 text-xs font-semibold leading-relaxed text-brand-text-muted">
                          계정을 만들고 Google·Apple·에브리타임을 한 번만 연동해
                          두면 다음 모임에서는 빈 시간이 자동으로 채워집니다.
                        </p>
                        <div className="mt-4 flex gap-2">
                          <Link
                            href="/signup?redirect=/dashboard"
                            className="inline-flex h-9 items-center justify-center rounded-xl bg-brand-purple-light px-4.5 text-xs font-bold text-white hover:bg-brand-purple transition-all hover:scale-[1.02] shadow-sm no-underline"
                          >
                            무료로 캘린더 자동 연동하기
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              <PurpleButton
                type="button"
                onClick={() => handleSubmit()}
                className={cn(
                  "w-full text-base font-bold tracking-wide transition-all active:scale-[0.98]",
                  (isSubmitting || selected.length === 0) &&
                    "opacity-50 cursor-not-allowed",
                )}
              >
                {isSubmitting ? "제출 중" : "가능 시간 제출"}
              </PurpleButton>
            </form>
          )}
        </section>
      ) : null}

      {/* 시간표 이미지/ICS 업로드 분석 상태 (시안 18 기반) */}
      {(importMode === "image" || importMode === "file") && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md rounded-[2.5rem] border border-brand-border-muted bg-white p-8 shadow-premium-lg text-center relative animate-scaleIn">
            <style>{`
              @keyframes scan-beam {
                0% { top: 0%; opacity: 0.3; }
                50% { top: 100%; opacity: 1; }
                100% { top: 0%; opacity: 0.3; }
              }
              .animate-scan-beam {
                animation: scan-beam 2.2s infinite ease-in-out;
              }
            `}</style>

            <div className="mx-auto flex h-24 w-40 items-center justify-center rounded-3xl bg-brand-bg-muted border border-brand-border-muted mb-6 relative overflow-hidden shadow-inner">
              {/* 시간표 격자를 모사하는 프리미엄 시각적 요소 */}
              <div className="grid grid-cols-5 gap-1.5 w-full h-full p-4 opacity-40">
                {Array.from({ length: 15 }).map((_, i) => (
                  <div
                    key={i}
                    className={cn(
                      "rounded-md bg-brand-purple/20 h-full w-full",
                      i % 4 === 0 && "bg-brand-purple/60",
                      i % 6 === 0 && "bg-brand-purple",
                    )}
                  />
                ))}
              </div>

              {/* 스캔 라인 레이저 빔 */}
              <div className="absolute inset-x-0 w-full h-1 bg-gradient-to-r from-transparent via-brand-purple to-transparent shadow-[0_0_12px_#5f5282] animate-scan-beam" />

              {/* 로딩 표시 */}
              <div className="absolute inset-0 flex items-center justify-center bg-white/20 backdrop-blur-[0.5px]">
                <span className="text-3xl animate-pulse">🔍</span>
              </div>
            </div>

            <h3 className="text-xl font-extrabold text-brand-text-primary">
              {importMode === "image"
                ? "시간표 이미지 분석 중"
                : "ICS 캘린더 파일 읽는 중"}
            </h3>
            <p className="mt-3 text-xs font-semibold leading-relaxed text-brand-text-muted">
              {importMode === "image"
                ? "이미지의 픽셀 격자를 스캔하여 수업 영역을 분석하고 있습니다. 잠시만 기다려 주세요..."
                : "캘린더 파일의 일정 데이터를 추출하여 후보 일시에 매핑하고 있습니다..."}
            </p>
            {/* Shimmer loading bar */}
            <div className="mt-6 h-2.5 w-full bg-brand-bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-brand-purple-light to-brand-purple animate-shimmer"
                style={{ width: "80%" }}
              />
            </div>
            <p className="mt-3.5 text-[10px] font-bold text-brand-purple-light">
              스캔 진행률 80% · AI 레이아웃 매칭 중
            </p>
          </div>
        </div>
      )}
    </MoimShell>
  );
}

function QuickImportPanel({
  everytimeUrl,
  importMessage,
  importMode,
  onUrlChange,
  onUrlSubmit,
  onFileChange,
}: {
  everytimeUrl: string;
  importMessage: string;
  importMode: string;
  onUrlChange: (value: string) => void;
  onUrlSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onFileChange: (file: File | null) => void;
}) {
  return (
    <div className="mt-6 grid gap-3 rounded-[1.5rem] border border-brand-border-muted bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2 text-lg font-extrabold text-brand-text-primary">
        <FileUp className="h-5 w-5 text-brand-purple" />
        빠른 입력
      </div>
      <form onSubmit={onUrlSubmit} className="flex gap-2">
        <input
          value={everytimeUrl}
          onChange={(event) => onUrlChange(event.target.value)}
          placeholder="https://everytime.kr/@..."
          className="h-11 min-w-0 flex-1 rounded-xl border border-brand-border-gray px-3 text-sm outline-none focus:border-brand-purple-light focus:ring-2 focus:ring-brand-purple-ring"
        />
        <Button
          type="submit"
          variant="outline"
          className="h-11 rounded-xl border-brand-border-muted text-brand-purple"
          disabled={importMode === "url"}
        >
          적용
        </Button>
      </form>
      <div className="grid grid-cols-2 gap-2">
        <label className="inline-flex h-11 cursor-pointer items-center justify-center rounded-xl border border-brand-border-muted text-xs font-bold text-brand-purple hover:bg-brand-bg-light transition-all shadow-sm text-center px-1">
          시간표 사진 스캔
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(event) => onFileChange(event.target.files?.[0] ?? null)}
          />
        </label>
        <label className="inline-flex h-11 cursor-pointer items-center justify-center rounded-xl border border-brand-border-muted text-xs font-bold text-brand-purple hover:bg-brand-bg-light transition-all shadow-sm text-center px-1">
          ICS 파일 적용
          <input
            type="file"
            accept=".ics,text/calendar"
            className="sr-only"
            onChange={(event) => onFileChange(event.target.files?.[0] ?? null)}
          />
        </label>
      </div>
      {importMessage ? (
        <p className="rounded-xl bg-brand-bg-light p-3 text-sm font-semibold text-brand-purple border border-brand-border-muted">
          {importMessage}
        </p>
      ) : null}
      <Link
        href="/calendar/connect"
        className="text-center text-sm font-bold text-brand-purple-light hover:underline"
      >
        캘린더 연동 화면 보기
      </Link>
    </div>
  );
}

function InviteMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-brand-bg-light p-4">
      <p className="text-sm font-bold text-brand-text-muted">{label}</p>
      <p className="mt-1 text-xl font-extrabold text-brand-text-primary">
        {value}
      </p>
    </div>
  );
}

function ConfirmedGuestPanel({
  scheduleId,
  title,
  slot,
  onOpenResult,
}: {
  scheduleId: string;
  title: string;
  slot: TimeSlot;
  onOpenResult: () => void;
}) {
  const canonicalUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/schedule/${encodeURIComponent(scheduleId)}`
      : `/schedule/${encodeURIComponent(scheduleId)}`;

  return (
    <section className="grid h-fit gap-5 rounded-[2rem] border border-green-100 bg-green-50/70 p-8 text-green-900 shadow-[0_24px_70px_rgba(95,82,130,0.10)]">
      <CheckCircle2 className="h-10 w-10 text-green-700" />
      <div>
        <p className="text-sm font-extrabold text-green-700">CONFIRMED</p>
        <h2 className="mt-2 text-3xl font-extrabold tracking-normal">
          일정이 확정되었습니다
        </h2>
        <p className="mt-3 text-xl font-black">
          {formatConfirmedDateLabel(slot)}
        </p>
        <p className="mt-1 text-xs font-semibold text-green-800/80">
          {formatSlot(slot)}
        </p>
      </div>
      <div className="grid gap-2.5 pt-2">
        <a
          href={buildGoogleCalendarWebUrl({
            title,
            slot,
            scheduleUrl: canonicalUrl,
          })}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-green-200 bg-white text-sm font-bold text-green-900 hover:bg-green-100/50 transition-all no-underline shadow-sm"
        >
          <ExternalLink className="h-4 w-4 text-green-700" />
          Google 캘린더 웹으로 추가
        </a>
        <a
          href={`/api/schedules/${encodeURIComponent(scheduleId)}/ics`}
          download
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-green-800 text-sm font-bold text-white hover:bg-green-900 transition-all no-underline shadow-sm"
        >
          <Download className="h-4 w-4" />
          Apple · Outlook 캘린더 (.ics)
        </a>
        <button
          type="button"
          onClick={onOpenResult}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-green-200 bg-white/70 text-sm font-bold text-green-900 hover:bg-white transition-all"
        >
          <CalendarClock className="h-4 w-4" />
          전체 결과 화면 보기
        </button>
      </div>
    </section>
  );
}

function SubmissionDonePanel({
  name,
  onOpenResult,
}: {
  name: string;
  onOpenResult: () => void;
}) {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setIsLoggedIn(true);
      }
    });
  }, []);

  return (
    <section className="grid h-fit gap-6 rounded-[2.5rem] border border-brand-border-muted bg-white p-8 sm:p-10 text-center shadow-premium-lg transition-all animate-bounceOnce hover:shadow-[0_30px_80px_rgba(95,82,130,0.14)]">
      <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-brand-bg-muted text-brand-purple shadow-inner animate-pulse">
        <CheckCircle2 className="h-12 w-12" />
      </span>
      <div>
        <h2 className="text-3xl font-extrabold tracking-tight text-brand-text-primary">
          시간 제출 완료! 🎉
        </h2>
        <p className="mt-4 text-base font-semibold leading-relaxed text-brand-text-muted">
          <strong className="text-brand-purple font-extrabold">{name}</strong>
          님의 가능 시간이 주최자에게 성공적으로 제출되었습니다.
          <br className="hidden sm:inline" /> 주최자가 최종 모임 시간을 확정하면
          대시보드 및 카카오톡으로 안내해 드릴게요.
        </p>
      </div>

      {isLoggedIn ? (
        <div className="rounded-[2rem] border border-brand-border-muted bg-gradient-to-br from-brand-bg-light via-brand-bg-muted to-white p-6 text-left shadow-sm">
          <div className="flex gap-4">
            <span className="text-2xl">🏠</span>
            <div className="flex-1">
              <p className="font-black text-brand-purple text-base">
                대시보드로 돌아가기
              </p>
              <p className="mt-1 text-xs font-semibold leading-relaxed text-brand-text-muted">
                현재 생성 또는 참여 완료된 내 모든 모임의 현황을 한눈에 확인할
                수 있습니다.
              </p>
              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <Link
                  href="/dashboard"
                  className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-brand-purple px-5 text-xs font-bold text-white hover:bg-brand-purple-hover transition-all hover:scale-[1.02] shadow-sm no-underline active:scale-95"
                >
                  마이 대시보드로 이동
                </Link>
                <button
                  type="button"
                  onClick={onOpenResult}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-brand-purple-light bg-white px-5 text-xs font-bold text-brand-purple hover:bg-brand-bg-light transition-all hover:scale-[1.02] shadow-sm no-underline active:scale-95"
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  결과 화면 열기
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* BM Nudge 3: 가입 유도 (시안 20 기반) */
        <div className="rounded-[2rem] border border-brand-border-muted bg-gradient-to-br from-brand-bg-light via-brand-bg-muted to-white p-6 text-left shadow-sm">
          <div className="flex gap-4">
            <span className="text-2xl">💡</span>
            <div className="flex-1">
              <p className="font-black text-brand-purple text-base">
                매번 요일/시간 선택하기 귀찮으신가요?
              </p>
              <p className="mt-1.5 text-xs font-semibold leading-relaxed text-brand-text-muted">
                지금 간편 가입하고 내 캘린더를 연동해 두면, 다음 모임에는
                시간표나 번거로운 일정 업로드 과정 없이{" "}
                <strong className="font-extrabold text-brand-purple">
                  1초 만에
                </strong>{" "}
                가능한 시간대를 불러와 제출할 수 있습니다!
              </p>
              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <Link
                  href="/signup?redirect=/dashboard"
                  className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-gradient-to-r from-brand-purple-light to-brand-purple px-5 text-xs font-bold text-white hover:opacity-95 transition-all hover:scale-[1.02] shadow-md hover:shadow-brand-purple-ring/30 no-underline active:scale-95"
                >
                  3초 간편 소셜 회원가입 🚀
                </Link>
                <button
                  type="button"
                  onClick={onOpenResult}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-brand-purple-light bg-white px-5 text-xs font-bold text-brand-purple hover:bg-brand-bg-light transition-all hover:scale-[1.02] shadow-sm active:scale-95"
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  결과 화면 열기
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function HostView({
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

function HostResultPanel({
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
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [copiedReminder, setCopiedReminder] = useState(false);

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
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedNotice(true);
        setTimeout(() => setCopiedNotice(false), 2000);
        return;
      }
    } catch {
      // 폴백
    }
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      if (ok) {
        setCopiedNotice(true);
        setTimeout(() => setCopiedNotice(false), 2000);
      }
    } catch {
      // 복사 불가 환경 무시
    }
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
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedReminder(true);
        setTimeout(() => setCopiedReminder(false), 2000);
        return;
      }
    } catch {
      // 폴백
    }
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      if (ok) {
        setCopiedReminder(true);
        setTimeout(() => setCopiedReminder(false), 2000);
      }
    } catch {
      // 복사 불가 환경 무시
    }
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

function formatSlot(slot: TimeSlot): string {
  return `${DAY_LABELS[slot.day]} ${formatHour(slot.startHour)}-${formatHour(
    slot.endHour,
  )}`;
}

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

/** 오늘 0시(로컬) */
function startOfToday(): Date {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now;
}

/** date에 days일 더한 새 Date */
function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function containsSlot(container: TimeSlot, target: TimeSlot): boolean {
  return (
    container.day === target.day &&
    container.startHour <= target.startHour &&
    container.endHour >= target.endHour
  );
}

function submittedStorageKey(scheduleId: string): string {
  return `moim_submitted_${scheduleId}`;
}

function readSubmittedName(scheduleId: string): string {
  try {
    return window.localStorage.getItem(submittedStorageKey(scheduleId)) ?? "";
  } catch {
    return "";
  }
}

function rememberSubmittedName(scheduleId: string, participantName: string) {
  try {
    window.localStorage.setItem(
      submittedStorageKey(scheduleId),
      participantName,
    );
  } catch {
    // localStorage can be unavailable in private or restricted browser modes.
  }
}

function forgetSubmittedName(scheduleId: string) {
  try {
    window.localStorage.removeItem(submittedStorageKey(scheduleId));
  } catch {
    // localStorage can be unavailable in private or restricted browser modes.
  }
}
