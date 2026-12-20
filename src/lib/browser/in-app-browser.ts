export type InAppBrowserApp = "kakaotalk" | "instagram" | "naver" | "line" | "facebook" | "everytime" | "other";
export type MobilePlatform = "ios" | "android" | "other";

export interface InAppBrowserInfo {
  isInApp: boolean;
  app: InAppBrowserApp | null;
  appLabel: string | null;
  platform: MobilePlatform;
  blocksGoogleOAuth: boolean;
}

const APP_PATTERNS: Array<[InAppBrowserApp, string, RegExp]> = [
  ["kakaotalk", "카카오톡", /KAKAOTALK/i],
  ["instagram", "인스타그램", /Instagram/i],
  ["naver", "네이버 앱", /NAVER\(inapp/i],
  ["line", "라인", /\bLine\//i],
  ["facebook", "페이스북", /FBAN|FBAV|FB_IAB/i],
  ["everytime", "에브리타임", /everytime/i],
];

export function detectInAppBrowser(userAgent: string): InAppBrowserInfo {
  const ua = userAgent ?? "";
  const platform: MobilePlatform = /iPhone|iPad|iPod/i.test(ua) ? "ios" : /Android/i.test(ua) ? "android" : "other";

  for (const [app, appLabel, pattern] of APP_PATTERNS) {
    if (pattern.test(ua)) return { isInApp: true, app, appLabel, platform, blocksGoogleOAuth: true };
  }

  const isAndroidWv = platform === "android" && /;\s*wv\)/i.test(ua);
  const isIosWv = platform === "ios" && /AppleWebKit/i.test(ua) && !/Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
  if (isAndroidWv || isIosWv) {
    return { isInApp: true, app: "other", appLabel: "인앱 브라우저", platform, blocksGoogleOAuth: true };
  }

  return { isInApp: false, app: null, appLabel: null, platform, blocksGoogleOAuth: false };
}

export function buildExternalBrowserUrl(currentUrl: string, info: InAppBrowserInfo): string | null {
  if (!info.isInApp) return null;
  let parsed: URL;
  try {
    parsed = new URL(currentUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  const safeHref = parsed.toString();

  if (info.app === "kakaotalk") return `kakaotalk://web/openExternal?url=${encodeURIComponent(safeHref)}`;
  if (info.platform === "android") {
    const scheme = parsed.protocol.replace(":", "");
    const stripped = safeHref.replace(/^https?:\/\//i, "");
    return `intent://${stripped}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(safeHref)};end`;
  }
  return null;
}

export const shouldWarnOAuthInApp = (
  provider: "google" | "kakao" | "apple" | "naver",
  info: InAppBrowserInfo,
) => provider === "google" && info.blocksGoogleOAuth;
