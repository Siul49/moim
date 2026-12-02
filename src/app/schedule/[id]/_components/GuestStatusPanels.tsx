"use client";

import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  Pencil,
} from "lucide-react";
import {
  buildGoogleCalendarWebUrl,
  formatConfirmedDateLabel,
} from "@/lib/scheduling/confirmed-calendar";
import { formatSlot } from "@/lib/scheduling/format";
import type { TimeSlot } from "@/types/schedule";

export function ConfirmedGuestPanel({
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
        <p className="text-sm font-extrabold text-green-700">확정 완료</p>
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

export function SubmissionDonePanel({
  name,
  isLoggedIn,
  onOpenResult,
  onEditAvailability,
}: {
  name: string;
  isLoggedIn: boolean;
  onOpenResult: () => void;
  onEditAvailability: () => void;
}) {
  return (
    <section className="grid h-fit gap-6 rounded-[2.5rem] border border-brand-border-muted bg-white p-8 sm:p-10 text-center shadow-premium-lg">
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-bg-muted text-brand-purple shadow-inner">
        <CheckCircle2 className="h-10 w-10" />
      </span>
      <div>
        <h2 className="text-3xl font-extrabold tracking-tight text-brand-text-primary">
          가능 시간이 제출되었습니다
        </h2>
        <p className="mt-4 text-base font-medium leading-relaxed text-brand-text-muted">
          <strong className="font-extrabold text-brand-purple">{name}</strong>
          님의 가능 시간이 반영되었습니다. 아래에서 전체 응답 현황을 보거나
          내 가능 시간을 다시 수정할 수 있습니다.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={onOpenResult}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-purple px-5 text-sm font-bold text-white hover:bg-brand-purple-hover transition-colors shadow-sm"
        >
          <CalendarClock className="h-4 w-4" />
          결과 현황 보기
        </button>
        <button
          type="button"
          onClick={onEditAvailability}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-brand-purple-light bg-white px-5 text-sm font-bold text-brand-purple hover:bg-brand-bg-light transition-colors shadow-sm"
        >
          <Pencil className="h-4 w-4" />
          내 가능 시간 수정
        </button>
      </div>

      {isLoggedIn ? (
        <div className="border-t border-brand-border-muted pt-4">
          <Link
            href="/dashboard/meetings"
            className="text-sm font-bold text-brand-purple hover:underline"
          >
            내 모임 목록으로 이동
          </Link>
        </div>
      ) : null}
    </section>
  );
}
