"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, ExternalLink } from "lucide-react";
import {
  buildExternalBrowserUrl,
  detectInAppBrowser,
  type InAppBrowserInfo,
} from "@/lib/browser/in-app-browser";
import { cn } from "@/lib/utils";

const INITIAL_INFO: InAppBrowserInfo = {
  isInApp: false,
  app: null,
  appLabel: null,
  platform: "other",
  blocksGoogleOAuth: false,
};

/**
 * 현재 브라우저가 카카오톡·SNS 인앱 브라우저인지 클라이언트 마운트 후 감지한다.
 * SSR/하이드레이션 불일치를 방지하기 위해 초기 상태는 일반 브라우저로 고정한다.
 */
export function useInAppBrowserInfo(): InAppBrowserInfo {
  const [info, setInfo] = useState<InAppBrowserInfo>(INITIAL_INFO);

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setInfo(detectInAppBrowser(navigator.userAgent));
    }
  }, []);

  return info;
}

interface InAppBrowserBannerProps {
  /** 안내 맥락 문구 (예: "Google 로그인", "Google 캘린더 연동") */
  featureLabel?: string;
  /** 사용자가 차단된 버튼을 눌러 강조 표시해야 할 때 true */
  highlighted?: boolean;
  /** 테스트·외부 주입용 오버라이드 */
  browserInfo?: InAppBrowserInfo;
  className?: string;
}

/**
 * 카카오톡·인스타그램·네이버 등 인앱 브라우저에서 Google OAuth가 차단되는 문제를
 * 사전에 안내하고, 원클릭 외부 브라우저(Chrome/Safari) 전환 및 링크 복사를 제공한다.
 */
export function InAppBrowserBanner({
  featureLabel = "Google 로그인·캘린더 연동",
  highlighted = false,
  browserInfo,
  className,
}: InAppBrowserBannerProps) {
  const detected = useInAppBrowserInfo();
  const info = browserInfo ?? detected;
  const [copied, setCopied] = useState(false);

  if (!info.isInApp) {
    return null;
  }

  const currentUrl =
    typeof window !== "undefined" ? window.location.href : "";
  const externalUrl = currentUrl
    ? buildExternalBrowserUrl(currentUrl, info)
    : null;
  const externalTargetLabel =
    info.platform === "ios"
      ? "Safari로 열기"
      : info.platform === "android"
        ? "Chrome으로 열기"
        : "외부 브라우저로 열기";

  const handleOpenExternal = () => {
    if (!externalUrl || typeof window === "undefined") return;
    window.location.href = externalUrl;
  };

  const handleCopyLink = async () => {
    if (!currentUrl) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(currentUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        return;
      }
    } catch {
      // 폴백 시도
    }
    try {
      const textarea = document.createElement("textarea");
      textarea.value = currentUrl;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      if (ok) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // 복사 불가 환경 무시
    }
  };

  return (
    <div
      role="status"
      data-testid="inapp-browser-banner"
      className={cn(
        "rounded-2xl border p-4 text-left transition-all",
        highlighted
          ? "border-amber-400 bg-amber-50 shadow-md ring-2 ring-amber-300/60"
          : "border-amber-200 bg-amber-50/80 shadow-sm",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold text-amber-950">
            {info.appLabel ?? "인앱 브라우저"}에서는 {featureLabel}이 제한됩니다
          </p>
          <p className="mt-1 text-xs font-medium leading-relaxed text-amber-900/90">
            Google 보안 정책으로 인앱 브라우저 인증이 차단됩니다.{" "}
            {externalUrl
              ? "아래 버튼으로 기본 브라우저에서 열면 바로 이용할 수 있어요."
              : "우측 메뉴에서 'Safari/기본 브라우저로 열기'를 선택하거나 링크를 복사해 열어주세요."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {externalUrl ? (
              <button
                type="button"
                data-testid="open-external-browser-btn"
                onClick={handleOpenExternal}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs font-bold text-white shadow-sm hover:bg-amber-700 transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {externalTargetLabel}
              </button>
            ) : null}
            <button
              type="button"
              data-testid="copy-inapp-url-btn"
              onClick={handleCopyLink}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3.5 text-xs font-bold text-amber-950 hover:bg-amber-100/60 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-green-600" />
                  링크 복사됨
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  현재 링크 복사
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
