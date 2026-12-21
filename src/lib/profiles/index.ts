import { Prisma, type Profile } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * public.profiles 접근은 이 모듈 하나로만 한다.
 *
 * Prisma는 서버 전용 DB 연결(DATABASE_URL)로 접속하므로 RLS를 거치지 않는다.
 * 그래서 "누구의 프로필을 읽고 쓰는가"는 호출하는 라우트가 세션으로 확인한 뒤
 * userId를 넘겨야 한다. 브라우저에서는 /api/auth/me를 거친다.
 */

export type { Profile };

/** 화면·API 응답에 쓰는 공개 필드 */
export interface ProfileSummary {
  id: string;
  email: string | null;
  nickname: string | null;
  phoneNumber: string | null;
}

/** 고유 제약(닉네임·전화번호·네이버 ID) 충돌. 어느 필드인지 알 수 있으면 field에 담는다. */
export class ProfileConflictError extends Error {
  constructor(
    public readonly field: "nickname" | "phoneNumber" | "naverId" | null,
  ) {
    super(`profiles 고유 제약 충돌${field ? `: ${field}` : ""}`);
    this.name = "ProfileConflictError";
  }
}

const summarySelect = {
  id: true,
  email: true,
  nickname: true,
  phoneNumber: true,
} as const;

function toConflictError(error: unknown): ProfileConflictError | null {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  )
    return null;
  const target = String(
    (error.meta?.target as string[] | string | undefined) ?? "",
  );
  if (/phone/i.test(target)) return new ProfileConflictError("phoneNumber");
  if (/nickname/i.test(target)) return new ProfileConflictError("nickname");
  if (/naver/i.test(target)) return new ProfileConflictError("naverId");
  return new ProfileConflictError(null);
}

async function rethrowConflict<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    throw toConflictError(error) ?? error;
  }
}

export function getProfileSummary(
  userId: string,
): Promise<ProfileSummary | null> {
  return prisma.profile.findUnique({
    where: { id: userId },
    select: summarySelect,
  });
}

export function findProfileByEmail(
  email: string,
): Promise<ProfileSummary | null> {
  return prisma.profile.findFirst({ where: { email }, select: summarySelect });
}

/** 닉네임 로그인용: 닉네임으로 가입 이메일을 찾는다. */
export async function findEmailByNickname(
  nickname: string,
): Promise<string | null> {
  const profile = await prisma.profile.findUnique({
    where: { nickname },
    select: { email: true },
  });
  return profile?.email ?? null;
}

export async function isNicknameTaken(nickname: string): Promise<boolean> {
  const profile = await prisma.profile.findUnique({
    where: { nickname },
    select: { id: true },
  });
  return profile !== null;
}

/**
 * OAuth 로그인 직후 프로필 행이 없으면 만든다. 이미 있으면 건드리지 않는다.
 * 보통은 handle_new_user 트리거가 먼저 만들어 두므로, 트리거가 빠진 환경을 위한 안전망이다.
 */
export async function ensureProfile(input: {
  id: string;
  email: string | null;
  nickname: string;
  avatarUrl: string | null;
}): Promise<void> {
  await prisma.profile.createMany({ data: [input], skipDuplicates: true });
}

/** 소셜 가입 후 추가 정보(전화번호·약관 동의) 저장 */
export function completeProfile(
  userId: string,
  input: {
    phoneNumber: string;
    isAgeOver14: boolean;
    termsAgreedAt: Date | null;
    privacyAgreedAt: Date | null;
    marketingAgreed: boolean;
    eventSmsAgreed: boolean;
  },
): Promise<ProfileSummary | null> {
  return rethrowConflict(updateIfExists(userId, input));
}

/** 계정 설정 화면에서 고치는 필드 */
export function updateProfileSettings(
  userId: string,
  input: { nickname: string; phoneNumber: string | null },
): Promise<ProfileSummary | null> {
  return rethrowConflict(updateIfExists(userId, input));
}

async function updateIfExists(
  userId: string,
  data: Prisma.ProfileUpdateInput,
): Promise<ProfileSummary | null> {
  const { count } = await prisma.profile.updateMany({
    where: { id: userId },
    data,
  });
  if (count === 0) return null;
  return getProfileSummary(userId);
}

export interface NaverLoginProfile {
  id: string;
  phoneNumber: string | null;
  termsAgreedAt: Date | null;
}

/**
 * 네이버 로그인 사용자를 찾는다.
 * 1) 변하지 않는 naver_id로 먼저 찾고, 2) 없으면 이메일로 찾은 뒤 naver_id가 비어 있으면 채운다.
 */
export async function findProfileForNaverLogin(
  naverId: string,
  email: string,
): Promise<NaverLoginProfile | null> {
  const select = {
    id: true,
    phoneNumber: true,
    termsAgreedAt: true,
    naverId: true,
  } as const;

  const byNaverId = await prisma.profile.findUnique({
    where: { naverId },
    select,
  });
  if (byNaverId) return byNaverId;

  const byEmail = await prisma.profile.findFirst({ where: { email }, select });
  if (!byEmail) return null;
  if (!byEmail.naverId) {
    await prisma.profile.update({
      where: { id: byEmail.id },
      data: { naverId },
    });
  }
  return byEmail;
}

/** E2E 가짜 회원가입 전용. 운영에서는 handle_new_user 트리거가 행을 만든다. */
export function createProfileForE2E(input: {
  id: string;
  email: string;
  nickname: string;
  phoneNumber: string;
}): Promise<ProfileSummary> {
  const now = new Date();
  return rethrowConflict(
    prisma.profile.create({
      data: {
        ...input,
        isAgeOver14: true,
        termsAgreedAt: now,
        privacyAgreedAt: now,
      },
      select: summarySelect,
    }),
  );
}
