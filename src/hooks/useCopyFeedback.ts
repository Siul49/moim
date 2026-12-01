"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { copyTextToClipboard } from "@/lib/browser/clipboard";

/**
 * 텍스트를 클립보드에 복사하고 일정 시간(`resetMs`) 동안 `copied = true` 상태를 유지하는 공용 훅.
 * 언마운트나 연속 호출 시 이전 타이머를 안전하게 정리한다.
 */
export function useCopyFeedback(resetMs = 1800) {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetMsRef = useRef(resetMs);

  useEffect(() => {
    resetMsRef.current = resetMs;
  }, [resetMs]);

  const copy = useCallback(async (value: string) => {
    const ok = await copyTextToClipboard(value);
    if (ok) {
      setCopied(true);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(
        () => setCopied(false),
        resetMsRef.current,
      );
    }
    return ok;
  }, []);

  useEffect(
    () => () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    },
    [],
  );

  return { copied, copy };
}
