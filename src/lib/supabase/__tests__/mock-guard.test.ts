import { describe, expect, it } from "vitest";
import {
  hasMockSessionIdentity,
  isMockSessionAllowed,
  MOCK_SESSION_COOKIE_NAMES,
  readMockSessionCookies,
  shouldUseMockServerSession,
} from "../mock-guard";

const FORGED_COOKIES = {
  uid: "victim-user-id",
  email: "victim@example.com",
  nickname: "피해자",
};

describe("mock-guard", () => {
  it("프로덕션 환경(E2E_TEST 미설정 또는 false)에서는 위조 쿠키가 있어도 모킹 세션을 차단한다", () => {
    expect(isMockSessionAllowed({ NODE_ENV: "production" })).toBe(false);
    expect(
      isMockSessionAllowed({ NODE_ENV: "production", E2E_TEST: "false" }),
    ).toBe(false);

    expect(
      shouldUseMockServerSession(FORGED_COOKIES, { NODE_ENV: "production" }),
    ).toBe(false);
    expect(
      shouldUseMockServerSession(FORGED_COOKIES, {
        NODE_ENV: "production",
        E2E_TEST: "false",
      }),
    ).toBe(false);
  });

  it("일반 test 환경(E2E_TEST 미설정)에서도 모킹 세션을 허용하지 않는다", () => {
    expect(isMockSessionAllowed({ NODE_ENV: "test" })).toBe(false);
    expect(
      shouldUseMockServerSession(FORGED_COOKIES, { NODE_ENV: "test" }),
    ).toBe(false);
  });

  it("E2E_TEST=true 환경에서는 프로덕션 빌드에서도 모킹 클라이언트를 허용하고 쿠키 유무를 식별한다", () => {
    const env = { NODE_ENV: "production", E2E_TEST: "true" };
    expect(isMockSessionAllowed(env)).toBe(true);
    expect(shouldUseMockServerSession({}, env)).toBe(true);
    expect(hasMockSessionIdentity({})).toBe(false);

    expect(shouldUseMockServerSession(FORGED_COOKIES, env)).toBe(true);
    expect(hasMockSessionIdentity(FORGED_COOKIES)).toBe(true);
  });

  it("development 환경에서는 uid와 email 쿠키가 모두 유효할 때만 모킹 세션을 사용한다", () => {
    const env = { NODE_ENV: "development" };
    expect(isMockSessionAllowed(env)).toBe(true);
    expect(shouldUseMockServerSession({}, env)).toBe(false);
    expect(shouldUseMockServerSession({ uid: "u1" }, env)).toBe(false);
    expect(shouldUseMockServerSession({ email: "a@b.com" }, env)).toBe(false);
    expect(
      shouldUseMockServerSession({ uid: "   ", email: "a@b.com" }, env),
    ).toBe(false);
    expect(shouldUseMockServerSession(FORGED_COOKIES, env)).toBe(true);
  });

  it("readMockSessionCookies는 get 메서드가 없는 스토어도 안전하게 빈 객체를 반환한다", () => {
    expect(readMockSessionCookies({})).toEqual({});

    const map = new Map<string, string>([
      [MOCK_SESSION_COOKIE_NAMES.uid, "u-1"],
      [MOCK_SESSION_COOKIE_NAMES.email, "u1@example.com"],
      [MOCK_SESSION_COOKIE_NAMES.nickname, "닉네임"],
    ]);
    expect(
      readMockSessionCookies({
        get: (name) => (map.has(name) ? { value: map.get(name) } : undefined),
      }),
    ).toEqual({
      uid: "u-1",
      email: "u1@example.com",
      nickname: "닉네임",
    });
  });
});
