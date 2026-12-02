"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, Copy, Link2 } from "lucide-react";
import {
  MoimShell,
  MoimTopBar,
  PurpleButton,
} from "@/components/moim/reference-ui";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DateKey } from "@/types/schedule";
import {
  MAX_CANDIDATE_DATE_COUNT,
  buildUpcomingDateKeys,
  resolveInitialDatesFromDraft,
} from "@/lib/scheduling/date-picker";
import { formatHour } from "@/lib/scheduling/format";
import { useCopyFeedback } from "@/hooks/useCopyFeedback";
import type { ScheduleDraftPreset } from "@/lib/scheduling/schedule-template";
import { DateCalendarPicker } from "./_components/DateCalendarPicker";

const DURATION_PRESETS = [
  { label: "30분", value: "30" },
  { label: "1시간", value: "60" },
  { label: "1시간 30분", value: "90" },
  { label: "2시간", value: "120" },
  { label: "3시간", value: "180" },
];

const TIME_RANGE_PRESETS = [
  { label: "오전~오후 (09~18시)", startHour: 9, endHour: 18 },
  { label: "저녁 (18~23시)", startHour: 18, endHour: 23 },
  { label: "하루 종일 (09~22시)", startHour: 9, endHour: 22 },
];

const START_HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const END_HOURS = Array.from({ length: 24 }, (_, idx) => idx + 1);

export function CreateScheduleClient({
  isLoggedIn = false,
  initialDraft = null,
}: {
  isLoggedIn?: boolean;
  initialDraft?: ScheduleDraftPreset | null;
} = {}) {
  const [title, setTitle] = useState(() => initialDraft?.title ?? "");
  const [durationMinutes, setDurationMinutes] = useState(() =>
    initialDraft ? String(initialDraft.durationMinutes) : "60",
  );
  const [clonedFromTitle, setClonedFromTitle] = useState<string | null>(
    () => initialDraft?.sourceTitle ?? null,
  );
  const [selectedDates, setSelectedDates] = useState<DateKey[]>(() =>
    resolveInitialDatesFromDraft(initialDraft?.candidateDays),
  );
  const [startHour, setStartHour] = useState(
    () => initialDraft?.candidateStartHour ?? 9,
  );
  const [endHour, setEndHour] = useState(
    () => initialDraft?.candidateEndHour ?? 22,
  );

  const [links, setLinks] = useState<{
    participant: string;
    host: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { copied: participantCopied, copy: copyParticipant } =
    useCopyFeedback();

  const handleResetClonedDraft = () => {
    setTitle("");
    setDurationMinutes("60");
    setSelectedDates(buildUpcomingDateKeys(3));
    setStartHour(9);
    setEndHour(22);
    setClonedFromTitle(null);
    setError("");
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLinks(null);

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2 || trimmedTitle.length > 80) {
      setError("모임 제목은 2자에서 80자 사이로 입력해 주세요.");
      return;
    }

    const parsedDuration = Number(durationMinutes);
    if (
      !Number.isInteger(parsedDuration) ||
      parsedDuration < 15 ||
      parsedDuration > 480
    ) {
      setError("예상 소요시간은 15분에서 480분 사이의 숫자로 입력해 주세요.");
      return;
    }

    if (selectedDates.length === 0) {
      setError("후보 날짜를 최소 1개 이상 선택해 주세요.");
      return;
    }

    if (selectedDates.length > MAX_CANDIDATE_DATE_COUNT) {
      setError(
        `후보 날짜는 최대 ${MAX_CANDIDATE_DATE_COUNT}일까지 선택할 수 있습니다.`,
      );
      return;
    }

    if (endHour <= startHour) {
      setError("종료 시각은 시작 시각보다 늦어야 합니다.");
      return;
    }

    if ((endHour - startHour) * 60 < parsedDuration) {
      setError("소요 시간이 선택한 시간 범위보다 길 수 없습니다.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmedTitle,
          durationMinutes: parsedDuration,
          candidateDays: selectedDates,
          candidateStartHour: startHour,
          candidateEndHour: endHour,
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "모임을 만들 수 없습니다.");
      }

      setLinks({
        participant: `${window.location.origin}${result.participantPath}`,
        host: `${window.location.origin}${result.hostPath}`,
      });
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "요청에 실패했습니다.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <MoimShell className="bg-brand-bg-light">
      <MoimTopBar closeHref="/" activeHref="/schedule/create" />

      <section className="mx-auto grid max-w-3xl gap-8 px-6 pb-24 pt-10">
        {!links ? (
          <>
            <div className="text-center">
              <p className="text-xs font-extrabold text-brand-purple">
                로그인 없이 15초 생성
              </p>
              <h1 className="mt-2 text-3xl font-extrabold tracking-normal text-brand-text-primary sm:text-4xl">
                날짜와 시간만 정하면 링크가 만들어집니다
              </h1>
              <p className="mt-3 text-base font-medium leading-7 text-brand-text-secondary">
                제목, 소요 시간, 후보 날짜와 시간대를 고른 뒤 단톡방에 링크를
                공유하세요.
              </p>
            </div>

            <form
              noValidate
              onSubmit={handleSubmit}
              className="grid gap-6 rounded-[2rem] border border-brand-border-muted bg-white p-6 shadow-premium-lg sm:p-8"
            >
              {clonedFromTitle ? (
                <div
                  data-testid="cloned-draft-banner"
                  className="flex flex-col gap-3 rounded-2xl border border-brand-border-muted bg-brand-bg-light p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-xs font-extrabold text-brand-purple">
                      이전 모임 &apos;{clonedFromTitle}&apos; 설정을
                      불러왔습니다.
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-brand-text-muted">
                      제목·소요시간·후보 날짜와 시간대가 자동 채워졌습니다.
                      필요에 맞게 수정하세요.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetClonedDraft}
                    className="inline-flex h-8 shrink-0 items-center justify-center rounded-xl border border-brand-border-gray bg-white px-3 text-xs font-bold text-brand-text-secondary hover:border-brand-purple hover:text-brand-purple transition-colors"
                  >
                    직접 새로 작성
                  </button>
                </div>
              ) : null}

              <label className="grid gap-2 text-sm font-bold text-brand-text-primary">
                모임 제목
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className="h-12 rounded-xl border border-brand-border-gray px-4 text-base font-normal outline-none focus:border-brand-purple-light focus:ring-2 focus:ring-brand-purple-ring transition-all"
                  maxLength={80}
                  placeholder="예: 12월 동기 모임"
                  required
                />
              </label>

              <div className="grid gap-2">
                <label className="grid gap-2 text-sm font-bold text-brand-text-primary">
                  예상 소요시간
                  <input
                    type="number"
                    min={15}
                    max={480}
                    value={durationMinutes}
                    onChange={(event) => setDurationMinutes(event.target.value)}
                    className="h-12 w-full rounded-xl border border-brand-border-gray bg-white px-4 text-base font-normal outline-none focus:border-brand-purple-light focus:ring-2 focus:ring-brand-purple-ring transition-all"
                    placeholder="분 단위 (예: 60)"
                    required
                  />
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {DURATION_PRESETS.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => setDurationMinutes(preset.value)}
                      className={cn(
                        "rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors",
                        durationMinutes === preset.value
                          ? "border-brand-purple bg-brand-purple-ring text-brand-purple"
                          : "border-brand-border-gray bg-white text-brand-text-secondary hover:border-brand-purple",
                      )}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-2">
                <p className="text-sm font-bold text-brand-text-primary">
                  후보 날짜 선택
                </p>
                <DateCalendarPicker
                  selectedDates={selectedDates}
                  onChange={(nextDates) => {
                    setSelectedDates(nextDates);
                    setError("");
                  }}
                  onLimitReached={() =>
                    setError(
                      `후보 날짜는 최대 ${MAX_CANDIDATE_DATE_COUNT}일까지 선택할 수 있습니다.`,
                    )
                  }
                />
              </div>

              <div className="grid gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-brand-text-primary">
                    후보 시간 범위
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {TIME_RANGE_PRESETS.map((preset) => {
                      const active =
                        startHour === preset.startHour &&
                        endHour === preset.endHour;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setStartHour(preset.startHour);
                            setEndHour(preset.endHour);
                          }}
                          className={cn(
                            "rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors",
                            active
                              ? "border-brand-purple bg-brand-purple-ring text-brand-purple"
                              : "border-brand-border-gray bg-white text-brand-text-secondary hover:border-brand-purple",
                          )}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1.5 text-xs font-bold text-brand-text-secondary">
                    시작 시각
                    <select
                      value={startHour}
                      onChange={(event) =>
                        setStartHour(Number(event.target.value))
                      }
                      className="h-11 rounded-xl border border-brand-border-gray bg-white px-3 text-sm font-semibold text-brand-text-primary outline-none focus:border-brand-purple-light focus:ring-2 focus:ring-brand-purple-ring"
                    >
                      {START_HOURS.map((hour) => (
                        <option key={hour} value={hour}>
                          {formatHour(hour)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1.5 text-xs font-bold text-brand-text-secondary">
                    종료 시각
                    <select
                      value={endHour}
                      onChange={(event) =>
                        setEndHour(Number(event.target.value))
                      }
                      className="h-11 rounded-xl border border-brand-border-gray bg-white px-3 text-sm font-semibold text-brand-text-primary outline-none focus:border-brand-purple-light focus:ring-2 focus:ring-brand-purple-ring"
                    >
                      {END_HOURS.map((hour) => (
                        <option key={hour} value={hour}>
                          {formatHour(hour)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {error ? (
                <p
                  role="alert"
                  className="text-sm font-semibold text-destructive"
                >
                  {error}
                </p>
              ) : null}

              <PurpleButton
                type="submit"
                disabled={isSubmitting}
                className="h-12 w-full text-base font-bold tracking-wide active:scale-[0.99]"
              >
                {isSubmitting ? "생성 중..." : "초대 링크 만들기"}
              </PurpleButton>
            </form>
          </>
        ) : (
          <section className="rounded-[2rem] border border-brand-border-muted bg-white p-6 text-center shadow-premium-lg sm:p-8">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-bg-muted text-brand-purple shadow-inner">
              <CheckCircle2 className="h-10 w-10" />
            </span>
            <h1 className="mt-5 text-3xl font-extrabold text-brand-text-primary">
              초대 링크가 준비됐습니다
            </h1>
            <p className="mt-3 text-base font-medium leading-7 text-brand-text-muted">
              단톡방에 참여자 링크를 공유하면 각자 가능한 시간을 입력하고, 결과
              화면에서 최종 일정을 확정할 수 있습니다.
            </p>

            <div className="mt-8 grid gap-4 text-left">
              <LinkField
                label="참여자 링크"
                testId="participant-link"
                value={links.participant}
              />
              <LinkField
                label="호스트 결과 링크"
                testId="host-link"
                value={links.host}
              />
            </div>

            {isLoggedIn ? (
              <div className="mt-8 rounded-2xl border border-brand-border-muted bg-brand-bg-light p-5 text-left">
                <p className="text-sm font-extrabold text-brand-purple">
                  대시보드에 자동 저장되었습니다
                </p>
                <p className="mt-1 text-xs font-semibold leading-relaxed text-brand-text-muted">
                  생성한 모임은 내 모임 관리 화면에서 다시 확인하고
                  확정·공유할 수 있습니다.
                </p>
                <div className="mt-4">
                  <Link
                    href="/dashboard/meetings"
                    className="inline-flex h-9 items-center justify-center rounded-xl bg-brand-purple px-5 text-xs font-bold text-white hover:bg-brand-purple-hover no-underline"
                  >
                    내 모임 대시보드에서 관리하기
                  </Link>
                </div>
              </div>
            ) : (
              <div className="mt-8 rounded-2xl border border-brand-border-muted bg-brand-bg-light p-5 text-left">
                <p className="text-sm font-extrabold text-brand-purple">
                  이 모임을 대시보드에 저장할까요?
                </p>
                <p className="mt-1 text-xs font-semibold leading-relaxed text-brand-text-muted">
                  가입하면 내가 만든 모임 목록을 한곳에서 다시 찾아볼 수
                  있습니다. 링크만 저장해도 바로 사용할 수 있습니다.
                </p>
                <div className="mt-4">
                  <Link
                    href="/signup?redirect=/dashboard"
                    className="inline-flex h-9 items-center justify-center rounded-xl border border-brand-purple bg-white px-5 text-xs font-bold text-brand-purple hover:bg-brand-purple-ring no-underline"
                  >
                    모임 목록 저장하기 (선택)
                  </Link>
                </div>
              </div>
            )}

            <div aria-live="polite" className="sr-only">
              {participantCopied && "참여자 링크가 클립보드에 복사되었습니다"}
            </div>

            <div className="mt-8 grid gap-3 sm:grid-cols-3">
              <button
                type="button"
                data-testid="copy-participant-link-bottom"
                onClick={() => copyParticipant(links.participant)}
                className={cn(
                  "inline-flex h-12 items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors shadow-sm",
                  participantCopied
                    ? "bg-[#e7f8ee] text-[#1f9254]"
                    : "bg-[#fee500] text-[#191919] hover:bg-[#ebd200]",
                )}
              >
                {participantCopied ? (
                  <>
                    <Check className="h-4 w-4" />
                    복사됨
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    참여자 링크 복사
                  </>
                )}
              </button>
              <Link
                href={`${links.participant}${links.participant.includes("?") ? "&" : "?"}participate=1`}
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "h-12 w-full rounded-xl border-brand-border-muted text-brand-purple font-bold shadow-sm hover:bg-brand-bg-light",
                )}
              >
                내 가능 시간 입력하기
              </Link>
              <Link
                href={links.host}
                className={cn(
                  buttonVariants({ variant: "default" }),
                  "h-12 w-full rounded-xl bg-brand-purple-light text-white hover:bg-brand-purple font-bold shadow-sm",
                )}
              >
                결과 화면 열기
              </Link>
            </div>
          </section>
        )}
      </section>
    </MoimShell>
  );
}

function LinkField({
  label,
  testId,
  value,
}: {
  label: string;
  testId: string;
  value: string;
}) {
  const { copied, copy } = useCopyFeedback();

  return (
    <label className="grid gap-2 text-sm font-bold text-brand-text-secondary">
      <span className="flex items-center gap-2">
        <Link2 className="h-4 w-4 text-brand-purple" />
        {label}
        {copied ? (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#1f9254]">
            <Check className="h-3.5 w-3.5" />
            복사됨
          </span>
        ) : null}
      </span>
      <span className="relative">
        <input
          data-testid={testId}
          value={value}
          readOnly
          className="h-12 w-full rounded-xl border border-[#dedbe3] bg-[#fbf7ff] px-4 pr-12 text-sm outline-none"
        />
        <button
          type="button"
          aria-label={copied ? `${label} 복사됨` : `${label} 복사`}
          onClick={() => copy(value)}
          className={cn(
            "absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg transition-colors",
            copied ? "text-[#1f9254]" : "text-[#6252ac] hover:bg-white",
          )}
        >
          {copied ? (
            <Check className="h-4 w-4" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
        </button>
      </span>
    </label>
  );
}
