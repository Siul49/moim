import { describe, expect, test } from "vitest";
import {
  buildExternalBrowserUrl,
  detectInAppBrowser,
  shouldWarnOAuthInApp,
} from "../in-app-browser";

describe("detectInAppBrowser", () => {
  test("카카오톡 iOS/Android 인앱 브라우저를 정확히 판별한다", () => {
    const iosKakao = detectInAppBrowser(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.7.0",
    );
    expect(iosKakao).toEqual({
      isInApp: true,
      app: "kakaotalk",
      appLabel: "카카오톡",
      platform: "ios",
      blocksGoogleOAuth: true,
    });

    const androidKakao = detectInAppBrowser(
      "Mozilla/5.0 (Linux; Android 14; SM-S928N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 KAKAOTALK/10.7.0",
    );
    expect(androidKakao.isInApp).toBe(true);
    expect(androidKakao.app).toBe("kakaotalk");
    expect(androidKakao.platform).toBe("android");
  });

  test("인스타그램·네이버·라인·Android WebView를 감지한다", () => {
    expect(
      detectInAppBrowser(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 330.0.0",
      ).app,
    ).toBe("instagram");

    expect(
      detectInAppBrowser(
        "Mozilla/5.0 (Linux; Android 14; SM-S928N) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36 NAVER(inapp; search; 1000; 12.6.0)",
      ).app,
    ).toBe("naver");

    expect(
      detectInAppBrowser(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36",
      ),
    ).toMatchObject({ isInApp: true, app: "other", platform: "android" });
  });

  test("일반 Chrome·Safari 데스크톱/모바일 브라우저는 인앱으로 오탐지하지 않는다", () => {
    const mobileSafari = detectInAppBrowser(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
    );
    expect(mobileSafari.isInApp).toBe(false);
    expect(mobileSafari.blocksGoogleOAuth).toBe(false);

    const desktopChrome = detectInAppBrowser(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    );
    expect(desktopChrome.isInApp).toBe(false);
  });
});

describe("buildExternalBrowserUrl", () => {
  test("카카오톡은 iOS/Android 모두 kakaotalk://web/openExternal 스킴을 생성한다", () => {
    const info = detectInAppBrowser("iPhone KAKAOTALK 10.7.0");
    expect(
      buildExternalBrowserUrl("https://moim.kr/login?next=/dashboard", info),
    ).toBe(
      "kakaotalk://web/openExternal?url=https%3A%2F%2Fmoim.kr%2Flogin%3Fnext%3D%2Fdashboard",
    );
  });

  test("Android 기타 인앱 브라우저는 Chrome intent:// 스킴을 생성한다", () => {
    const info = detectInAppBrowser("Android 14 Instagram 330.0");
    const url = buildExternalBrowserUrl("https://moim.kr/calendar/connect", info);
    expect(url).toContain("intent://moim.kr/calendar/connect#Intent;");
    expect(url).toContain("scheme=https;package=com.android.chrome;");
    expect(url).toContain("S.browser_fallback_url=");
  });

  test("iOS 기타 인앱 브라우저나 비-HTTP URL은 안전하게 null을 반환한다", () => {
    const iosInstagram = detectInAppBrowser("iPhone Instagram 330.0");
    expect(
      buildExternalBrowserUrl("https://moim.kr/login", iosInstagram),
    ).toBeNull();

    const kakao = detectInAppBrowser("iPhone KAKAOTALK");
    expect(buildExternalBrowserUrl("javascript:alert(1)", kakao)).toBeNull();
  });
});

describe("shouldWarnOAuthInApp", () => {
  test("인앱 브라우저에서는 Google OAuth만 경고하고 카카오 로그인은 허용한다", () => {
    const kakao = detectInAppBrowser("iPhone KAKAOTALK");
    expect(shouldWarnOAuthInApp("google", kakao)).toBe(true);
    expect(shouldWarnOAuthInApp("kakao", kakao)).toBe(false);
    expect(shouldWarnOAuthInApp("apple", kakao)).toBe(false);
  });
});
