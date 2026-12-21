import { z } from "zod";

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_REGEX =
  /^(?=.*[a-zA-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':",./<>?])[^\r\n]{8,}$/;

export const isEmail = (value: string): boolean => EMAIL_REGEX.test(value);

export const passwordSchema = z
  .string()
  .min(8, "비밀번호는 8자 이상이어야 합니다.")
  .refine(
    (v) => !/[\r\n]/.test(v),
    "비밀번호에 줄바꿈 문자를 포함할 수 없습니다.",
  )
  .regex(/[a-zA-Z]/, "비밀번호에 영문자를 포함해야 합니다.")
  .regex(/[0-9]/, "비밀번호에 숫자를 포함해야 합니다.")
  .regex(
    /[!@#$%^&*()_+\-=\[\]{};':",./<>?]/,
    "비밀번호에 특수문자를 포함해야 합니다.",
  );

/** 클라이언트·서버 동일 판정 보장 (passwordSchema와 100% 동치) */
export function validatePassword(password: string): boolean {
  return passwordSchema.safeParse(password).success;
}

export function normalizePhoneNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (!/^010\d{8}$/.test(digits)) {
    throw new Error(`유효하지 않은 전화번호입니다: ${phone}`);
  }
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

export function isValidPhoneNumber(phone: string): boolean {
  try {
    normalizePhoneNumber(phone);
    return true;
  } catch {
    return false;
  }
}

const phoneSchema = z
  .string()
  .refine(
    isValidPhoneNumber,
    "전화번호는 010-0000-0000 또는 01000000000 형식이어야 합니다.",
  );

const termsShape = {
  isAgeOver14: z
    .boolean()
    .refine((v) => v, "만 14세 이상이어야 가입할 수 있습니다."),
  termsAgreed: z.boolean().refine((v) => v, "이용약관에 동의해야 합니다."),
  privacyAgreed: z
    .boolean()
    .refine((v) => v, "개인정보 수집 및 이용에 동의해야 합니다."),
  marketingAgreed: z.boolean().default(false),
  eventSmsAgreed: z.boolean().default(false),
};

const nicknameSchema = z
  .string()
  .trim()
  .min(2, "닉네임은 2자 이상이어야 합니다.")
  .max(20, "닉네임은 20자 이하여야 합니다.");

export const signupSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("올바른 이메일 주소를 입력해 주세요."),
    phoneNumber: phoneSchema,
    nickname: nicknameSchema,
    password: passwordSchema,
    passwordConfirm: z.string(),
    ...termsShape,
  })
  .refine((d) => d.password === d.passwordConfirm, {
    message: "비밀번호가 일치하지 않습니다.",
    path: ["passwordConfirm"],
  });

export const socialProfileSchema = z.object({
  phoneNumber: phoneSchema,
  ...termsShape,
});

/** 계정 설정 저장: 전화번호는 비워 두면 null, 입력하면 010-0000-0000 형태로 정규화한다. */
export const profileSettingsSchema = z.object({
  nickname: nicknameSchema,
  phoneNumber: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine(
      (v) => v === null || isValidPhoneNumber(v),
      "전화번호는 010-0000-0000 또는 01000000000 형식이어야 합니다.",
    )
    .transform((v) => (v === null ? null : normalizePhoneNumber(v))),
});

export const loginSchema = z.object({
  loginId: z.string().min(1, "아이디와 비밀번호를 입력해주세요."),
  password: z.string().min(1, "아이디와 비밀번호를 입력해주세요."),
  remember: z.boolean().optional().default(false),
});

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("올바른 이메일 주소를 입력해 주세요."),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type SocialProfileInput = z.infer<typeof socialProfileSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ProfileSettingsInput = z.infer<typeof profileSettingsSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
