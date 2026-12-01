"use client";

import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { buildCalendarBoardData } from "@/lib/scheduling/calendar-board";
import { cn } from "@/lib/utils";
import type { ScheduleItem } from "./types";

export function CalendarBoard({
  days = [],
  schedules = [],
}: {
  days?: Date[];
  schedules?: ScheduleItem[];
}) {
  if (days.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-[1.75rem] border border-brand-border-muted bg-brand-bg-light/30 h-full min-h-[400px] text-center p-8">
        <CalendarDays className="h-12 w-12 text-brand-text-light mb-4" />
        <p className="text-xl font-bold text-brand-text-primary">
          조회할 기간을 선택해주세요
        </p>
        <p className="text-sm text-brand-text-muted mt-2">
          우측 상단에서 시작일과 종료일을 지정하고 검색 아이콘을 누르면
          <br />
          선택한 기간의 내 모임 일정이 표시됩니다.
        </p>
      </div>
    );
  }

  const dayStrings = days.map((d) => {
    const month = d.getMonth() + 1;
    const date = d.getDate();
    const day = ["일", "월", "화", "수", "목", "금", "토"][d.getDay()];
    return `${month}/${date} (${day})`;
  });

  const boardData = buildCalendarBoardData(days, schedules);

  return (
    <div>
      <div className="overflow-x-auto scroller-style rounded-[1.75rem] border border-brand-border-muted bg-white text-sm shadow-sm">
        <div className="relative min-w-[650px] select-none">
          <div
            className="grid"
            style={{
              gridTemplateColumns: `72px repeat(${days.length}, minmax(0,1fr))`,
            }}
          >
            <div className="flex h-16 items-center justify-center bg-brand-bg-muted px-4 font-semibold text-brand-text-muted border-b border-r border-brand-border-muted">
              Time
            </div>
            {dayStrings.map((day, i) => (
              <div
                key={day}
                className={cn(
                  "flex h-16 items-center justify-center bg-brand-bg-muted px-4 text-center font-bold text-brand-text-primary border-b border-brand-border-muted",
                  i !== days.length - 1 && "border-r",
                )}
              >
                {day}
              </div>
            ))}
            {boardData.hours.map((hour) => {
              const time = `${String(hour).padStart(2, "0")}:00`;
              return (
                <div key={time} className="contents">
                  <div className="flex h-20 items-center justify-center border-r border-b border-brand-border-muted px-2 text-xs font-semibold text-brand-text-light bg-brand-bg-light/20">
                    {time}
                  </div>
                  {days.map((_, i) => (
                    <div
                      key={i}
                      className={cn(
                        "h-20 border-b border-brand-border-muted",
                        i !== days.length - 1 && "border-r",
                      )}
                    />
                  ))}
                </div>
              );
            })}
          </div>
          {boardData.blocks.map(
            (
              { scheduleId, title, timeLabel, column, row, span, isConfirmed },
              i,
            ) => (
              <Link
                key={`${scheduleId}-${column}-${i}`}
                href={`/schedule/${scheduleId}`}
                className={cn(
                  "absolute flex flex-col justify-center rounded-xl border-l-4 px-4 py-2 text-sm transition-all duration-200 hover:scale-[1.02] hover:shadow-md cursor-pointer overflow-hidden no-underline",
                  isConfirmed
                    ? "bg-brand-purple-light text-white border-l-brand-purple shadow-sm"
                    : "bg-brand-bg-muted text-brand-text-primary border-l-brand-purple-light border border-dashed border-brand-border-muted opacity-90",
                )}
                style={{
                  left: `calc(72px + ${column} * ((100% - 72px) / ${days.length}) + 8px)`,
                  top: `calc(64px + ${row} * 80px + 8px)`,
                  width: `calc((100% - 72px) / ${days.length} - 16px)`,
                  height: `calc(${span} * 80px - 16px)`,
                }}
              >
                <p className="font-bold leading-snug truncate">{title}</p>
                {timeLabel ? (
                  <p className="mt-0.5 text-xs opacity-90 truncate">
                    {timeLabel}
                  </p>
                ) : null}
              </Link>
            ),
          )}
        </div>
      </div>
    </div>
  );
}
