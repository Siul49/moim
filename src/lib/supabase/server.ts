/**
 * Supabase 서버 클라이언트.
 *
 * Server Components와 API Routes에서 쿠키 기반 사용자 세션을 유지하며 Supabase에
 * 접근할 때 사용한다.
 */

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseConfig } from "./env";
import {
  readMockSessionCookies,
  shouldUseMockServerSession,
} from "./mock-guard";

export async function createClient() {
  const cookieStore = await cookies();
  const mockCookies = readMockSessionCookies(cookieStore);

  // 프로덕션에서 위조된 e2e_mock_* 쿠키로 인증을 우회하지 못하도록 환경 가드를 거친다.
  if (shouldUseMockServerSession(mockCookies)) {
    const { createMockServerClient } = await import("./mock-server");
    return createMockServerClient(mockCookies);
  }

  const { url, anonKey } = getSupabaseConfig({ isServer: true });

  const client = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // The `setAll` method was called from a Server Component.
          // This can be ignored if you have middleware refreshing
          // user sessions.
        }
      },
    },
  });

  return client;
}
