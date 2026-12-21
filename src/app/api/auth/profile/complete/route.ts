import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createApiHandler } from "@/lib/api-handler";
import {
  normalizePhoneNumber,
  socialProfileSchema,
} from "@/features/auth/auth.schema";

export const dynamic = "force-dynamic";

export const POST = createApiHandler(
  { requireAuth: true, bodySchema: socialProfileSchema },
  async ({ session, body }) => {
    const now = new Date().toISOString();
    const supabase = await createClient();
    const { data: profile, error } = await supabase
      .from("profiles")
      .update({
        phone_number: normalizePhoneNumber(body.phoneNumber),
        is_age_over_14: body.isAgeOver14,
        terms_agreed_at: body.termsAgreed ? now : null,
        privacy_agreed_at: body.privacyAgreed ? now : null,
        marketing_agreed: body.marketingAgreed,
        event_sms_agreed: body.eventSmsAgreed,
      })
      .eq("id", session!.userId)
      .select()
      .maybeSingle();

    if (error) {
      if (error.code === "23505" || /unique|duplicate/i.test(error.message)) {
        return NextResponse.json(
          {
            success: false,
            message: "이미 사용 중인 전화번호입니다.",
            field: "phoneNumber",
          },
          { status: 409 },
        );
      }
      throw error;
    }
    if (!profile)
      return NextResponse.json(
        { success: false, message: "사용자를 찾을 수 없습니다." },
        { status: 401 },
      );

    return NextResponse.json({
      success: true,
      message: "추가 정보 입력이 완료되었습니다.",
      user: {
        id: profile.id,
        email: profile.email,
        phoneNumber: profile.phone_number,
        nickname: profile.nickname,
      },
    });
  },
);
