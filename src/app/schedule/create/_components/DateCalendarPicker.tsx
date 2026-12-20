"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { DateKey } from "@/types/schedule";
import {
  MAX_CANDIDATE_DATE_COUNT,
  buildMonthCalendarCells,
  buildPresetDateKeys,
  toggleDateSelection,
} from "@/lib/scheduling/date-picker";
import { formatDayLabel, formatDayShortLabel, parseDateKey } from "@/lib/scheduling/format";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const PRESETS: Array<["next5" | "weekdays" | "weekend", string]> = [
  ["next5", "앞으로 5일"],
  ["weekdays", "다가오는 평일"],
  ["weekend", "다가오는 주말"],
];

export function DateCalendarPicker({
  selectedDates,
  onChange,
  maxCount = MAX_CANDIDATE_DATE_COUNT,
  onLimitReached,
}: {
  selectedDates: DateKey[];
  onChange: (dates: DateKey[]) => void;
  maxCount?: number;
  onLimitReached?: () => void;
}) {
  const [today] = useState(() => new Date());
  const curY = today.getFullYear();
  const curM = today.getMonth();

  const [view, setView] = useState(() => {
    const first = selectedDates[0] ? parseDateKey(selectedDates[0]) : null;
    if (first && (first.year > curY || (first.year === curY && first.month - 1 >= curM))) {
      return { year: first.year, monthIndex: first.month - 1 };
    }
    return { year: curY, monthIndex: curM };
  });

  const cells = useMemo(() => buildMonthCalendarCells(view.year, view.monthIndex, today), [view, today]);
  const selectedSet = useMemo(() => new Set(selectedDates), [selectedDates]);
  const canPrev = view.year > curY || (view.year === curY && view.monthIndex > curM);

  const moveMonth = (delta: number) =>
    setView((p) => {
      const next = new Date(p.year, p.monthIndex + delta, 1);
      return { year: next.getFullYear(), monthIndex: next.getMonth() };
    });

  const handleToggle = (dateKey: DateKey) => {
    const result = toggleDateSelection(selectedDates, dateKey, maxCount);
    if (result.limitReached) return onLimitReached?.();
    onChange(result.dates);
  };

  return (
    <div className="grid gap-4 rounded-2xl border border-brand-border-muted bg-brand-bg-light/50 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map(([preset, label]) => (
            <button
              key={preset}
              type="button"
              onClick={() => onChange(buildPresetDateKeys(preset, today).slice(0, maxCount))}
              className="rounded-lg border border-brand-border-gray bg-white px-2.5 py-1 text-xs font-bold text-brand-text-secondary hover:border-brand-purple hover:text-brand-purple"
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onChange([])}
            disabled={selectedDates.length === 0}
            className="rounded-lg border border-brand-border-gray bg-white px-2.5 py-1 text-xs font-bold text-brand-text-muted hover:border-brand-purple hover:text-brand-purple disabled:opacity-40"
          >
            초기화
          </button>
        </div>
        <span className="text-xs font-extrabold text-brand-purple">{selectedDates.length} / {maxCount}일 선택</span>
      </div>

      <div className="rounded-2xl border border-brand-border-muted bg-white p-3 sm:p-4">
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            aria-label="이전 달"
            onClick={() => moveMonth(-1)}
            disabled={!canPrev}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-brand-border-gray text-brand-text-secondary hover:border-brand-purple disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <p className="text-sm font-extrabold text-brand-text-primary">{view.year}년 {view.monthIndex + 1}월</p>
          <button
            type="button"
            aria-label="다음 달"
            onClick={() => moveMonth(1)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-brand-border-gray text-brand-text-secondary hover:border-brand-purple"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 pb-1.5 text-center text-[11px] font-bold text-brand-text-muted">
          {WEEKDAYS.map((h, i) => (
            <div key={h} className={cn(i === 0 && "text-rose-500", i === 6 && "text-blue-600")}>{h}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {cells.map((cell) => {
            const isSelected = selectedSet.has(cell.dateKey);
            const isDisabled = !cell.isCurrentMonth || cell.isPast;
            return (
              <button
                key={cell.dateKey}
                type="button"
                data-date-key={cell.isCurrentMonth ? cell.dateKey : undefined}
                aria-pressed={isSelected}
                aria-label={formatDayLabel(cell.dateKey)}
                disabled={isDisabled}
                onClick={() => handleToggle(cell.dateKey)}
                className={cn(
                  "flex h-10 items-center justify-center rounded-xl text-sm font-bold transition-colors",
                  isDisabled
                    ? "cursor-not-allowed text-brand-text-light/40"
                    : isSelected
                      ? "bg-brand-purple text-white shadow-sm"
                      : cell.isToday
                        ? "border border-brand-purple bg-brand-bg-light text-brand-purple"
                        : "text-brand-text-primary hover:bg-brand-bg-light",
                )}
              >
                {cell.dayOfMonth}
              </button>
            );
          })}
        </div>
      </div>

      {selectedDates.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {selectedDates.map((dateKey) => (
            <span key={dateKey} className="inline-flex items-center gap-1 rounded-full border border-brand-border-muted bg-white px-2.5 py-1 text-xs font-bold text-brand-purple">
              {formatDayShortLabel(dateKey)}
              <button type="button" aria-label={`${formatDayLabel(dateKey)} 제거`} onClick={() => handleToggle(dateKey)} className="rounded-full p-0.5 text-brand-text-muted hover:text-brand-purple">
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="text-xs font-semibold text-brand-text-muted">달력에서 후보 날짜를 1개 이상 선택해 주세요.</p>
      )}
    </div>
  );
}
