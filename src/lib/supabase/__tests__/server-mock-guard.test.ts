import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOCK_SESSION_COOKIE_NAMES } from "../mock-guard";

const cookieValues = new Map<string, string>();
const createServerClientMock = vi.fn();

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) =>
      cookieValues.has(name) ? { value: cookieValues.get(name) } : undefined,
    getAll: () =>
      Array.from(cookieValues.entries()).map(([name, value]) => ({
        name,
        value,
      })),
    set: vi.fn(),
  })),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (...args: unknown[]) => createServerClientMock(...args),
}));

describe("Supabase server createClient 모킹 가드", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    cookieValues.clear();
    createServerClientMock.mockReset();
    createServerClientMock.mockReturnValue({
      auth: {
        getUser: vi
          .fn()
          .mockResolvedValue({ data: { user: null }, error: null }),
      },
    });
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_SUPABASE_URL: "https://real-project.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "real-anon-key",
    };
    delete process.env.E2E_TEST;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("프로덕션 환경에서는 위조된 e2e_mock_* 쿠키가 있어도 실 Supabase 클라이언트를 사용한다", async () => {
    process.env = {
      ...process.env,
      NODE_ENV: "production",
    };
    cookieValues.set(MOCK_SESSION_COOKIE_NAMES.uid, "victim-uid");
    cookieValues.set(MOCK_SESSION_COOKIE_NAMES.email, "victim@example.com");
    cookieValues.set(MOCK_SESSION_COOKIE_NAMES.nickname, "피해자");

    const { createClient } = await import("../server");
    const client = await createClient();

    expect(createServerClientMock).toHaveBeenCalledTimes(1);
    const { data } = await client.auth.getUser();
    expect(data.user).toBeNull();
  });

  it("development 환경에서 개발 우회 쿠키가 있으면 모킹 클라이언트를 사용한다", async () => {
    process.env = {
      ...process.env,
      NODE_ENV: "development",
    };
    cookieValues.set(MOCK_SESSION_COOKIE_NAMES.uid, "dev-uid");
    cookieValues.set(MOCK_SESSION_COOKIE_NAMES.email, "dev@moim.com");
    cookieValues.set(MOCK_SESSION_COOKIE_NAMES.nickname, "호스트");

    const { createClient } = await import("../server");
    const client = await createClient();

    expect(createServerClientMock).not.toHaveBeenCalled();
    const { data } = await client.auth.getUser();
    expect(data.user).toEqual({
      id: "dev-uid",
      email: "dev@moim.com",
      user_metadata: { nickname: "호스트" },
    });
  });

  it("development 환경이라도 모킹 쿠키가 없으면 실 Supabase 클라이언트를 사용한다", async () => {
    process.env = {
      ...process.env,
      NODE_ENV: "development",
    };

    const { createClient } = await import("../server");
    await createClient();

    expect(createServerClientMock).toHaveBeenCalledTimes(1);
  });

  it("E2E_TEST=true 환경에서는 프로덕션 빌드에서도 모킹 클라이언트를 사용한다", async () => {
    process.env = {
      ...process.env,
      NODE_ENV: "production",
      E2E_TEST: "true",
    };
    cookieValues.set(MOCK_SESSION_COOKIE_NAMES.uid, "e2e-uid");
    cookieValues.set(MOCK_SESSION_COOKIE_NAMES.email, "e2e@example.com");

    const { createClient } = await import("../server");
    const client = await createClient();

    expect(createServerClientMock).not.toHaveBeenCalled();
    const { data } = await client.auth.getUser();
    expect(data.user?.id).toBe("e2e-uid");
  });
});
