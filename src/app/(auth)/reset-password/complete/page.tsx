"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { AuthShell, PasswordField } from "@/components/moim/AuthShared";
import { validatePassword } from "@/features/auth/auth.schema";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordCompletePage() {
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [touched, setTouched] = useState({ password: false, passwordConfirm: false });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const { data: { session } } = await createClient().auth.getSession();
        if (!session) setMessage("인증 세션이 만료되었거나 올바르지 않습니다. 다시 시도해 주세요.");
      } catch {
        // ignore
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, []);

  const pwError = password && !validatePassword(password)
    ? "비밀번호는 영문, 숫자, 특수문자를 포함하여 8자 이상이어야 합니다."
    : "";
  const confirmError = passwordConfirm && password !== passwordConfirm ? "비밀번호가 일치하지 않습니다." : "";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (password !== passwordConfirm) return setMessage("비밀번호 확인이 일치하지 않습니다.");
    if (pwError) return setMessage("비밀번호가 안전 규격에 맞지 않습니다.");

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("세션이 만료되었습니다. 비밀번호 찾기를 다시 진행해 주세요.");

      const res = await fetch("/api/auth/reset-password/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ password }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.message ?? "비밀번호 업데이트에 실패했습니다.");
      await supabase.auth.signOut();
      setIsComplete(true);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "비밀번호 업데이트 실패");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthShell subtitle="새 비밀번호를 입력해 재설정을 완료하세요" maxWidth="max-w-[420px]">
      {isComplete ? (
        <div className="rounded-3xl border border-brand-border-muted bg-white p-8 text-center shadow-premium-lg">
          <CheckCircle2 className="mx-auto h-12 w-12 text-brand-purple" />
          <h1 className="mt-4 text-2xl font-extrabold">비밀번호 변경 완료</h1>
          <Link href="/login" className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-xl bg-brand-purple font-bold text-white">
            로그인하기
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid gap-4">
          <PasswordField
            id="password"
            label="새 비밀번호"
            value={password}
            onChange={setPassword}
            onBlur={() => setTouched((p) => ({ ...p, password: true }))}
            error={touched.password ? pwError : ""}
          />
          <PasswordField
            id="passwordConfirm"
            label="새 비밀번호 확인"
            value={passwordConfirm}
            onChange={setPasswordConfirm}
            onBlur={() => setTouched((p) => ({ ...p, passwordConfirm: true }))}
            error={touched.passwordConfirm ? confirmError : ""}
          />
          {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-brand-purple text-base font-semibold text-white hover:bg-brand-purple-hover disabled:opacity-70"
          >
            {isSubmitting ? "변경 중..." : "비밀번호 변경"}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
