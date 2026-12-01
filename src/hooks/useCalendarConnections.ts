"use client";

import { useCallback, useEffect, useState } from "react";

export interface CalendarConnectionStatus {
  googleConnected: boolean;
  googleEmail: string;
  icloudConnected: boolean;
  icloudAppleId: string;
}

export interface CalendarActionResult {
  ok: boolean;
  error?: string;
}

/**
 * Google / iCloud 캘린더 연동 상태 조회, iCloud 연결, 연동 해제 액션을 제공하는 공용 훅.
 * `/calendar/connect`와 `/dashboard/settings`가 동일한 쿠키 기반 API 계약을 공유한다.
 */
export function useCalendarConnections(options?: { autoLoad?: boolean }) {
  const autoLoad = options?.autoLoad ?? true;

  const [googleConnected, setGoogleConnected] = useState(false);
  const [googleEmail, setGoogleEmail] = useState("");
  const [icloudConnected, setIcloudConnected] = useState(false);
  const [icloudAppleId, setIcloudAppleId] = useState("");
  const [isStatusLoading, setIsStatusLoading] = useState(autoLoad);

  const refreshStatus =
    useCallback(async (): Promise<CalendarConnectionStatus | null> => {
      setIsStatusLoading(true);
      try {
        const response = await fetch("/api/calendar/status");
        if (!response.ok) {
          return null;
        }
        const data = await response.json();
        const nextStatus: CalendarConnectionStatus = {
          googleConnected: Boolean(data.googleConnected),
          googleEmail: data.googleEmail ?? "",
          icloudConnected: Boolean(data.icloudConnected),
          icloudAppleId: data.icloudAppleId ?? "",
        };
        setGoogleConnected(nextStatus.googleConnected);
        setGoogleEmail(nextStatus.googleEmail);
        setIcloudConnected(nextStatus.icloudConnected);
        setIcloudAppleId(nextStatus.icloudAppleId);
        return nextStatus;
      } catch (err) {
        console.error("연동 상태 조회 실패:", err);
        return null;
      } finally {
        setIsStatusLoading(false);
      }
    }, []);

  useEffect(() => {
    if (!autoLoad) return;
    void refreshStatus();
  }, [autoLoad, refreshStatus]);

  const connectIcloud = useCallback(
    async ({
      appleId,
      appPassword,
    }: {
      appleId: string;
      appPassword: string;
    }): Promise<CalendarActionResult> => {
      try {
        const response = await fetch("/api/icloud/connect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ appleId, appPassword }),
        });
        const result = await response.json();
        if (!response.ok) {
          return {
            ok: false,
            error: result.error ?? "iCloud 연결에 실패했습니다.",
          };
        }

        setIcloudConnected(true);
        setIcloudAppleId(appleId);
        await refreshStatus();
        return { ok: true };
      } catch (caught) {
        return {
          ok: false,
          error:
            caught instanceof Error ? caught.message : "요청에 실패했습니다.",
        };
      }
    },
    [refreshStatus],
  );

  const disconnectGoogle = useCallback(async (): Promise<CalendarActionResult> => {
    try {
      const response = await fetch("/api/google/disconnect", {
        method: "POST",
      });
      if (!response.ok) {
        const result = await response.json();
        return {
          ok: false,
          error: result.error ?? "연동 해제에 실패했습니다.",
        };
      }
      setGoogleConnected(false);
      setGoogleEmail("");
      return { ok: true };
    } catch (caught) {
      return {
        ok: false,
        error:
          caught instanceof Error ? caught.message : "요청에 실패했습니다.",
      };
    }
  }, []);

  const disconnectIcloud = useCallback(async (): Promise<CalendarActionResult> => {
    try {
      const response = await fetch("/api/icloud/disconnect", {
        method: "POST",
      });
      if (!response.ok) {
        const result = await response.json();
        return {
          ok: false,
          error: result.error ?? "연동 해제에 실패했습니다.",
        };
      }
      setIcloudConnected(false);
      setIcloudAppleId("");
      return { ok: true };
    } catch (caught) {
      return {
        ok: false,
        error:
          caught instanceof Error ? caught.message : "요청에 실패했습니다.",
      };
    }
  }, []);

  return {
    googleConnected,
    googleEmail,
    icloudConnected,
    icloudAppleId,
    isStatusLoading,
    refreshStatus,
    connectIcloud,
    disconnectGoogle,
    disconnectIcloud,
  };
}
