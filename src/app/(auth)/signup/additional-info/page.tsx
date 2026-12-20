"use client";

import { FormEvent, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { AuthShell, TermsFieldset } from "@/components/moim/AuthShared";

export default function SignupAdditionalInfoPage() {
  const [form, setForm] = useState({
    phoneNumber: "",
    isAgeOver14: false,
    termsAgreed: false,
    privacyAgreed: false,
    marketingAgreed: false,
    eventSmsAgreed: false,
  });
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setMessage("");
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/auth/profile/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.message ?? "추가 정보 저장에 실패했습니다.");
      window.location.href = "/dashboard";
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "요청에 실패했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthShell subtitle="마지막 정보만 확인하면 바로 모임을 만들 수 있어요" maxWidth="max-w-[420px]">
      <div className="mb-8 flex items-center gap-3 rounded-lg border border-brand-border-muted bg-brand-bg-light p-4">
        <CheckCircle2 className="h-6 w-6 shrink-0 text-brand-purple" />
        <p className="text-base font-semibold text-brand-text-secondary">소셜 계정 연결이 완료되었습니다.</p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-6">
        <label className="grid gap-2 text-lg font-bold">
          전화번호
          <input
            value={form.phoneNumber}
            onChange={(e) => setForm((p) => ({ ...p, phoneNumber: e.target.value }))}
            placeholder="010-0000-0000"
            className="moim-input"
            autoComplete="tel"
            required
          />
        </label>

        <TermsFieldset values={form} onChange={(k, v) => setForm((p) => ({ ...p, [k]: v }))} />
        {message && <p role="alert" className="text-sm text-destructive">{message}</p>}

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-brand-purple-light px-7 text-base font-semibold text-white hover:bg-brand-purple disabled:opacity-70"
        >
          {isSubmitting ? "저장 중" : "가입 완료하고 시작하기"}
        </button>
      </form>
    </AuthShell>
  );
}
