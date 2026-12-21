import type { createServerClient } from "@supabase/ssr";
import type { MockSessionCookies } from "./mock-guard";

type ServerSupabaseClient = ReturnType<typeof createServerClient>;

export function createMockServerClient(
  cookies: MockSessionCookies,
): ServerSupabaseClient {
  const { uid, email } = cookies;
  const nickname = cookies.nickname || "e2e_user";

  const authMock = {
    getUser: async () =>
      email && uid
        ? {
            data: { user: { id: uid, email, user_metadata: { nickname } } },
            error: null,
          }
        : { data: { user: null }, error: new Error("No E2E mock session") },
    signUp: async ({
      email: e,
      options,
    }: {
      email: string;
      options?: { data?: Record<string, unknown> };
    }) => ({
      data: {
        user: {
          id: `e2e_uid_${Date.now()}`,
          email: e,
          user_metadata: options?.data || {},
        },
      },
      error: null,
    }),
    signInWithPassword: async ({ email: e }: { email: string }) => ({
      data: {
        user: {
          id: uid || "e2e_default_uid",
          email: e,
          user_metadata: { nickname },
        },
        session: { access_token: "mock_jwt_token" },
      },
      error: null,
    }),
    signOut: async () => ({ error: null }),
    verifyOtp: async () => ({
      data: {
        user: {
          id: uid || `e2e_naver_${Date.now()}`,
          email: email || "naver_user@example.com",
          user_metadata: { nickname },
        },
        session: { access_token: "mock_jwt_token" },
      },
      error: null,
    }),
    updateUser: async ({ data }: { data: Record<string, unknown> }) => ({
      data: {
        user: {
          id: uid || "e2e_default_uid",
          email: email || "e2e_default@example.com",
          user_metadata: { ...data, nickname },
        },
      },
      error: null,
    }),
    setSession: async () => ({
      data: { session: { access_token: "mock_jwt_token" } },
      error: null,
    }),
  };

  return new Proxy({} as Record<string, unknown>, {
    get(target, prop, receiver) {
      if (prop === "auth") return authMock;
      return Reflect.get(target, prop, receiver);
    },
  }) as unknown as ServerSupabaseClient;
}
