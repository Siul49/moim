import { beforeEach, describe, expect, test } from "vitest";
import {
  buildRateLimitHeaders,
  checkRateLimit,
  extractClientIp,
  resetRateLimitStore,
} from "../rate-limit";

describe("rate-limit", () => {
  beforeEach(() => {
    resetRateLimitStore();
  });

  test("허용 횟수 이내 요청을 통과시키고 초과 시 차단한다", () => {
    const policy = { id: "test:create", limit: 2, windowMs: 60_000 };
    const start = 1_700_000_000_000;

    const first = checkRateLimit(policy, "1.2.3.4", start);
    const second = checkRateLimit(policy, "1.2.3.4", start + 100);
    const third = checkRateLimit(policy, "1.2.3.4", start + 200);

    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);
    expect(third.allowed).toBe(false);
    expect(third.remaining).toBe(0);
    expect(third.retryAfterSeconds).toBeGreaterThanOrEqual(59);
  });

  test("윈도우가 만료되면 카운트가 초기화된다", () => {
    const policy = { id: "test:window", limit: 1, windowMs: 10_000 };
    const start = 1_700_000_000_000;

    expect(checkRateLimit(policy, "5.6.7.8", start).allowed).toBe(true);
    expect(checkRateLimit(policy, "5.6.7.8", start + 5_000).allowed).toBe(
      false,
    );
    expect(checkRateLimit(policy, "5.6.7.8", start + 10_001).allowed).toBe(
      true,
    );
  });

  test("정책 ID와 클라이언트 IP가 다르면 버킷이 격리된다", () => {
    const policyA = { id: "test:a", limit: 1, windowMs: 60_000 };
    const policyB = { id: "test:b", limit: 1, windowMs: 60_000 };
    const now = 1_700_000_000_000;

    expect(checkRateLimit(policyA, "10.0.0.1", now).allowed).toBe(true);
    expect(checkRateLimit(policyA, "10.0.0.1", now).allowed).toBe(false);
    expect(checkRateLimit(policyA, "10.0.0.2", now).allowed).toBe(true);
    expect(checkRateLimit(policyB, "10.0.0.1", now).allowed).toBe(true);
  });

  test("x-forwarded-for 첫 번째 IP와 x-real-ip, 폴백 anonymous를 추출한다", () => {
    const forwardedReq = {
      headers: new Headers({
        "x-forwarded-for": "203.0.113.10, 10.0.0.1",
        "x-real-ip": "198.51.100.2",
      }),
    };
    const realIpReq = {
      headers: new Headers({ "x-real-ip": "198.51.100.2" }),
    };

    expect(extractClientIp(forwardedReq)).toBe("203.0.113.10");
    expect(extractClientIp(realIpReq)).toBe("198.51.100.2");
    expect(extractClientIp({ headers: new Headers() })).toBe("anonymous");
    expect(extractClientIp(null)).toBe("anonymous");
  });

  test("차단 응답 헤더에 Retry-After를 포함한다", () => {
    const allowedHeaders = buildRateLimitHeaders({
      allowed: true,
      limit: 10,
      remaining: 9,
      resetAt: 1_700_000_060_000,
      retryAfterSeconds: 60,
    });
    const blockedHeaders = buildRateLimitHeaders({
      allowed: false,
      limit: 10,
      remaining: 0,
      resetAt: 1_700_000_060_000,
      retryAfterSeconds: 45,
    });

    expect(allowedHeaders["X-RateLimit-Limit"]).toBe("10");
    expect(allowedHeaders["X-RateLimit-Remaining"]).toBe("9");
    expect(allowedHeaders["Retry-After"]).toBeUndefined();
    expect(blockedHeaders["Retry-After"]).toBe("45");
  });
});
