import { NextRequest, NextResponse } from "next/server";
import {
  extractNaverUserInfo,
  getNaverToken,
  getNaverUser,
  STATE_COOKIE,
} from "@/lib/auth/naver";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
const ADDITIONAL_INFO_REDIRECT = "/signup/additional-info?provider=naver";
const LOGIN_SUCCESS_REDIRECT = "/dashboard";
const LOGIN_FAILURE_REDIRECT = "/login?error=naver_login_failed";

function redirectWithStateCleanup(origin: string, path: string) {
  const res = NextResponse.redirect(`${origin}${path}`);
  res.cookies.delete(STATE_COOKIE);
  return res;
}

const resolveEmail = (naverId: string, email?: string) =>
  email?.trim() ? email.trim().toLowerCase() : `naver_${naverId}@naver.invalid`;

export async function GET(req: NextRequest) {
  const origin = new URL(req.url).origin;
  const { searchParams } = req.nextUrl;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const savedState = req.cookies.get(STATE_COOKIE)?.value;

  if (
    searchParams.get("error") ||
    !code ||
    !state ||
    !savedState ||
    savedState !== state
  ) {
    return redirectWithStateCleanup(origin, LOGIN_FAILURE_REDIRECT);
  }

  try {
    const tokenData = await getNaverToken(code, state, origin);
    const { naverId, email, nickname } = extractNaverUserInfo(
      await getNaverUser(tokenData.access_token),
    );
    const authEmail = resolveEmail(naverId, email);
    const admin = createAdminClient();

    const findProfile = async () => {
      const byId = await admin
        .from("profiles")
        .select("id, phone_number, terms_agreed_at, naver_id")
        .eq("naver_id", naverId)
        .maybeSingle();
      if (byId.error) throw byId.error;
      if (byId.data) return byId.data;

      const byEmail = await admin
        .from("profiles")
        .select("id, phone_number, terms_agreed_at, naver_id")
        .eq("email", authEmail)
        .maybeSingle();
      if (byEmail.error) throw byEmail.error;
      if (byEmail.data && !byEmail.data.naver_id) {
        const backfill = await admin
          .from("profiles")
          .update({ naver_id: naverId })
          .eq("id", byEmail.data.id);
        if (backfill.error) throw backfill.error;
      }
      return byEmail.data;
    };

    let existingProfile = await findProfile();
    let isNewUser = false;

    if (!existingProfile) {
      const { data: nickTaken } = await admin
        .from("profiles")
        .select("id")
        .eq("nickname", nickname)
        .maybeSingle();
      const finalNickname = nickTaken ? `naver_${naverId}` : nickname;

      const { error: createError } = await admin.auth.admin.createUser({
        email: authEmail,
        email_confirm: true,
        user_metadata: {
          nickname: finalNickname,
          provider: "naver",
          naver_id: naverId,
        },
      });

      if (createError) {
        if (!/already|registered|exists/i.test(createError.message))
          throw createError;
        existingProfile = await findProfile();
      } else {
        isNewUser = true;
      }
    }

    const profileComplete =
      !!existingProfile?.phone_number && !!existingProfile?.terms_agreed_at;
    const { data: linkData, error: linkError } =
      await admin.auth.admin.generateLink({
        type: "magiclink",
        email: authEmail,
      });
    if (linkError || !linkData.properties?.hashed_token) {
      throw linkError ?? new Error("magiclink 토큰 발급 실패");
    }

    const supabase = await createClient();
    const { error: verifyError } = await supabase.auth.verifyOtp({
      type: "email",
      token_hash: linkData.properties.hashed_token,
    });
    if (verifyError) throw verifyError;

    const redirectPath =
      isNewUser || !profileComplete
        ? ADDITIONAL_INFO_REDIRECT
        : LOGIN_SUCCESS_REDIRECT;
    const res = NextResponse.redirect(`${origin}${redirectPath}`);
    res.cookies.set("last_login_provider", "naver", {
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    res.cookies.delete(STATE_COOKIE);
    return res;
  } catch (err) {
    console.error(
      "[auth.naver.callback] error:",
      err instanceof Error ? err.message : "unknown error",
    );
    return redirectWithStateCleanup(origin, LOGIN_FAILURE_REDIRECT);
  }
}
