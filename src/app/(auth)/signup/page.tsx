"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { AuthShell, PasswordField, SocialLoginList, TermsFieldset } from "@/components/moim/AuthShared";
import { InAppBrowserBanner } from "@/components/moim/InAppBrowserBanner";
import { isEmail, isValidPhoneNumber, validatePassword } from "@/features/auth/auth.schema";
import { readSafeRedirectFromSearch } from "@/lib/auth/safe-redirect";
import { cn } from "@/lib/utils";

export default function SignupPage() {
  const [form, setForm] = useState({
    email: "",
    phoneNumber: "",
    nickname: "",
    password: "",
    passwordConfirm: "",
    isAgeOver14: false,
    termsAgreed: false,
    privacyAgreed: false,
    marketingAgreed: false,
    eventSmsAgreed: false,
  });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [highlightInApp, setHighlightInApp] = useState(false);
  const [redirectUrl, setRedirectUrl] = useState("/dashboard");

  useEffect(() => {
    setRedirectUrl(readSafeRedirectFromSearch(window.location.search, "/dashboard"));
  }, []);

  const errors = {
    email: form.email && !isEmail(form.email) ? "올바른 이메일 형식이 아닙니다." : "",
    phoneNumber: form.phoneNumber && !isValidPhoneNumber(form.phoneNumber) ? "올바른 전화번호 형식이 아닙니다. (예: 010-0000-0000)" : "",
    nickname: form.nickname && form.nickname.trim().length < 2 ? "닉네임은 2자 이상이어야 합니다." : "",
    password: form.password && !validatePassword(form.password) ? "비밀번호는 영문, 숫자, 특수문자를 포함하여 8자 이상이어야 합니다." : "",
    passwordConfirm: form.passwordConfirm && form.password !== form.passwordConfirm ? "비밀번호가 일치하지 않습니다." : "",
  };

  const update = (key: keyof typeof form, value: string | boolean) =>
    setForm((prev) => ({ ...prev, [key]: value }));
  const markTouched = (field: string) => setTouched((prev) => ({ ...prev, [field]: true }));

  async function handleSubmit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (isSubmitting) return;
    setMessage("");
    setIsSubmitting(true);
    try {
      if (form.password !== form.passwordConfirm) throw new Error("비밀번호 확인이 일치하지 않습니다.");
      if (!form.isAgeOver14 || !form.termsAgreed || !form.privacyAgreed) {
        throw new Error("필수 약관에 모두 동의해 주세요.");
      }
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.message ?? "회원가입에 실패했습니다.");
      setIsComplete(true);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "요청에 실패했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthShell subtitle="모임을 더 가깝게, 일상을 더 특별하게" maxWidth="max-w-[420px]">
      {isComplete ? (
        <div className="rounded-[2rem] border border-brand-border-muted bg-white p-10 text-center shadow-premium-lg">
          <CheckCircle2 className="mx-auto h-14 w-14 text-brand-purple" />
          <h1 className="mt-5 text-3xl font-extrabold">회원가입 완료</h1>
          <p className="mt-3 text-brand-text-muted">이제 모임을 만들고 대시보드에서 모아볼 수 있습니다.</p>
          <div className="mt-8 grid gap-3">
            <Link href={redirectUrl} className="inline-flex h-12 items-center justify-center rounded-xl bg-brand-purple font-bold text-white">
              {redirectUrl === "/dashboard" ? "대시보드로 이동" : "이전 화면으로 계속하기"}
            </Link>
            <Link href="/schedule/create" className="inline-flex h-12 items-center justify-center rounded-xl border border-brand-border-muted font-bold text-brand-purple hover:bg-brand-bg-light">
              바로 모임 만들기
            </Link>
          </div>
        </div>
      ) : (
        <>
          <InAppBrowserBanner featureLabel="Google 간편 가입" highlighted={highlightInApp} className="mb-6" />
          <SocialLoginList onBlockedInApp={() => setHighlightInApp(true)} />
          <div className="my-8 h-px bg-brand-border-gray" />

          <form onSubmit={handleSubmit} className="grid gap-4">
            {(
              [
                ["email", "이메일", "email", "email"],
                ["phoneNumber", "전화번호", "tel", "tel"],
                ["nickname", "닉네임", "text", "nickname"],
              ] as const
            ).map(([id, label, type, autoComplete]) => (
              <label key={id} htmlFor={id} className="grid gap-1.5 text-base font-bold">
                {label}
                <input
                  id={id}
                  type={type}
                  value={form[id]}
                  onChange={(e) => update(id, e.target.value)}
                  onBlur={() => markTouched(id)}
                  autoComplete={autoComplete}
                  required
                  className={cn("moim-input", touched[id] && errors[id] && "border-destructive")}
                />
                {touched[id] && errors[id] && (
                  <span className="text-sm font-semibold text-destructive">{errors[id]}</span>
                )}
              </label>
            ))}

            <PasswordField
              id="password"
              label="비밀번호"
              value={form.password}
              onChange={(v) => update("password", v)}
              onBlur={() => markTouched("password")}
              error={touched.password ? errors.password : ""}
            />
            <PasswordField
              id="passwordConfirm"
              label="비밀번호 확인"
              value={form.passwordConfirm}
              onChange={(v) => update("passwordConfirm", v)}
              onBlur={() => markTouched("passwordConfirm")}
              error={touched.passwordConfirm ? errors.passwordConfirm : ""}
            />

            <TermsFieldset values={form} onChange={(k, v) => update(k, v)} />
            {message && <p role="alert" className="text-sm text-destructive">{message}</p>}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-brand-purple-light px-7 text-base font-semibold text-white shadow-sm hover:bg-brand-purple disabled:opacity-70"
            >
              {isSubmitting ? "가입 중" : "회원가입"}
            </button>
          </form>

          <p className="mt-6 text-center text-lg font-semibold text-brand-text-secondary">
            계정이 있으신가요? <Link href="/login" className="text-brand-purple">로그인</Link>
          </p>
        </>
      )}
    </AuthShell>
  );
}
