"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

export function CopyInviteButton({ scheduleId }: { scheduleId: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const inviteUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/schedule/${encodeURIComponent(scheduleId)}`
        : `/schedule/${encodeURIComponent(scheduleId)}`;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(inviteUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
        return;
      }
    } catch {
      // 폴백
    }

    try {
      const textarea = document.createElement("textarea");
      textarea.value = inviteUrl;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      if (ok) {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // 복사 불가 환경 무시
    }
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
