import { NextRequest, NextResponse } from "next/server";
import {
  exchangeCodeForTokens,
  getUserEmail,
  saveTokensToCookie,
  GOOGLE_OAUTH_ORIGIN_COOKIE,
  GOOGLE_OAUTH_STATE_COOKIE,
  isMatchingOAuthState,
  resolveSafeGoogleOAuthOrigin,
} from "@/lib/google/auth";

export const dynamic = "force-dynamic";

function clearOAuthTempCookies(response: NextResponse): NextResponse {
  response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, "", {
    path: "/",
    maxAge: 0,
  });
  response.cookies.set(GOOGLE_OAUTH_ORIGIN_COOKIE, "", {
    path: "/",
    maxAge: 0,
  });
  return response;
}

/**
 * GET /api/google/callback
 * Google OAuth 콜백. state 검증과 origin 화이트리스트 확인 후 토큰을 교환해 쿠키에 저장한다.
 */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const error = req.nextUrl.searchParams.get("error");

  if (error) {
    return clearOAuthTempCookies(
      NextResponse.json(
        { error: `Google OAuth 거부: ${error}` },
        { status: 400 },
      ),
    );
  }

  if (!code || !state) {
    return clearOAuthTempCookies(
      NextResponse.json(
        { error: "authorization code 또는 state가 없습니다." },
        { status: 400 },
      ),
    );
  }

  const expectedState = req.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.value;
  if (!isMatchingOAuthState(state, expectedState)) {
    return clearOAuthTempCookies(
      NextResponse.json(
        { error: "Google OAuth state 검증에 실패했습니다." },
        { status: 400 },
      ),
    );
  }

  try {
    const requestOrigin = new URL(req.url).origin;
    const savedOrigin = req.cookies.get(GOOGLE_OAUTH_ORIGIN_COOKIE)?.value;
    const origin = resolveSafeGoogleOAuthOrigin(
      savedOrigin,
      requestOrigin,
      process.env.NEXT_PUBLIC_BASE_URL,
    );

    const tokens = await exchangeCodeForTokens(code, origin);
    const email = await getUserEmail(tokens.accessToken);

    await saveTokensToCookie(tokens);

    // 사용자 페이지로 리다이렉트한다. (JSON API로 보내면 raw JSON이 노출됨)
    const response = NextResponse.redirect(
      `${origin}/calendar/connect?connected=google&email=${encodeURIComponent(email)}`,
    );
    return clearOAuthTempCookies(response);
  } catch (err) {
    console.error("[google.callback] 오류:", err);
    return clearOAuthTempCookies(
      NextResponse.json(
        { error: "Google 계정 연결에 실패했습니다." },
        { status: 500 },
      ),
    );
  }
}
