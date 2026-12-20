import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseJsClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getSupabaseConfig } from "./env";
import { readMockSessionCookies, shouldUseMockServerSession } from "./mock-guard";

export async function createClient() {
  const cookieStore = await cookies();
  const mockCookies = readMockSessionCookies(cookieStore);

  if (shouldUseMockServerSession(mockCookies)) {
    const { createMockServerClient } = await import("./mock-server");
    return createMockServerClient(mockCookies);
  }

  const { url, anonKey } = getSupabaseConfig({ isServer: true });
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Component에서는 쿠키 쓰기가 무시될 수 있음
        }
      },
    },
  });
}

let cachedAdmin: SupabaseClient | null = null;

export function createAdminClient(): SupabaseClient {
  if (cachedAdmin) return cachedAdmin;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error(
      "Supabase 관리자 클라이언트 설정이 누락되었습니다 (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).",
    );
  }
  cachedAdmin = createSupabaseJsClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return cachedAdmin;
}
