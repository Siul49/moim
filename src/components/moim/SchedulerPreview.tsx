"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { CalendarBoard } from "./CalendarBoard";
import { formatConfirmedSlot, type ScheduleItem } from "./types";

export function SchedulerPreview({
  compact = false,
  schedules = [],
}: {
  compact?: boolean;
  schedules?: ScheduleItem[];
}) {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [activeDays, setActiveDays] = useState<Date[]>([]);

  useEffect(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dayAfter = new Date(today);
    dayAfter.setDate(dayAfter.getDate() + 2);

    const format = (d: Date) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    };

    setStartDate(format(today));
    setEndDate(format(dayAfter));
    setActiveDays([today, tomorrow, dayAfter]);
  }, []);

  const handleSearch = () => {
    if (!startDate || !endDate) return;
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (end < start) return;

    const days: Date[] = [];
    const current = new Date(start);
    let count = 0;
    while (current <= end && count < 7) {
      days.push(new Date(current));
      current.setDate(current.getDate() + 1);
      count++;
    }
    setActiveDays(days);
  };

  return (
    <section
      className={cn(
        "rounded-[2rem] border border-brand-border-muted bg-white shadow-[0_24px_60px_rgba(95,82,130,0.18)]",
        compact ? "p-5" : "p-8",
      )}
    >
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-normal">통합 스케줄러</h2>
          <p className="mt-1 text-brand-text-muted">
            선택한 기간의 일정을 한눈에 확인하세요.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-brand-border-muted bg-white px-4 text-sm font-semibold text-brand-text-secondary focus:outline-none focus:ring-2 focus:ring-brand-purple"
          />
          <span className="text-brand-text-muted">-</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-brand-border-muted bg-white px-4 text-sm font-semibold text-brand-text-secondary focus:outline-none focus:ring-2 focus:ring-brand-purple"
          />
          <button
            onClick={handleSearch}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-purple-light text-white hover:bg-brand-purple transition-colors cursor-pointer"
          >
            <Search className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_320px]">
        <CalendarBoard days={activeDays} schedules={schedules} />
        <div className="min-w-0 flex flex-col overflow-hidden rounded-[1.75rem] border border-brand-border-muted bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-brand-border-muted p-6">
            <h3 className="text-2xl font-bold">내 모임</h3>
            <Link
              href="/dashboard/meetings"
              className="font-semibold text-brand-purple-light no-underline hover:text-brand-purple transition-colors cursor-pointer"
            >
              모두 보기
            </Link>
          </div>
          <div className="flex flex-col gap-4 p-6 w-full">
            {schedules.length === 0 ? (
              <div className="text-center py-8 text-brand-text-muted text-sm">
                생성된 모임이 없습니다.
              </div>
            ) : (
              schedules.slice(0, 3).map((sched, index) => {
                const icon = sched.title.substring(0, 2).toUpperCase();
                const isConfirmed = sched.status === "confirmed";
                const confirmedLabel =
                  isConfirmed && sched.confirmedSlot
                    ? formatConfirmedSlot(sched.confirmedSlot)
                    : null;
                const meta = confirmedLabel
                  ? `확정: ${confirmedLabel}`
                  : `생성일: ${new Date(sched.createdAt).toLocaleDateString("ko-KR", { month: "short", day: "numeric" })} · 조율 중`;

                return (
                  <Link
                    key={sched.id}
                    href={`/schedule/${sched.id}`}
                    className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-2xl border border-brand-border-muted bg-white p-4 no-underline hover:border-brand-purple transition-colors w-full overflow-hidden"
                  >
                    <span
                      className={cn(
                        "inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-xl font-bold text-white",
                        index === 0
                          ? "bg-brand-purple-light"
                          : index === 1
                            ? "bg-brand-purple-light/40"
                            : "bg-brand-text-muted",
                      )}
                    >
                      {icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-lg font-bold text-brand-text-primary">
                        {sched.title}
                      </p>
                      <p className="truncate text-sm text-brand-text-muted">
                        {meta}
                      </p>
                    </div>
                    <span className="text-2xl text-brand-text-light">›</span>
                  </Link>
                );
              })
            )}
            <Link
              href="/dashboard/meetings"
              className="inline-flex h-14 items-center justify-center rounded-2xl border border-dashed border-brand-border-muted text-brand-text-light no-underline hover:border-brand-purple hover:text-brand-purple transition-colors font-semibold"
            >
              모든 모임 탐색하기
            </Link>
          </div>
          <div className="grid grid-cols-2 bg-brand-bg-muted py-5 text-center">
            <div>
              <p className="text-2xl font-extrabold text-brand-purple">
                {schedules.filter((s) => s.status === "confirmed").length}
              </p>
              <p className="text-sm text-brand-text-muted">확정된 모임</p>
            </div>
            <div>
              <p className="text-2xl font-extrabold text-brand-text-primary">
                {schedules.filter((s) => s.status !== "confirmed").length}
              </p>
              <p className="text-sm text-brand-text-muted">조율 중인 모임</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
