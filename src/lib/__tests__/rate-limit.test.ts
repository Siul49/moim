import * as fc from "fast-check";
import { beforeEach, describe, expect, test } from "vitest";
import { buildRateLimitHeaders, checkRateLimit, extractClientIp, resetRateLimitStore } from "../rate-limit";

describe("Rate Limiter Formal Invariants (I16)", () => {
  beforeEach(() => resetRateLimitStore());

  test("I16: 단일 윈도우 내 첫 limit회만 허용(remaining 엄격 감소), 초과 시 차단, 만료 시 즉시 복구, IP 격리", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 15 }),
        fc.integer({ min: 1_000, max: 120_000 }),
        fc.integer({ min: 1, max: 5 }),
        (limit, windowMs, extra) => {
          resetRateLimitStore();
          const policy = { id: "prop:rl", limit, windowMs };
          const t0 = 1_700_000_000_000;

          for (let i = 0; i < limit; i += 1) {
            const res = checkRateLimit(policy, "10.0.0.1", t0 + i);
            expect(res.allowed).toBe(true);
            expect(res.remaining).toBe(limit - 1 - i);
            expect(buildRateLimitHeaders(res)["Retry-After"]).toBeUndefined();
          }

          for (let j = 0; j < extra; j += 1) {
            const blocked = checkRateLimit(policy, "10.0.0.1", t0 + limit + j);
            expect(blocked.allowed).toBe(false);
            expect(blocked.remaining).toBe(0);
            expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
            expect(buildRateLimitHeaders(blocked)["Retry-After"]).toBeTruthy();
          }

          // 다른 IP는 간섭 없음
          expect(checkRateLimit(policy, "10.0.0.2", t0 + limit).allowed).toBe(true);
          // 윈도우 만료 후 즉시 복구
          expect(checkRateLimit(policy, "10.0.0.1", t0 + windowMs + 1).allowed).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  test("extractClientIp: x-forwarded-for 첫 번째 IP, x-real-ip, anonymous 폴백", () => {
    expect(extractClientIp({ headers: new Headers({ "x-forwarded-for": "203.0.113.10, 10.0.0.1" }) })).toBe("203.0.113.10");
    expect(extractClientIp({ headers: new Headers({ "x-real-ip": "198.51.100.2" }) })).toBe("198.51.100.2");
    expect(extractClientIp(null)).toBe("anonymous");
  });
});
