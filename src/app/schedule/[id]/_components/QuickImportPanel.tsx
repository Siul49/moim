"use client";

import type { FormEvent } from "react";
import Link from "next/link";
import { FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";

export function QuickImportPanel({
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

export function InviteMetric({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl bg-brand-bg-light p-4">
      <p className="text-sm font-bold text-brand-text-muted">{label}</p>
      <p className="mt-1 text-xl font-extrabold text-brand-text-primary">
        {value}
      </p>
    </div>
  );
}
