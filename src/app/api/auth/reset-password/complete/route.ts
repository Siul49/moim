import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createApiHandler } from "@/lib/api-handler";
import { passwordSchema } from "@/features/auth/auth.schema";

export const dynamic = "force-dynamic";
const bodySchema = z.object({ password: passwordSchema });

export const POST = createApiHandler({ bodySchema }, async ({ req, body: { password } }) => {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ success: false, message: "인증 정보가 누락되었습니다." }, { status: 401 });
  }
  const supabase = await createClient();
  const { error: sessionError } = await supabase.auth.setSession({ access_token: authHeader.slice(7), refresh_token: "" });
  if (sessionError) {
    return NextResponse.json({ success: false, message: "유효하지 않거나 만료된 세션입니다. 다시 시도해 주세요." }, { status: 401 });
  }
  const { error: updateError } = await supabase.auth.updateUser({ password });
  if (updateError) {
    return NextResponse.json({ success: false, message: "비밀번호 변경에 실패했습니다. 다시 시도해 주세요." }, { status: 500 });
  }
  return NextResponse.json({ success: true, message: "비밀번호가 성공적으로 변경되었습니다." });
});
