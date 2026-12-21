import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createApiHandler } from "@/lib/api-handler";
import { forgotPasswordSchema } from "@/features/auth/auth.schema";

export const dynamic = "force-dynamic";

export const POST = createApiHandler(
  { bodySchema: forgotPasswordSchema },
  async ({ req, body: { email } }) => {
    const supabase = await createClient();
    const normalized = email.trim().toLowerCase();
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id")
      .eq("email", normalized)
      .maybeSingle();
    if (profileError || !profile) {
      return NextResponse.json(
        { success: false, message: "가입되지 않은 이메일 주소입니다." },
        { status: 404 },
      );
    }
    const { error } = await supabase.auth.resetPasswordForEmail(normalized, {
      redirectTo: `${new URL(req.url).origin}/reset-password/complete`,
    });
    if (error) {
      return NextResponse.json(
        {
          success: false,
          message: "비밀번호 재설정 메일 발송에 실패했습니다.",
        },
        { status: 500 },
      );
    }
    return NextResponse.json({
      success: true,
      message: "비밀번호 재설정 메일이 성공적으로 전송되었습니다.",
    });
  },
);
