import * as fc from "fast-check";
import { afterEach, describe, expect, test, vi } from "vitest";
import { copyTextToClipboard } from "../clipboard";
import { buildExternalBrowserUrl, detectInAppBrowser, shouldWarnOAuthInApp } from "../in-app-browser";

describe("Browser & Clipboard Properties (Historical Bug #7)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("버그 #7: copyTextToClipboard는 모든 Clipboard API/execCommand 조합에서 무예외로 정확한 성공 여부 반환", async () => {
    const scenarios = [
      { api: "resolve", exec: "true", expected: true },
      { api: "reject", exec: "true", expected: true },
      { api: "reject", exec: "false", expected: false },
      { api: "missing", exec: "true", expected: true },
      { api: "missing", exec: "throw", expected: false },
    ] as const;

    for (const s of scenarios) {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value:
          s.api === "missing"
            ? undefined
            : {
                writeText:
                  s.api === "resolve"
                    ? vi.fn().mockResolvedValue(undefined)
                    : vi.fn().mockRejectedValue(new Error("denied")),
              },
      });
      document.execCommand =
        s.exec === "throw"
          ? vi.fn(() => { throw new Error("blocked"); })
          : vi.fn(() => s.exec === "true");

      expect(await copyTextToClipboard("https://moim.app/schedule/abc")).toBe(s.expected);
    }
  });

  test("인앱 브라우저 판별 및 딥링크 생성: 비-HTTP 스킴 차단 및 URL 무결성", () => {
    const kakaoIos = detectInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) KAKAOTALK 10.4.0");
    expect(kakaoIos.isInApp).toBe(true);
    expect(kakaoIos.app).toBe("kakaotalk");
    expect(shouldWarnOAuthInApp("google", kakaoIos)).toBe(true);
    expect(shouldWarnOAuthInApp("kakao", kakaoIos)).toBe(false);

    fc.assert(
      fc.property(fc.webUrl(), (url) => {
        const kakaoDeep = buildExternalBrowserUrl(url, kakaoIos);
        expect(kakaoDeep).toMatch(/^kakaotalk:\/\/web\/openExternal\?url=/);
        const androidInfo = detectInAppBrowser("Mozilla/5.0 (Linux; Android 14; wv) Instagram");
        const androidDeep = buildExternalBrowserUrl(url, androidInfo);
        expect(androidDeep).toMatch(/^intent:\/\/.+#Intent;scheme=https?;package=com\.android\.chrome;/);
      }),
      { numRuns: 100 },
    );

    expect(buildExternalBrowserUrl("javascript:alert(1)", kakaoIos)).toBeNull();
    expect(buildExternalBrowserUrl("data:text/html,hi", kakaoIos)).toBeNull();
  });
});
