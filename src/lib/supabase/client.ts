/* eslint-disable @typescript-eslint/no-explicit-any */
import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig } from "./env";
import { readMockCookiesFromDocument } from "./mock-guard";

const MOCK_SUPABASE_URL = "https://example-project.supabase.co";

export function createClient() {
  const { url, anonKey } = getSupabaseConfig();

  // E2E/테스트 더미 Supabase 주소일 때만 브라우저 모킹 클라이언트를 사용한다.
  if (typeof window !== "undefined" && url === MOCK_SUPABASE_URL) {
    const { uid, email, nickname } = readMockCookiesFromDocument(
      document.cookie,
    );
    const resolvedNickname = nickname || "e2e_user";
    const profileResult = async () => ({
      data: uid ? { nickname: resolvedNickname } : null,
      error: null,
    });

    return {
      auth: {
        getUser: async () =>
          uid && email
            ? {
                data: {
                  user: {
                    id: uid,
                    email,
                    user_metadata: { nickname: resolvedNickname },
                  },
                },
                error: null,
              }
            : { data: { user: null }, error: null },
        signUp: async ({ email: nextEmail, options }: any) => ({
          data: {
            user: {
              id: uid || `e2e_uid_${Date.now()}`,
              email: nextEmail,
              user_metadata: options?.data || {},
            },
          },
          error: null,
        }),
        signInWithPassword: async ({ email: nextEmail }: any) => ({
          data: {
            user: {
              id: uid || `e2e_uid_${Date.now()}`,
              email: nextEmail,
              user_metadata: { nickname: resolvedNickname },
            },
            session: { access_token: "mock_jwt_token" },
          },
          error: null,
        }),
        signOut: async () => ({ error: null }),
        getSession: async () => ({
          data: {
            session: uid && email ? { access_token: "mock_jwt_token" } : null,
          },
          error: null,
        }),
        updateUser: async ({ data }: any) => ({
          data: {
            user: {
              id: uid || "e2e_uid",
              email: email || "",
              user_metadata: data ?? {},
            },
          },
          error: null,
        }),
      },
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            maybeSingle:
              table === "profiles"
                ? profileResult
                : async () => ({ data: null, error: null }),
            single:
              table === "profiles"
                ? profileResult
                : async () => ({ data: null, error: null }),
          }),
        }),
        update: () => ({
          eq: () => ({
            select: () => ({
              single: async () => ({
                data: uid ? { id: uid } : null,
                error: null,
              }),
            }),
          }),
        }),
      }),
    } as any;
  }

  return createBrowserClient(url, anonKey);
}
