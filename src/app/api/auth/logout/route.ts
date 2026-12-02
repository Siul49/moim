import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createApiHandler } from "@/lib/api-handler";
import {
  isMockSessionAllowed,
  MOCK_SESSION_COOKIE_NAMES,
} from "@/lib/supabase/mock-guard";

export const dynamic = "force-dynamic";

export const POST = createApiHandler({}, async () => {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error("[auth.logout] signOut 오류:", error);
  }

  const response = NextResponse.json(
    { success: true, message: "로그아웃되었습니다." },
    { status: 200 },
  );

  // 개발/E2E 모킹 세션 쿠키가 잔류하지 않도록 로그아웃 시 함께 제거한다.
  if (isMockSessionAllowed()) {
    for (const cookieName of Object.values(MOCK_SESSION_COOKIE_NAMES)) {
      response.cookies.set(cookieName, "", {
        path: "/",
        maxAge: 0,
      });
    }
  }

  return response;
});
