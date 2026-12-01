import { describe, test, expect, vi, beforeEach } from "vitest";

// next/headers의 cookies를 모킹
const mockCookieStore = {
  get: vi.fn(),
  set: vi.fn(),
  delete: vi.fn(),
};

vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve(mockCookieStore),
}));

import {
  buildAuthUrl,
  createGoogleOAuthState,
  exchangeCodeForTokens,
  isMatchingOAuthState,
  refreshAccessToken,
  resolveSafeGoogleOAuthOrigin,
} from "../auth";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

beforeEach(() => {
  mockFetch.mockReset();
  mockCookieStore.get.mockReset();
  mockCookieStore.set.mockReset();
  process.env.GOOGLE_CALENDAR_CLIENT_ID = "test-client-id";
  process.env.GOOGLE_CALENDAR_CLIENT_SECRET = "test-client-secret";
  process.env.NEXT_PUBLIC_BASE_URL = "http://localhost:3000";
});

describe("buildAuthUrl", () => {
  test("Google OAuth URL을 올바르게 생성한다", () => {
    const url = buildAuthUrl();

    expect(url).toContain("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url).toContain("client_id=test-client-id");
    expect(url).toContain(
      "redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fapi%2Fgoogle%2Fcallback",
    );
    expect(url).toContain("response_type=code");
    expect(url).toContain("access_type=offline");
    expect(url).toContain("prompt=consent");
  });

  test("calendar 스코프가 포함된다", () => {
    const url = buildAuthUrl();

    expect(url).toContain("calendar");
    expect(url).toContain("userinfo.email");
  });

  test("state 파라미터를 전달할 수 있다", () => {
    const url = buildAuthUrl("my-state-value");

    expect(url).toContain("state=my-state-value");
  });

  test("동적 origin 매개변수를 전달하면 redirect_uri에 적용된다", () => {
    const url = buildAuthUrl(undefined, "https://my-custom-domain.com");

    expect(url).toContain(
      "redirect_uri=https%3A%2F%2Fmy-custom-domain.com%2Fapi%2Fgoogle%2Fcallback",
    );
  });

  test("GOOGLE_CALENDAR_REDIRECT_URI 환경변수가 있으면 우선 사용한다", () => {
    process.env.GOOGLE_CALENDAR_REDIRECT_URI =
      "https://explicit-domain.com/callback";
    const url = buildAuthUrl();

    expect(url).toContain(
      "redirect_uri=https%3A%2F%2Fexplicit-domain.com%2Fcallback",
    );

    delete process.env.GOOGLE_CALENDAR_REDIRECT_URI;
  });
});

describe("exchangeCodeForTokens", () => {
  test("authorization code로 토큰을 교환한다", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          access_token: "access-123",
          refresh_token: "refresh-456",
          expires_in: 3600,
        }),
    });

    const tokens = await exchangeCodeForTokens("auth-code-789");

    expect(tokens.accessToken).toBe("access-123");
    expect(tokens.refreshToken).toBe("refresh-456");
    expect(tokens.expiresAt).toBeGreaterThan(Date.now());

    // POST 요청 검증
    const [url, options] = mockFetch.mock.calls[0];
    expect(url).toBe("https://oauth2.googleapis.com/token");
    expect(options.method).toBe("POST");
    expect(options.body.toString()).toContain("code=auth-code-789");
    expect(options.body.toString()).toContain("grant_type=authorization_code");
  });

  test("실패 시 에러를 던진다", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 400,
      text: () => Promise.resolve("invalid_grant"),
    });

    await expect(exchangeCodeForTokens("bad-code")).rejects.toThrow(
      "토큰 교환 실패",
    );
  });
});

describe("refreshAccessToken", () => {
  test("refresh token으로 새 access token을 발급받는다", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          access_token: "new-access-token",
          expires_in: 3600,
        }),
    });

    const result = await refreshAccessToken("my-refresh-token");

    expect(result.accessToken).toBe("new-access-token");
    expect(result.expiresAt).toBeGreaterThan(Date.now());

    const body = mockFetch.mock.calls[0][1].body.toString();
    expect(body).toContain("refresh_token=my-refresh-token");
    expect(body).toContain("grant_type=refresh_token");
  });

  test("실패 시 에러를 던진다", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      text: () => Promise.resolve("token_revoked"),
    });

    await expect(refreshAccessToken("revoked-token")).rejects.toThrow(
      "토큰 갱신 실패",
    );
  });
});

describe("createGoogleOAuthState / isMatchingOAuthState", () => {
  test("32자 이상의 URL-safe 랜덤 state를 생성하고 매 호출마다 다른 값을 반환한다", () => {
    const stateA = createGoogleOAuthState();
    const stateB = createGoogleOAuthState();

    expect(stateA.length).toBeGreaterThanOrEqual(32);
    expect(stateA).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(stateA).not.toBe(stateB);
  });

  test("상수 시간 state 비교는 동일 문자열만 허용하고 누락·불일치·길이 차이를 거부한다", () => {
    const state = createGoogleOAuthState();

    expect(isMatchingOAuthState(state, state)).toBe(true);
    expect(isMatchingOAuthState(state, `${state}x`)).toBe(false);
    expect(isMatchingOAuthState(state, `${state.slice(0, -1)}A`)).toBe(false);
    expect(isMatchingOAuthState(null, state)).toBe(false);
    expect(isMatchingOAuthState(state, undefined)).toBe(false);
    expect(isMatchingOAuthState("", "")).toBe(false);
  });
});

describe("resolveSafeGoogleOAuthOrigin", () => {
  test("동일 오리진, www↔apex, 설정된 envBaseUrl은 허용한다", () => {
    expect(
      resolveSafeGoogleOAuthOrigin(
        "https://moim.kr",
        "https://moim.kr",
      ),
    ).toBe("https://moim.kr");

    expect(
      resolveSafeGoogleOAuthOrigin(
        "https://www.moim.kr",
        "https://moim.kr",
      ),
    ).toBe("https://www.moim.kr");

    expect(
      resolveSafeGoogleOAuthOrigin(
        "https://moim.kr",
        "https://www.moim.kr",
      ),
    ).toBe("https://moim.kr");

    expect(
      resolveSafeGoogleOAuthOrigin(
        "https://preview.moim.kr",
        "https://moim.kr",
        "https://preview.moim.kr",
      ),
    ).toBe("https://preview.moim.kr");
  });

  test("외부 도메인, 접미사 위장, 프로토콜 다운그레이드, 경로/자격증명 주입, 잘못된 URL은 requestOrigin으로 차단 폴백한다", () => {
    const fallback = "https://moim.kr";

    expect(resolveSafeGoogleOAuthOrigin("https://evil.com", fallback)).toBe(
      fallback,
    );
    expect(
      resolveSafeGoogleOAuthOrigin("https://moim.kr.evil.com", fallback),
    ).toBe(fallback);
    expect(resolveSafeGoogleOAuthOrigin("http://www.moim.kr", fallback)).toBe(
      fallback,
    );
    expect(resolveSafeGoogleOAuthOrigin("https://moim.kr/evil", fallback)).toBe(
      fallback,
    );
    expect(
      resolveSafeGoogleOAuthOrigin("https://evil.com@moim.kr", fallback),
    ).toBe(fallback);
    expect(resolveSafeGoogleOAuthOrigin("javascript:alert(1)", fallback)).toBe(
      fallback,
    );
    expect(resolveSafeGoogleOAuthOrigin("not-a-url", fallback)).toBe(fallback);
    expect(resolveSafeGoogleOAuthOrigin("https://www.localhost", "https://localhost")).toBe(
      "https://localhost",
    );
  });
});
