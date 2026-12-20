"use client";

import { cn } from "@/lib/utils";

const DEFAULT_ROWS = ["09:00", "11:00", "13:00", "15:00", "17:00", "19:00", "21:00"];
const DEFAULT_DAYS = ["12/4 (금)", "12/5 (토)", "12/6 (일)"];
const DEFAULT_COLORS = [
  ["bg-brand-purple/10", "bg-brand-purple/30", "bg-brand-purple/5"],
  ["bg-brand-purple/15", "bg-brand-purple/40", "bg-brand-purple/10"],
  ["bg-brand-purple/5", "bg-brand-purple/70", "bg-brand-purple/60"],
  ["bg-brand-purple/60", "bg-brand-purple/90 ring-2 ring-white", "bg-brand-purple/50"],
  ["bg-brand-purple/50", "bg-brand-purple/60", "bg-brand-purple/55"],
  ["bg-brand-purple/40", "bg-brand-purple/20", "bg-brand-purple/60"],
  ["bg-brand-purple/15", "bg-brand-purple/10", "bg-brand-purple/45"],
];

export function HeatmapGrid({
  className,
  rows = DEFAULT_ROWS,
  days = DEFAULT_DAYS,
  colors = DEFAULT_COLORS,
  cellTooltips,
}: {
  className?: string;
  rows?: string[];
  days?: string[];
  colors?: string[][];
  cellTooltips?: string[][];
}) {
  return (
    <div className="overflow-x-auto scroller-style rounded-2xl border border-brand-border-muted bg-brand-bg-light p-4 pt-5 shadow-inner">
      <div
        className={cn("grid select-none gap-2", className)}
        style={{
          gridTemplateColumns: `58px repeat(${days.length}, minmax(0, 1fr))`,
          minWidth: `${Math.max(440, days.length * 90)}px`,
        }}
      >
        <div />
        {days.map((day, idx) => (
          <div key={day} className={cn("flex items-center justify-center pb-2 text-center text-sm font-bold", idx === 1 ? "text-brand-purple" : "text-brand-text-primary")}>
            {day}
          </div>
        ))}
        {rows.map((time, r) => (
          <div key={time} className="contents">
            <div className="flex h-7 items-center justify-end pr-2 text-xs font-semibold text-brand-text-light">{time}</div>
            {days.map((day, d) => {
              const tooltip = cellTooltips?.[r]?.[d];
              return (
                <div
                  key={`${day}-${time}`}
                  className={cn("group relative h-7 cursor-pointer rounded-sm transition-all hover:scale-105 hover:shadow-sm", colors[r]?.[d] ?? "bg-brand-purple/5")}
                >
                  {tooltip && (
                    <div className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-brand-text-primary px-3 py-2 text-xs font-semibold text-white shadow-xl group-hover:block">
                      {tooltip}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
