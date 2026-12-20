import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import {
  isValidPhoneNumber,
  normalizePhoneNumber,
  passwordSchema,
  socialProfileSchema,
  validatePassword,
} from "@/features/auth/auth.schema";
import { extractNaverUserInfo } from "@/lib/auth/naver";
import { readSafeRedirectFromSearch, resolveSafeRedirectPath } from "@/lib/auth/safe-redirect";
import {
  isMockSessionAllowed,
  readMockCookiesFromDocument,
  shouldUseMockServerSession,
} from "@/lib/supabase/mock-guard";

describe("Auth & Security Formal Invariants & Historical Bug Properties", () => {
  test("I4 & 반례 C4 & 버그 #2: resolveSafeRedirectPath 동일 오리진 보장 및 제어문자·루프 차단", () => {
    // 반례 C4 회귀: WHATWG URL 파서가 탭/개행을 제거해도 외부 도메인으로 우회 불가
    expect(resolveSafeRedirectPath("/\t/evil.com")).toBe("/dashboard");
    expect(resolveSafeRedirectPath("/\n//evil.com")).toBe("/dashboard");
    expect(resolveSafeRedirectPath("/\\evil.com")).toBe("/dashboard");
    expect(resolveSafeRedirectPath("/login/")).toBe("/dashboard");
    expect(readSafeRedirectFromSearch("?next=/schedule/abc%3Ffrom=1")).toBe("/schedule/abc?from=1");

    const base = "https://moim.app";
    fc.assert(
      fc.property(fc.string(), (raw) => {
        const result = resolveSafeRedirectPath(raw, "/dashboard");
        expect(result).not.toMatch(/[\u0000-\u001F\u007F\\]/);
        const parsed = new URL(result, base);
        expect(parsed.origin).toBe(base);
        const normPath = parsed.pathname.replace(/\/+$/, "") || "/";
        expect(normPath).not.toBe("/login");
        expect(normPath).not.toBe("/signup");
      }),
      { numRuns: 300 },
    );
  });

  test("I10 & 반례 C10 & 버그 #1: 비개발·비E2E 환경 모킹 영구 차단 및 쿠키 디코딩 왕복", () => {
    const nonDevEnvArb = fc.record({
      NODE_ENV: fc.string().filter((s) => s !== "development"),
      E2E_TEST: fc.string().filter((s) => s !== "true"),
    });
    const cookiesArb = fc.record({
      uid: fc.string({ minLength: 1, maxLength: 30 }),
      email: fc.emailAddress(),
      nickname: fc.string({ minLength: 1, maxLength: 20 }),
    });

    fc.assert(
      fc.property(nonDevEnvArb, cookiesArb, (env, cookies) => {
        expect(isMockSessionAllowed(env)).toBe(false);
        expect(shouldUseMockServerSession(cookies, env)).toBe(false);
      }),
      { numRuns: 200 },
    );

    // 반례 C10 회귀: 한글·특수문자 URL 인코딩 쿠키 왕복
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 20 }).filter((s) => !s.includes(";")),
        fc.constantFrom("민지", "홍길동=1", "user@example.com", "닉네임 테스트"),
        (uid, nickname) => {
          const header = `e2e_mock_uid=${encodeURIComponent(uid)}; e2e_mock_nickname=${encodeURIComponent(nickname)}`;
          const parsed = readMockCookiesFromDocument(header);
          expect(parsed.uid).toBe(uid);
          expect(parsed.nickname).toBe(nickname);
        },
      ),
      { numRuns: 100 },
    );
  });

  test("I9 & 반례 C9 & 버그 #9: 클라이언트·서버 비밀번호 및 전화번호 검증 100% 동치 + 정규화 멱등성", () => {
    // 반례 C9 회귀: 개행 포함 비밀번호·011 번호 클라/서버 일치
    expect(validatePassword("Ab1!xxxx\n")).toBe(passwordSchema.safeParse("Ab1!xxxx\n").success);
    expect(validatePassword("Ab1!xxxx\n")).toBe(false);
    expect(isValidPhoneNumber("011-123-4567")).toBe(false);

    fc.assert(
      fc.property(fc.string({ maxLength: 40 }), (pw) => {
        expect(validatePassword(pw)).toBe(passwordSchema.safeParse(pw).success);
      }),
      { numRuns: 300 },
    );

    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 9999 }),
        fc.integer({ min: 0, max: 9999 }),
        fc.constantFrom("", "-", " "),
        (mid, tail, sep) => {
          const raw = `010${sep}${String(mid).padStart(4, "0")}${sep}${String(tail).padStart(4, "0")}`;
          expect(isValidPhoneNumber(raw)).toBe(true);
          const norm = normalizePhoneNumber(raw);
          expect(norm).toMatch(/^010-\d{4}-\d{4}$/);
          expect(normalizePhoneNumber(norm)).toBe(norm);
          expect(
            socialProfileSchema.safeParse({
              phoneNumber: raw,
              isAgeOver14: true,
              termsAgreed: true,
              privacyAgreed: true,
            }).success,
          ).toBe(true);
        },
      ),
      { numRuns: 150 },
    );
  });

  test("버그 #8: extractNaverUserInfo 공백 이메일·누락 닉네임 방어", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 24 }),
        fc.option(fc.string({ maxLength: 30 }), { nil: undefined }),
        fc.option(fc.string({ maxLength: 20 }), { nil: undefined }),
        fc.option(fc.string({ maxLength: 20 }), { nil: undefined }),
        (id, email, nickname, name) => {
          const info = extractNaverUserInfo({ id, email, nickname, name });
          expect(info.naverId).toBe(id);
          expect(info.nickname.length).toBeGreaterThan(0);
          if (email?.trim()) expect(info.email).toBe(email.trim());
          else expect(info.email).toBeUndefined();
        },
      ),
      { numRuns: 150 },
    );
  });
});
