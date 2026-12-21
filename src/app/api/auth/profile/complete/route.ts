import { NextResponse } from "next/server";
import { createApiHandler } from "@/lib/api-handler";
import { completeProfile, ProfileConflictError } from "@/lib/profiles";
import {
  normalizePhoneNumber,
  socialProfileSchema,
} from "@/features/auth/auth.schema";

export const dynamic = "force-dynamic";

export const POST = createApiHandler(
  { requireAuth: true, bodySchema: socialProfileSchema },
  async ({ session, body }) => {
    const now = new Date();
    let profile;
    try {
      profile = await completeProfile(session!.userId, {
        phoneNumber: normalizePhoneNumber(body.phoneNumber),
        isAgeOver14: body.isAgeOver14,
        termsAgreedAt: body.termsAgreed ? now : null,
        privacyAgreedAt: body.privacyAgreed ? now : null,
        marketingAgreed: body.marketingAgreed,
        eventSmsAgreed: body.eventSmsAgreed,
      });
    } catch (err) {
      if (err instanceof ProfileConflictError) {
        return NextResponse.json(
          {
            success: false,
            message: "이미 사용 중인 전화번호입니다.",
            field: "phoneNumber",
          },
          { status: 409 },
        );
      }
      throw err;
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
        phoneNumber: profile.phoneNumber,
        nickname: profile.nickname,
      },
    });
  },
);
