import { NextResponse } from "next/server";
import {
  buildAuthUrl,
  createGoogleOAuthState,
  GOOGLE_OAUTH_ORIGIN_COOKIE,
  GOOGLE_OAUTH_ORIGIN_MAX_AGE,
  GOOGLE_OAUTH_STATE_COOKIE,
  GOOGLE_OAUTH_STATE_MAX_AGE,
} from "@/lib/google/auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/google/auth
 * CSRF 방어용 state 쿠키와 시작 origin 쿠키를 저장한 뒤 Google OAuth 동의 화면으로 리다이렉트한다.
 */
export async function GET(request: Request) {
  const { origin } = new URL(request.url);
  const state = createGoogleOAuthState();
  const authUrl = buildAuthUrl(state, origin);

  const response = NextResponse.redirect(authUrl);
  const isProd =
    process.env.NODE_ENV === "production" && process.env.E2E_TEST !== "true";

  response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: GOOGLE_OAUTH_STATE_MAX_AGE,
  });

  // 콜백에서 동일한 origin으로 redirect_uri를 맞추기 위해 저장한다.
  response.cookies.set(GOOGLE_OAUTH_ORIGIN_COOKIE, origin, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: GOOGLE_OAUTH_ORIGIN_MAX_AGE,
  });

  return response;
}
