import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { resolveSafeRedirectPath } from "@/lib/auth/safe-redirect";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextPath = resolveSafeRedirectPath(
    searchParams.get("next"),
    "/dashboard",
  );

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      await ensureProfile(data.user);
      return NextResponse.redirect(`${origin}${nextPath}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}

async function ensureProfile(user: User | null) {
  if (!user) return;
  try {
    const meta = user.user_metadata ?? {};
    const nickname =
      meta.full_name ||
      meta.name ||
      meta.nickname ||
      user.email?.split("@")[0] ||
      "사용자";
    const admin = createAdminClient();
    await admin.from("profiles").upsert(
      {
        id: user.id,
        email: user.email ?? null,
        nickname,
        avatar_url: meta.avatar_url ?? null,
      },
      { onConflict: "id", ignoreDuplicates: true },
    );
  } catch (err) {
    console.error("[auth.callback] profiles 보장 실패:", err);
  }
}
