"use client";

import { Check, Copy } from "lucide-react";
import { useCopyFeedback } from "@/hooks/useCopyFeedback";
import { cn } from "@/lib/utils";

export function CopyInviteButton({ scheduleId }: { scheduleId: string }) {
  const { copied, copy } = useCopyFeedback(1800);

  async function handleCopy() {
    const inviteUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/schedule/${encodeURIComponent(scheduleId)}`
        : `/schedule/${encodeURIComponent(scheduleId)}`;

    await copy(inviteUrl);
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={copied ? "초대 링크 복사됨" : "초대 링크 복사"}
      className={cn(
        "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-all shadow-sm",
        copied
          ? "border-[#bce8ce] bg-[#e7f8ee] text-[#1f9254]"
          : "border-brand-border-gray bg-white text-brand-purple hover:border-brand-purple hover:bg-brand-bg-light",
      )}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5" />
          복사됨
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" />
          링크 복사
        </>
      )}
    </button>
  );
}
