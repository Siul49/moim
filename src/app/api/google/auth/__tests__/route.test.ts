// @vitest-environment node
import { beforeEach, describe, expect, test } from "vitest";
import {
  GOOGLE_OAUTH_ORIGIN_COOKIE,
  GOOGLE_OAUTH_STATE_COOKIE,
} from "@/lib/google/auth";
import { GET } from "../route";

describe("GET /api/google/auth", () => {
  beforeEach(() => {
    process.env.GOOGLE_CALENDAR_CLIENT_ID = "test-google-client-id";
    delete process.env.GOOGLE_CALENDAR_REDIRECT_URI;
  });

  test("암호학적 state와 origin HttpOnly/SameSite=Lax 쿠키를 설정하고 Google OAuth URL로 리다이렉트한다", async () => {
    const res = await GET(new Request("https://app.moim.kr/api/google/auth"));

    expect(res.status).toBe(307);
    const location = res.headers.get("location");
    expect(location).toBeTruthy();

    const redirectUrl = new URL(location!);
    expect(redirectUrl.origin).toBe("https://accounts.google.com");
    const queryState = redirectUrl.searchParams.get("state");
    expect(queryState).toBeTruthy();
    expect(queryState!.length).toBeGreaterThanOrEqual(32);

    const stateCookie = res.cookies.get(GOOGLE_OAUTH_STATE_COOKIE);
    expect(stateCookie?.value).toBe(queryState);
    expect(stateCookie?.httpOnly).toBe(true);
    expect(stateCookie?.sameSite).toBe("lax");

    const originCookie = res.cookies.get(GOOGLE_OAUTH_ORIGIN_COOKIE);
    expect(originCookie?.value).toBe("https://app.moim.kr");
    expect(originCookie?.httpOnly).toBe(true);
    expect(originCookie?.sameSite).toBe("lax");
  });
});
