"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, ExternalLink } from "lucide-react";
import { useCopyFeedback } from "@/hooks/useCopyFeedback";
import { buildExternalBrowserUrl, detectInAppBrowser, type InAppBrowserInfo } from "@/lib/browser/in-app-browser";
import { cn } from "@/lib/utils";

const INITIAL_INFO: InAppBrowserInfo = {
  isInApp: false,
  app: null,
  appLabel: null,
  platform: "other",
  blocksGoogleOAuth: false,
};

export function useInAppBrowserInfo(): InAppBrowserInfo {
  const [info, setInfo] = useState<InAppBrowserInfo>(INITIAL_INFO);
  useEffect(() => {
    if (typeof navigator !== "undefined") setInfo(detectInAppBrowser(navigator.userAgent));
  }, []);
  return info;
}

export function InAppBrowserBanner({
  featureLabel = "Google 로그인",
  highlighted = false,
  browserInfo,
  className,
}: {
  featureLabel?: string;
  highlighted?: boolean;
  browserInfo?: InAppBrowserInfo;
  className?: string;
}) {
  const detected = useInAppBrowserInfo();
  const info = browserInfo ?? detected;
  const { copied, copy } = useCopyFeedback(2000);
  const [currentUrl, setCurrentUrl] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") setCurrentUrl(window.location.href);
  }, []);

  if (!info.isInApp) return null;
  const externalUrl = currentUrl ? buildExternalBrowserUrl(currentUrl, info) : null;

  return (
    <div
      role="status"
      data-testid="inapp-browser-banner"
      className={cn(
        "rounded-2xl border p-4 text-left transition-all",
        highlighted ? "border-amber-400 bg-amber-50 ring-2 ring-amber-300/60" : "border-amber-200 bg-amber-50/80",
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm font-extrabold text-amber-900">
            {info.appLabel ?? "인앱 브라우저"}에서는 {featureLabel}이 제한됩니다
          </p>
          <p className="text-xs font-medium leading-relaxed text-amber-800">
            {info.platform === "ios"
              ? "우측 하단 또는 상단의 공유/메뉴 버튼에서 'Safari로 열기'를 누르거나 링크를 복사해 기본 브라우저로 열어 주세요."
              : "아래 버튼으로 기본 브라우저(Chrome)에서 열면 정상적으로 이용할 수 있습니다."}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {externalUrl && (
              <a
                href={externalUrl}
                data-testid="open-external-browser-btn"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs font-bold text-white hover:bg-amber-700 no-underline"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {info.platform === "ios" ? "Safari로 열기" : "기본 브라우저로 열기"}
              </a>
            )}
            <button
              type="button"
              data-testid="copy-inapp-url-btn"
              onClick={() => currentUrl && copy(currentUrl)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "링크 복사됨" : "현재 링크 복사"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
