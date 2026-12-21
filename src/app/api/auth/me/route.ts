import { NextResponse } from "next/server";
import { createApiHandler } from "@/lib/api-handler";
import { UnauthorizedError } from "@/lib/errors";
import {
  getProfileSummary,
  ProfileConflictError,
  updateProfileSettings,
} from "@/lib/profiles";
import { profileSettingsSchema } from "@/features/auth/auth.schema";

export const dynamic = "force-dynamic";

export const GET = createApiHandler(
  { requireAuth: true },
  async ({ session }) => {
    const profile = await getProfileSummary(session!.userId);
    if (!profile) {
      throw new UnauthorizedError("프로필 정보를 찾을 수 없습니다.");
    }

    return NextResponse.json({
      success: true,
      user: {
        id: session!.userId,
        email: profile.email,
        nickname: profile.nickname ?? null,
        phoneNumber: profile.phoneNumber ?? null,
      },
    });
  },
);

const CONFLICT_MESSAGES = {
  nickname: "이미 사용 중인 닉네임입니다.",
  phoneNumber: "이미 사용 중인 전화번호입니다.",
} as const;

/** 계정 설정 저장 (닉네임·전화번호). 이메일은 바꿀 수 없다. */
export const PATCH = createApiHandler(
  { requireAuth: true, bodySchema: profileSettingsSchema },
  async ({ session, body }) => {
    let profile;
    try {
      profile = await updateProfileSettings(session!.userId, {
        nickname: body.nickname,
        phoneNumber: body.phoneNumber ?? null,
      });
    } catch (err) {
      if (!(err instanceof ProfileConflictError)) throw err;
      const field = err.field === "phoneNumber" ? "phoneNumber" : "nickname";
      return NextResponse.json(
        { success: false, message: CONFLICT_MESSAGES[field], field },
        { status: 409 },
      );
    }
    if (!profile) {
      throw new UnauthorizedError("프로필 정보를 찾을 수 없습니다.");
    }

    return NextResponse.json({
      success: true,
      message: "프로필 설정이 저장되었습니다.",
      user: {
        id: profile.id,
        email: profile.email,
        nickname: profile.nickname,
        phoneNumber: profile.phoneNumber,
      },
    });
  },
);
