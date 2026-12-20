"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Trash2 } from "lucide-react";
import { useCopyFeedback } from "@/hooks/useCopyFeedback";
import { cn } from "@/lib/utils";

export function MeetingCardActions({ scheduleId, isHost }: { scheduleId: string; isHost: boolean }) {
  const router = useRouter();
  const { copied, copy } = useCopyFeedback(1800);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleCopy = () => {
    const path = `/schedule/${encodeURIComponent(scheduleId)}`;
    return copy(typeof window !== "undefined" ? `${window.location.origin}${path}` : path);
  };

  async function handleDelete() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/schedules/${scheduleId}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || data.message || "삭제에 실패했습니다.");
      }
      router.refresh();
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "삭제에 실패했습니다.");
      setDeleting(false);
      setConfirming(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={copied ? "초대 링크 복사됨" : "초대 링크 복사"}
        className={cn(
          "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold shadow-sm transition-all",
          copied
            ? "border-[#bce8ce] bg-[#e7f8ee] text-[#1f9254]"
            : "border-brand-border-gray bg-white text-brand-purple hover:border-brand-purple hover:bg-brand-bg-light",
        )}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? "복사됨" : "링크 복사"}
      </button>

      {isHost &&
        (confirming ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="inline-flex h-9 items-center justify-center rounded-xl bg-red-500 px-3 text-xs font-bold text-white hover:bg-red-600 disabled:opacity-50"
            >
              {deleting ? "삭제 중" : "삭제"}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={deleting}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-brand-border-gray bg-white px-3 text-xs font-bold text-brand-text-secondary hover:bg-brand-bg-light"
            >
              취소
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label="모임 삭제"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brand-border-gray bg-white text-brand-text-muted shadow-sm hover:border-red-300 hover:text-red-500"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        ))}
    </>
  );
}
