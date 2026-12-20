import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/env";
import {
  hasMockSessionIdentity,
  readMockSessionCookies,
  shouldUseMockServerSession,
} from "@/lib/supabase/mock-guard";

export async function middleware(request: NextRequest) {
  const { url, anonKey } = getSupabaseConfig();
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  // This will refresh session if expired
  let hasSupabaseUser = false;
  const mockCookies = readMockSessionCookies(request.cookies);

  if (shouldUseMockServerSession(mockCookies)) {
    hasSupabaseUser = hasMockSessionIdentity(mockCookies);
  } else {
    const supabaseUserRes = await supabase.auth.getUser();
    hasSupabaseUser = !!supabaseUserRes.data.user;
  }

  // 보호 대상 경로 리스트 (/schedule/create는 무로그인 생성 허용)
  const PROTECTED_ROUTES = ["/dashboard"];
  const isProtectedRoute = PROTECTED_ROUTES.some((route) =>
    request.nextUrl.pathname.startsWith(route),
  );

  if (isProtectedRoute) {
    if (!hasSupabaseUser) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", request.nextUrl.pathname);

      const redirectResponse = NextResponse.redirect(loginUrl);

      // Supabase 쿠키 세팅이 중간에 일어났다면 리다이렉트 헤더에 전파
      supabaseResponse.cookies.getAll().forEach((cookie) => {
        redirectResponse.cookies.set(cookie.name, cookie.value, {
          path: cookie.path,
          domain: cookie.domain,
          secure: cookie.secure,
          httpOnly: cookie.httpOnly,
          sameSite: cookie.sameSite,
          expires: cookie.expires,
          maxAge: cookie.maxAge,
        });
      });

      return redirectResponse;
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - api/og (public OG card images scraped by KakaoTalk/SNS bots)
     * - api/health (uptime health check endpoint)
     * Feel free to modify this pattern to include more paths.
     */
    "/((?!_next/static|_next/image|favicon.ico|api/og(?:/|$)|api/health(?:/|$)|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
