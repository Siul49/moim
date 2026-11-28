export type InAppBrowserApp =
  | "kakaotalk"
  | "instagram"
  | "naver"
  | "line"
  | "facebook"
  | "everytime"
  | "other";

export type MobilePlatform = "ios" | "android" | "other";

export interface InAppBrowserInfo {
  isInApp: boolean;
  app: InAppBrowserApp | null;
  appLabel: string | null;
  platform: MobilePlatform;
  /** Google OAuth 2.0은 보안 정책(403 disallowed_useragent)으로 웹뷰/인앱 브라우저를 차단한다. */
  blocksGoogleOAuth: boolean;
}

const APP_PATTERNS: Array<{
  app: InAppBrowserApp;
  label: string;
  pattern: RegExp;
}> = [
  { app: "kakaotalk", label: "카카오톡", pattern: /KAKAOTALK/i },
  { app: "instagram", label: "인스타그램", pattern: /Instagram/i },
  { app: "naver", label: "네이버 앱", pattern: /NAVER\(inapp/i },
  { app: "line", label: "라인", pattern: /\bLine\//i },
  { app: "facebook", label: "페이스북", pattern: /FBAN|FBAV|FB_IAB/i },
  { app: "everytime", label: "에브리타임", pattern: /everytime/i },
];

/**
 * User-Agent 문자열로부터 모바일 인앱 브라우저 여부와 OS 플랫폼을 판별한다.
 */
export function detectInAppBrowser(userAgent: string): InAppBrowserInfo {
  const ua = userAgent ?? "";
  const platform: MobilePlatform = /iPhone|iPad|iPod/i.test(ua)
    ? "ios"
    : /Android/i.test(ua)
      ? "android"
      : "other";

  for (const entry of APP_PATTERNS) {
    if (entry.pattern.test(ua)) {
      return {
        isInApp: true,
        app: entry.app,
        appLabel: entry.label,
        platform,
        blocksGoogleOAuth: true,
      };
    }
  }

  // Android 일반 WebView ("; wv)") 또는 iOS 비-Safari WebView 판별
  const isAndroidWebView = platform === "android" && /;\s*wv\)/i.test(ua);
  const isIosWebView =
    platform === "ios" &&
    /AppleWebKit/i.test(ua) &&
    !/Safari/i.test(ua) &&
    !/CriOS|FxiOS|EdgiOS/i.test(ua);

  if (isAndroidWebView || isIosWebView) {
    return {
      isInApp: true,
      app: "other",
      appLabel: "인앱 브라우저",
      platform,
      blocksGoogleOAuth: true,
    };
  }

  return {
    isInApp: false,
    app: null,
    appLabel: null,
    platform,
    blocksGoogleOAuth: false,
  };
}

/**
 * 인앱 브라우저에서 외부 기본 브라우저(Chrome / Safari)로 현재 페이지를 여는 딥링크를 생성한다.
 * - 카카오톡(iOS/Android): 공식 kakaotalk://web/openExternal 스킴
 * - Android 기타 인앱 브라우저: Chrome intent:// 스킴 (+ fallback URL)
 * - iOS 기타 인앱 브라우저: 외부 강제 스킴이 제한되므로 null 반환 (수동 복사/Safari 안내)
 */
export function buildExternalBrowserUrl(
  currentUrl: string,
  info: InAppBrowserInfo,
): string | null {
  if (!info.isInApp) return null;

  let parsed: URL;
  try {
    parsed = new URL(currentUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  const safeHref = parsed.toString();

  if (info.app === "kakaotalk") {
    return `kakaotalk://web/openExternal?url=${encodeURIComponent(safeHref)}`;
  }

  if (info.platform === "android") {
    const scheme = parsed.protocol.replace(":", "");
    const stripped = safeHref.replace(/^https?:\/\//i, "");
    return `intent://${stripped}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(safeHref)};end`;
  }

  return null;
}

/**
 * 특정 OAuth 제공자가 현재 인앱 브라우저에서 차단되는지 여부를 반환한다.
 * 카카오톡 내부에서 '카카오 로그인'은 정상 동작하므로 Google OAuth만 정밀하게 차단 안내한다.
 */
export function shouldWarnOAuthInApp(
  provider: "google" | "kakao" | "apple" | "naver",
  info: InAppBrowserInfo,
): boolean {
  return provider === "google" && info.blocksGoogleOAuth;
}
