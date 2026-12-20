"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { AuthShell, PasswordField, SocialLoginList } from "@/components/moim/AuthShared";
import { InAppBrowserBanner } from "@/components/moim/InAppBrowserBanner";
import { readSafeRedirectFromSearch } from "@/lib/auth/safe-redirect";

export default function LoginPage() {
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [lastProvider, setLastProvider] = useState<string | null>(null);
  const [highlightInApp, setHighlightInApp] = useState(false);

  useEffect(() => {
    const found = document.cookie.split("; ").find((r) => r.startsWith("last_login_provider="));
    if (found) setLastProvider(found.split("=")[1]);
  }, []);

  async function handleSubmit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (isSubmitting) return;
    setMessage("");
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ loginId, password, remember }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.message ?? "로그인에 실패했습니다.");
      window.location.href = readSafeRedirectFromSearch(window.location.search, "/dashboard");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "요청에 실패했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthShell subtitle="모임을 더 가깝게, 일상을 더 특별하게" maxWidth="max-w-[480px]">
      <InAppBrowserBanner featureLabel="Google 로그인" highlighted={highlightInApp} className="mb-6" />

      <form onSubmit={handleSubmit} className="grid gap-3.5">
        <label htmlFor="loginId" className="grid gap-1.5 text-base font-bold">
          이메일
          <input
            id="loginId"
            value={loginId}
            onChange={(e) => setLoginId(e.target.value)}
            placeholder="example@email.com"
            className="moim-input"
            autoComplete="username"
            required
          />
        </label>

        <PasswordField
          id="password"
          label="비밀번호"
          value={password}
          onChange={setPassword}
          placeholder="••••••••"
          autoComplete="current-password"
          labelExtra={
            <Link href="/forgot-password" className="text-sm text-brand-purple hover:underline">
              비밀번호 찾기
            </Link>
          }
        />

        <label className="mt-1 flex items-center gap-2 text-sm font-semibold text-brand-text-secondary">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="h-4.5 w-4.5 rounded border-brand-border-gray accent-brand-purple"
          />
          로그인 유지
        </label>

        {message && <p role="alert" className="text-sm text-destructive">{message}</p>}

        <div className="relative w-full">
          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-4 inline-flex h-12 w-full items-center justify-center rounded-xl bg-brand-purple px-7 text-base font-semibold text-white shadow-sm hover:bg-brand-purple-hover disabled:opacity-70"
          >
            {isSubmitting ? "로그인 중" : "로그인"}
          </button>
          {lastProvider === "local" && (
            <span className="absolute -right-2 top-1.5 flex h-5 items-center rounded-full bg-brand-purple-light px-2.5 text-xs font-bold text-white shadow-sm">
              최근 사용
            </span>
          )}
        </div>
      </form>

      <div className="my-6 flex items-center gap-6 text-sm font-semibold text-brand-text-light">
        <div className="h-px flex-1 bg-brand-border-gray" />또는<div className="h-px flex-1 bg-brand-border-gray" />
      </div>

      <SocialLoginList
        lastProvider={lastProvider}
        onBlockedInApp={(appLabel) => {
          setHighlightInApp(true);
          setMessage(`${appLabel ?? "인앱 브라우저"}에서는 Google 로그인이 차단됩니다. 기본 브라우저로 열어 주세요.`);
        }}
      />

      <p className="mt-10 text-center text-lg font-semibold text-brand-text-secondary">
        아직 계정이 없으신가요? <Link href="/signup" className="text-brand-purple">회원가입</Link>
      </p>
    </AuthShell>
  );
}
