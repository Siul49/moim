"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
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

export function SubmissionDonePanel({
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
