"use client";

import type { ComponentProps, ReactNode } from "react";
import { CalendarDays, CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PurpleButton({
  children,
  className,
  variant = "tintBrand",
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <Button
      variant={variant}
      className={cn("h-12 rounded-xl px-7 text-base font-semibold", className)}
      {...props}
    >
      {children}
    </Button>
  );
}

export function MoimShell({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <main
      className={cn("min-h-screen bg-white text-brand-text-primary", className)}
    >
      {children}
    </main>
  );
}

export function ProgressHeader({
  label,
  progress,
}: {
  label: string;
  progress: string;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl px-6 pt-12">
      <div className="mb-3 flex items-center justify-between text-lg font-semibold">
        <span className="text-brand-purple-light">{label}</span>
        <span className="text-brand-text-muted">{progress} 진행</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-brand-border-gray">
        <div
          className="h-full rounded-full bg-brand-purple-light"
          style={{ width: progress }}
        />
      </div>
    </div>
  );
}

export function EmptyAvatar({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-brand-bg-muted text-sm font-bold text-brand-purple">
      {children}
    </span>
  );
}

export function CalendarInfoCard() {
  return (
    <div className="rounded-[1.5rem] border border-brand-border-muted bg-brand-bg-light p-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h3 className="text-2xl font-bold">주말 독서 모임</h3>
          <p className="mt-2 text-lg text-brand-text-secondary">
            <span className="font-bold text-brand-purple">김철수</span> 님이
            호스트입니다
          </p>
        </div>
        <span className="rounded-full bg-brand-bg-muted px-5 py-2 text-brand-text-secondary">
          현재 12명 중 8명 응답 완료
        </span>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="rounded-2xl bg-white p-6 shadow-sm">
          <CalendarDays className="mb-4 h-7 w-7 text-brand-purple" />
          <p className="text-brand-text-secondary">희망 기간</p>
          <p className="mt-2 text-xl font-bold">10월 12일 ~ 10월 18일</p>
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-sm">
          <CalendarPlus className="mb-4 h-7 w-7 text-brand-purple" />
          <p className="text-brand-text-secondary">소요 시간</p>
          <p className="mt-2 text-xl font-bold">약 2시간 소요 예정</p>
        </div>
      </div>
    </div>
  );
}
