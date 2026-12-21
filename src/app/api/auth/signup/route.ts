import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { randomUUID } from "node:crypto";
import { createProfileForE2E, ProfileConflictError } from "@/lib/profiles";
import { createApiHandler } from "@/lib/api-handler";
import {
  normalizePhoneNumber,
  signupSchema,
} from "@/features/auth/auth.schema";

export const dynamic = "force-dynamic";

export const POST = createApiHandler(
  { bodySchema: signupSchema },
  async ({ body }) => {
    const normalizedEmail = body.email.trim().toLowerCase();
    const normalizedPhone = normalizePhoneNumber(body.phoneNumber);

    if (process.env.E2E_TEST === "true") {
      const mockUid = randomUUID();
      try {
        await createProfileForE2E({
          id: mockUid,
          email: normalizedEmail,
          nickname: body.nickname,
          phoneNumber: normalizedPhone,
        });
      } catch (err) {
        if (!(err instanceof ProfileConflictError)) throw err;
        return NextResponse.json(
          { success: false, message: "이미 사용 중인 정보입니다." },
          { status: 409 },
        );
      }
      const res = NextResponse.json(
        {
          success: true,
          message: "회원가입이 완료되었습니다. (E2E MOCK)",
          user: {
            id: mockUid,
            email: normalizedEmail,
            nickname: body.nickname,
          },
        },
        { status: 201 },
      );
      res.cookies.set("e2e_mock_uid", mockUid, { path: "/" });
      res.cookies.set("e2e_mock_email", normalizedEmail, { path: "/" });
      res.cookies.set("e2e_mock_nickname", body.nickname, { path: "/" });
      return res;
    }

    const now = new Date().toISOString();
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password: body.password,
      options: {
        data: {
          nickname: body.nickname,
          phone_number: normalizedPhone,
          is_age_over_14: body.isAgeOver14,
          terms_agreed_at: body.termsAgreed ? now : null,
          privacy_agreed_at: body.privacyAgreed ? now : null,
          marketing_agreed: body.marketingAgreed,
          event_sms_agreed: body.eventSmsAgreed,
        },
      },
    });

    if (error) {
      const isConflict =
        error.status === 409 ||
        /already|registered|exists|duplicate|unique/i.test(error.message);
      return NextResponse.json(
        {
          success: false,
          message: isConflict
            ? "이미 사용 중인 정보입니다."
            : "회원가입에 실패했습니다. 입력 정보를 확인해주세요.",
        },
        { status: isConflict ? 409 : 400 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "회원가입이 완료되었습니다.",
        user: data.user
          ? {
              id: data.user.id,
              email: data.user.email,
              nickname: body.nickname,
            }
          : null,
      },
      { status: 201 },
    );
  },
);
