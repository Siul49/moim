"use client";

import { cn } from "@/lib/utils";

const DEFAULT_HEATMAP_ROWS = [
  "09:00",
  "11:00",
  "13:00",
  "15:00",
  "17:00",
  "19:00",
  "21:00",
];
const DEFAULT_HEATMAP_DAYS = ["11/23 (목)", "11/24 (금)", "11/25 (토)"];
const DEFAULT_HEATMAP_COLORS = [
  ["bg-brand-purple/10", "bg-brand-purple/30", "bg-brand-purple/5"],
  ["bg-brand-purple/15", "bg-brand-purple/40", "bg-brand-purple/10"],
  ["bg-brand-purple/5", "bg-brand-purple/70", "bg-brand-purple/60"],
  [
    "bg-brand-purple/60",
    "bg-brand-purple/90 ring-2 ring-white",
    "bg-brand-purple/50",
  ],
  ["bg-brand-purple/50", "bg-brand-purple/60", "bg-brand-purple/55"],
  ["bg-brand-purple/40", "bg-brand-purple/20", "bg-brand-purple/60"],
  ["bg-brand-purple/15", "bg-brand-purple/10", "bg-brand-purple/45"],
];

export function HeatmapGrid({
  className,
  rows = DEFAULT_HEATMAP_ROWS,
  days = DEFAULT_HEATMAP_DAYS,
  colors = DEFAULT_HEATMAP_COLORS,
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
        className={cn("grid gap-2 select-none", className)}
        style={{
          gridTemplateColumns: `58px repeat(${days.length}, minmax(0, 1fr))`,
          minWidth: `${Math.max(440, days.length * 90)}px`,
        }}
      >
        <div />
        {days.map((day, index) => (
          <div
            key={day}
            className={cn(
              "pb-2 text-center text-sm font-bold flex items-center justify-center",
              index === 1 ? "text-brand-purple" : "text-brand-text-primary",
            )}
          >
            {day}
          </div>
        ))}
        {rows.map((time, rowIndex) => (
          <div key={time} className="contents">
            <div className="flex h-7 items-center justify-end pr-2 text-right text-xs font-semibold text-brand-text-light">
              {time}
            </div>
            {days.map((day, dayIndex) => {
              const tooltipText = cellTooltips?.[rowIndex]?.[dayIndex];
              return (
                <div
                  key={`${day}-${time}`}
                  className={cn(
                    "h-7 rounded-sm relative group cursor-pointer transition-all hover:scale-105 hover:shadow-sm",
                    colors[rowIndex]?.[dayIndex] ?? "bg-brand-purple/5",
                  )}
                >
                  {tooltipText && (
                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block z-50 bg-brand-text-primary text-white text-xs font-semibold py-2 px-3 rounded-lg shadow-xl whitespace-nowrap pointer-events-none transition-all duration-200 after:content-[''] after:absolute after:top-full after:left-1/2 after:-translate-x-1/2 after:border-4 after:border-transparent after:border-t-brand-text-primary">
                      {tooltipText}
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
