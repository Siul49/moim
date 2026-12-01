// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  GOOGLE_OAUTH_ORIGIN_COOKIE,
  GOOGLE_OAUTH_STATE_COOKIE,
} from "@/lib/google/auth";

const exchangeCodeForTokensMock = vi.fn();
const getUserEmailMock = vi.fn();
const saveTokensToCookieMock = vi.fn();

vi.mock("@/lib/google/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/google/auth")>(
    "@/lib/google/auth",
  );
  return {
    ...actual,
    exchangeCodeForTokens: (...args: unknown[]) =>
      exchangeCodeForTokensMock(...args),
    getUserEmail: (...args: unknown[]) => getUserEmailMock(...args),
    saveTokensToCookie: (...args: unknown[]) => saveTokensToCookieMock(...args),
  };
});

import { GET } from "../route";

describe("GET /api/google/callback", () => {
  beforeEach(() => {
    exchangeCodeForTokensMock.mockReset();
    getUserEmailMock.mockReset();
    saveTokensToCookieMock.mockReset();
    process.env.NEXT_PUBLIC_BASE_URL = "http://localhost:4000";
  });

  test("OAuth 거부(error 파라미터) 시 400을 반환하고 임시 쿠키를 만료시킨다", async () => {
    const req = new NextRequest(
      "http://localhost:4000/api/google/callback?error=access_denied",
    );
    const res = await GET(req);

    expect(res.status).toBe(400);
    expect(res.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.maxAge).toBe(0);
    expect(res.cookies.get(GOOGLE_OAUTH_ORIGIN_COOKIE)?.maxAge).toBe(0);
    expect(exchangeCodeForTokensMock).not.toHaveBeenCalled();
  });

  test("code 또는 state 쿼리가 누락되면 400을 반환하고 토큰 교환을 수행하지 않는다", async () => {
    const reqMissingState = new NextRequest(
      "http://localhost:4000/api/google/callback?code=auth-code-1",
    );
    const resMissingState = await GET(reqMissingState);
    expect(resMissingState.status).toBe(400);
    expect(resMissingState.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.maxAge).toBe(0);
    expect(exchangeCodeForTokensMock).not.toHaveBeenCalled();

    const reqMissingCode = new NextRequest(
      "http://localhost:4000/api/google/callback?state=state-123",
    );
    const resMissingCode = await GET(reqMissingCode);
    expect(resMissingCode.status).toBe(400);
    expect(exchangeCodeForTokensMock).not.toHaveBeenCalled();
  });

  test("state 쿠키가 없거나 쿼리 state와 일치하지 않으면 400을 반환하고 토큰 교환을 차단한다", async () => {
    const reqNoCookie = new NextRequest(
      "http://localhost:4000/api/google/callback?code=auth-code-1&state=forged-state",
    );
    const resNoCookie = await GET(reqNoCookie);
    expect(resNoCookie.status).toBe(400);
    expect(exchangeCodeForTokensMock).not.toHaveBeenCalled();

    const reqMismatch = new NextRequest(
      "http://localhost:4000/api/google/callback?code=auth-code-1&state=wrong-state",
      {
        headers: {
          cookie: `${GOOGLE_OAUTH_STATE_COOKIE}=expected-state; ${GOOGLE_OAUTH_ORIGIN_COOKIE}=http://localhost:4000`,
        },
      },
    );
    const resMismatch = await GET(reqMismatch);
    expect(resMismatch.status).toBe(400);
    expect(resMismatch.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.maxAge).toBe(0);
    expect(resMismatch.cookies.get(GOOGLE_OAUTH_ORIGIN_COOKIE)?.maxAge).toBe(0);
    expect(exchangeCodeForTokensMock).not.toHaveBeenCalled();
  });

  test("유효한 state와 정상 origin이면 토큰을 교환·저장하고 캘린더 연결 페이지로 리다이렉트한다", async () => {
    exchangeCodeForTokensMock.mockResolvedValue({
      accessToken: "acc-1",
      refreshToken: "ref-1",
      expiresAt: Date.now() + 3600_000,
    });
    getUserEmailMock.mockResolvedValue("user@gmail.com");
    saveTokensToCookieMock.mockResolvedValue(undefined);

    const req = new NextRequest(
      "http://localhost:4000/api/google/callback?code=auth-code-1&state=valid-state-xyz",
      {
        headers: {
          cookie: `${GOOGLE_OAUTH_STATE_COOKIE}=valid-state-xyz; ${GOOGLE_OAUTH_ORIGIN_COOKIE}=http://localhost:4000`,
        },
      },
    );
    const res = await GET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:4000/calendar/connect?connected=google&email=user%40gmail.com",
    );
    expect(exchangeCodeForTokensMock).toHaveBeenCalledWith(
      "auth-code-1",
      "http://localhost:4000",
    );
    expect(saveTokensToCookieMock).toHaveBeenCalledTimes(1);
    expect(res.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.maxAge).toBe(0);
    expect(res.cookies.get(GOOGLE_OAUTH_ORIGIN_COOKIE)?.maxAge).toBe(0);
  });

  test("google_oauth_origin 쿠키가 외부 도메인으로 위조되면 요청 origin으로 안전하게 차단 폴백한다", async () => {
    exchangeCodeForTokensMock.mockResolvedValue({
      accessToken: "acc-1",
      refreshToken: "ref-1",
      expiresAt: Date.now() + 3600_000,
    });
    getUserEmailMock.mockResolvedValue("user@gmail.com");
    saveTokensToCookieMock.mockResolvedValue(undefined);

    const req = new NextRequest(
      "http://localhost:4000/api/google/callback?code=auth-code-1&state=valid-state-xyz",
      {
        headers: {
          cookie: `${GOOGLE_OAUTH_STATE_COOKIE}=valid-state-xyz; ${GOOGLE_OAUTH_ORIGIN_COOKIE}=https://evil.com`,
        },
      },
    );
    const res = await GET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:4000/calendar/connect?connected=google&email=user%40gmail.com",
    );
    expect(exchangeCodeForTokensMock).toHaveBeenCalledWith(
      "auth-code-1",
      "http://localhost:4000",
    );
  });

  test("www↔apex 오리진 드리프트 시 savedOrigin을 유지해 redirect_uri를 일치시킨다", async () => {
    exchangeCodeForTokensMock.mockResolvedValue({
      accessToken: "acc-1",
      refreshToken: "ref-1",
      expiresAt: Date.now() + 3600_000,
    });
    getUserEmailMock.mockResolvedValue("user@gmail.com");
    saveTokensToCookieMock.mockResolvedValue(undefined);

    const req = new NextRequest(
      "https://moim.kr/api/google/callback?code=auth-code-1&state=valid-state-xyz",
      {
        headers: {
          cookie: `${GOOGLE_OAUTH_STATE_COOKIE}=valid-state-xyz; ${GOOGLE_OAUTH_ORIGIN_COOKIE}=https://www.moim.kr`,
        },
      },
    );
    const res = await GET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "https://www.moim.kr/calendar/connect?connected=google&email=user%40gmail.com",
    );
    expect(exchangeCodeForTokensMock).toHaveBeenCalledWith(
      "auth-code-1",
      "https://www.moim.kr",
    );
  });
});
