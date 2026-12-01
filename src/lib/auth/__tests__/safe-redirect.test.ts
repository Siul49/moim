import { describe, expect, test } from "vitest";
import {
  readSafeRedirectFromSearch,
  resolveSafeRedirectPath,
} from "../safe-redirect";

describe("resolveSafeRedirectPath", () => {
  test("유효한 내부 경로(쿼리 포함)를 그대로 허용한다", () => {
    expect(resolveSafeRedirectPath("/schedule/create")).toBe("/schedule/create");
    expect(resolveSafeRedirectPath("/schedule/abc123?participate=1")).toBe(
      "/schedule/abc123?participate=1",
    );
  });

  test("외부 URL·프로토콜 상대 URL·로그인 루프는 fallback(/dashboard)으로 차단한다", () => {
    expect(resolveSafeRedirectPath("https://evil.com")).toBe("/dashboard");
    expect(resolveSafeRedirectPath("//evil.com/phish")).toBe("/dashboard");
    expect(resolveSafeRedirectPath("/\\evil.com")).toBe("/dashboard");
    expect(resolveSafeRedirectPath("javascript:alert(1)")).toBe("/dashboard");
    expect(resolveSafeRedirectPath("/login")).toBe("/dashboard");
    expect(resolveSafeRedirectPath("/signup?redirect=/dashboard")).toBe(
      "/dashboard",
    );
    expect(resolveSafeRedirectPath(null)).toBe("/dashboard");
  });
});

describe("readSafeRedirectFromSearch", () => {
  test("next 파라미터를 최우선으로, 없으면 redirect 파라미터를 읽는다", () => {
    expect(readSafeRedirectFromSearch("?next=/calendar/connect")).toBe(
      "/calendar/connect",
    );
    expect(readSafeRedirectFromSearch("?redirect=/schedule/create")).toBe(
      "/schedule/create",
    );
    expect(
      readSafeRedirectFromSearch("?next=/dashboard/meetings&redirect=/dashboard"),
    ).toBe("/dashboard/meetings");
    expect(readSafeRedirectFromSearch("")).toBe("/dashboard");
  });
});
