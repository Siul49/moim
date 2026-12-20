"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Mail } from "lucide-react";
import { AuthShell } from "@/components/moim/AuthShared";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.message ?? "요청 처리에 실패했습니다.");
      setIsSent(true);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "요청에 실패했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthShell subtitle="가입하신 이메일 주소로 비밀번호 재설정 링크를 보내드립니다" maxWidth="max-w-[420px]">
      {isSent ? (
        <div className="rounded-3xl border border-brand-border-muted bg-white p-8 text-center shadow-premium-lg">
          <CheckCircle2 className="mx-auto h-12 w-12 text-brand-purple" />
          <h1 className="mt-4 text-2xl font-extrabold">메일을 확인해 주세요</h1>
          <p className="mt-3 text-sm leading-relaxed text-brand-text-secondary">
            <strong>{email}</strong>로 재설정 링크를 발송했습니다.
          </p>
          <Link href="/login" className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-xl bg-brand-purple font-bold text-white">
            로그인으로 돌아가기
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid gap-4">
          <label htmlFor="email" className="grid gap-1.5 text-base font-bold">
            이메일
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="example@email.com"
              className="moim-input"
              required
            />
          </label>
          {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-purple text-base font-semibold text-white hover:bg-brand-purple-hover disabled:opacity-70"
          >
            <Mail className="h-4 w-4" />
            {isSubmitting ? "전송 중..." : "재설정 메일 보내기"}
          </button>
          <p className="mt-4 text-center text-sm font-semibold text-brand-text-secondary">
            <Link href="/login" className="text-brand-purple hover:underline">로그인으로 돌아가기</Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
