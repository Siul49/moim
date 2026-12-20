"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, Eye, EyeOff, X } from "lucide-react";
import { useInAppBrowserInfo } from "@/components/moim/InAppBrowserBanner";
import { readSafeRedirectFromSearch } from "@/lib/auth/safe-redirect";
import { shouldWarnOAuthInApp } from "@/lib/browser/in-app-browser";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export type AuthProviderType = "kakao" | "google" | "naver" | "apple";
export type TermsKey = "isAgeOver14" | "termsAgreed" | "privacyAgreed" | "marketingAgreed" | "eventSmsAgreed";
export type TermsState = Record<TermsKey, boolean>;

const TERMS_ITEMS: Array<[TermsKey, string, "필수" | "선택", string]> = [
  ["isAgeOver14", "만 14세 이상입니다", "필수", "정보통신망법에 따라 만 14세 이상만 회원가입할 수 있습니다."],
  ["termsAgreed", "이용약관", "필수", "MOIM 일정 조율 서비스 이용 조건 및 회원·서비스 간 권리와 의무를 규정합니다."],
  ["privacyAgreed", "개인정보수집 및 이용동의", "필수", "회원 식별과 모임 내역 관리를 위해 이메일·닉네임·전화번호를 수집하며 탈퇴 시 즉시 파기합니다."],
  ["marketingAgreed", "개인정보 마케팅 활용 동의", "선택", "신규 기능 안내와 설문조사 알림에 활용되며 미동의 시에도 이용할 수 있습니다."],
  ["eventSmsAgreed", "이벤트, 쿠폰 및 SMS 등 수신", "선택", "이벤트·혜택 알림 수신 동의이며 언제든 철회할 수 있습니다."],
];

const PROVIDER_META: Record<AuthProviderType, { label: string; style: string; iconPath: ReactNode }> = {
  kakao: { label: "카카오로 시작하기", style: "bg-[#fee500] text-[#191919]", iconPath: <path d="M12 3c-4.97 0-9 3.185-9 7.115 0 2.557 1.707 4.8 4.27 6.054-.277.96-.997 3.456-1.042 3.636-.06.24.08.24.17.18.07-.05 1.124-.763 3.12-2.112.805.112 1.637.172 2.482.172 4.97 0 9-3.185 9-7.115S16.97 3 12 3z" /> },
  google: {
    label: "구글로 시작하기",
    style: "border border-brand-border-gray bg-white text-brand-text-primary shadow-sm",
    iconPath: (
      <>
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
      </>
    ),
  },
  naver: { label: "네이버로 시작하기", style: "bg-[#03c75a] text-white", iconPath: <path d="M16.273 19.167L7.697 6.782V19.17H3V4.83h4.727L16.303 17.21V4.83H21v14.337z" /> },
  apple: { label: "Apple로 시작하기", style: "bg-[#171717] text-white", iconPath: <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 4.17c.66-.81 1.11-1.93.99-3.06-1 .04-2.22.67-2.94 1.52-.63.73-1.18 1.87-1.03 2.97 1.12.09 2.28-.58 2.98-1.43z" /> },
};

export function AuthShell({ subtitle, maxWidth = "max-w-[440px]", children }: { subtitle: string; maxWidth?: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-white px-6 py-14 text-brand-text-primary">
      <section className={cn("mx-auto flex min-h-[calc(100vh-7rem)] w-full flex-col justify-center", maxWidth)}>
        <div className="mb-10 text-center">
          <Link href="/" className="text-6xl font-extrabold text-brand-purple">MOIM</Link>
          <p className="mt-4 text-lg font-semibold text-brand-text-secondary">{subtitle}</p>
        </div>
        {children}
      </section>
    </main>
  );
}

export function PasswordField({ id, label, value, onChange, onBlur, error, placeholder, autoComplete = "new-password", labelExtra }: {
  id: string; label: string; value: string; onChange: (value: string) => void; onBlur?: () => void; error?: string; placeholder?: string; autoComplete?: string; labelExtra?: ReactNode;
}) {
  const [show, setShow] = useState(false);
  return (
    <label htmlFor={id} className="grid gap-1.5 text-base font-bold">
      <span className="flex items-center justify-between">{label}{labelExtra}</span>
      <span className="relative">
        <input id={id} type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} placeholder={placeholder} autoComplete={autoComplete} required className={cn("moim-input pr-12", error && "border-destructive")} />
        <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-4 top-1/2 -translate-y-1/2 text-brand-text-light">
          {show ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
        </button>
      </span>
      {error && <span className="text-sm font-semibold text-destructive">{error}</span>}
    </label>
  );
}

export function SocialLoginList({ lastProvider, onBlockedInApp }: { lastProvider?: string | null; onBlockedInApp?: (appLabel: string | null) => void }) {
  const inApp = useInAppBrowserInfo();
  async function handleOAuth(provider: "kakao" | "google" | "apple") {
    if (shouldWarnOAuthInApp(provider, inApp)) return onBlockedInApp?.(inApp.appLabel);
    const next = readSafeRedirectFromSearch(window.location.search, "/dashboard");
    try {
      const { error } = await createClient().auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}/api/auth/callback?next=${encodeURIComponent(next)}` },
      });
      if (error) throw error;
    } catch (err) {
      console.error(`${provider} 로그인 에러:`, err);
    }
  }

  return (
    <div className="grid gap-3.5">
      {(["kakao", "google", "naver", "apple"] as AuthProviderType[]).map((provider) => {
        const meta = PROVIDER_META[provider];
        const cls = cn("relative inline-flex h-14 items-center justify-center gap-3 rounded-xl text-lg font-bold transition-all hover:opacity-90", meta.style);
        const inner = (
          <>
            <svg className="h-5 w-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill={provider === "google" ? "none" : "currentColor"}>{meta.iconPath}</svg>
            {meta.label}
            {lastProvider === provider && <span className="absolute -right-2 -top-2 flex h-5 items-center rounded-full bg-brand-purple-light px-2.5 text-xs font-bold text-white shadow-sm">최근 사용</span>}
          </>
        );
        return provider === "naver" ? <a key={provider} href="/api/auth/naver/login" className={cls}>{inner}</a> : <button key={provider} type="button" onClick={() => handleOAuth(provider)} className={cls}>{inner}</button>;
      })}
    </div>
  );
}

export function TermsFieldset({ values, onChange }: { values: TermsState; onChange: (key: TermsKey, checked: boolean) => void }) {
  const [activeKey, setActiveKey] = useState<TermsKey | null>(null);
  const activeItem = TERMS_ITEMS.find(([k]) => k === activeKey);
  useEffect(() => {
    if (!activeKey) return;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [activeKey]);

  return (
    <>
      <fieldset className="rounded-lg border border-brand-border-gray p-5">
        <legend className="px-1 text-lg font-bold">약관 동의</legend>
        <div className="grid gap-3.5">
          {TERMS_ITEMS.map(([key, label, req]) => (
            <div key={key} className="flex items-center justify-between gap-3 text-base font-semibold text-brand-text-secondary">
              <label className="flex cursor-pointer items-center gap-3">
                <input type="checkbox" checked={values[key]} onChange={(e) => onChange(key, e.target.checked)} required={req === "필수"} className="h-5 w-5 rounded border-brand-border-gray" />
                {label}<span className="text-brand-purple-light">({req})</span>
              </label>
              <button type="button" onClick={() => setActiveKey(key)} className="rounded p-1 text-brand-text-light"><ChevronRight className="h-5 w-5" /></button>
            </div>
          ))}
        </div>
      </fieldset>
      {activeItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-6 backdrop-blur-sm">
          <div className="absolute inset-0" onClick={() => setActiveKey(null)} />
          <div className="relative z-10 w-full max-w-[480px] rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-brand-border-muted pb-4">
              <h2 className="text-xl font-extrabold">{activeItem[1]}</h2>
              <button type="button" onClick={() => setActiveKey(null)} className="rounded-lg p-1 text-brand-text-light"><X className="h-6 w-6" /></button>
            </div>
            <p className="mt-4 max-h-[280px] overflow-y-auto whitespace-pre-wrap text-base leading-7 text-brand-text-secondary">{activeItem[3]}</p>
            <button type="button" onClick={() => setActiveKey(null)} className="mt-6 h-12 w-full rounded-xl bg-brand-purple-light font-bold text-white">확인</button>
          </div>
        </div>
      )}
    </>
  );
}
