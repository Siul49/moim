"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { HelpCircle, Home, ListChecks, Menu, Settings, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";

const GUEST_NAV = [{ href: "/schedule/create", label: "모임 만들기", icon: Users }];
const AUTH_NAV = [
  { href: "/", label: "홈", icon: Home },
  { href: "/dashboard/meetings", label: "내 모임", icon: ListChecks },
  { href: "/schedule/create", label: "모임 만들기", icon: Users },
];

const resolveActive = (p: string) =>
  p === "/" || p === "/dashboard" ? "/" : p.startsWith("/dashboard/meetings") ? "/dashboard/meetings" : p.startsWith("/schedule/create") ? "/schedule/create" : "";

export function MoimTopBar({ closeHref, help = false, activeHref }: { closeHref?: string; help?: boolean; activeHref?: string }) {
  const pathname = usePathname() ?? "";
  const active = activeHref ?? resolveActive(pathname);
  const [isOpen, setIsOpen] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [user, setUser] = useState<{ nickname: string; email: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => { if (mounted) setUser(data?.success && data.user ? data.user : null); })
      .catch(() => { if (mounted) setUser(null); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  const navItems = user ? AUTH_NAV : GUEST_NAV;
  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setUser(null); setShowDropdown(false); window.location.href = "/";
    } catch (e) { console.error("[Logout Error]:", e); }
  };

  return (
    <header className="relative z-50 border-b border-brand-border-muted bg-brand-bg-light">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <div className="flex items-center gap-5">
          {closeHref && <Link href={closeHref} aria-label="닫기" className="inline-flex h-9 w-9 items-center justify-center"><X className="h-5 w-5" /></Link>}
          <Link href="/" className="text-2xl font-extrabold text-brand-purple">MOIM</Link>
        </div>

        {help ? <HelpCircle className="h-6 w-6 text-brand-text-secondary" /> : (
          <>
            <nav className="hidden items-center gap-5 text-brand-text-secondary sm:flex">
              {navItems.map((item) => (
                <Link key={item.href} href={item.href} className={cn("inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold no-underline", item.href === active ? "bg-brand-purple-ring text-brand-purple" : "hover:bg-brand-bg-muted hover:text-brand-purple")}>
                  <item.icon className="h-4 w-4" /><span>{item.label}</span>
                </Link>
              ))}
              {loading ? <div className="h-10 w-10 animate-pulse rounded-full bg-brand-bg-muted" /> : user ? (
                <div className="relative">
                  <button type="button" aria-label="사용자 메뉴" onClick={() => setShowDropdown((v) => !v)} className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-brand-purple-dark bg-brand-purple text-lg font-semibold text-white">
                    {user.nickname ? user.nickname[0] : "유"}
                  </button>
                  {showDropdown && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setShowDropdown(false)} />
                      <div className="absolute right-0 z-20 mt-2.5 w-60 rounded-2xl border border-brand-border-muted bg-white p-5 shadow-premium-lg">
                        <div className="border-b border-brand-border-muted pb-3">
                          <p className="text-base font-extrabold">{user.nickname}</p>
                          <p className="mt-0.5 truncate text-xs font-semibold text-brand-text-muted">{user.email}</p>
                        </div>
                        <div className="grid gap-1.5 pt-3">
                          <Link href="/dashboard/meetings" onClick={() => setShowDropdown(false)} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold text-brand-text-secondary hover:bg-brand-bg-muted"><ListChecks className="h-4 w-4" />내 모임 관리</Link>
                          <Link href="/dashboard/settings" onClick={() => setShowDropdown(false)} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold text-brand-text-secondary hover:bg-brand-bg-muted"><Settings className="h-4 w-4" />설정</Link>
                          <button type="button" onClick={handleLogout} className="flex w-full items-center rounded-xl px-3 py-2 text-left text-sm font-bold text-destructive hover:bg-destructive/5">로그아웃</button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <Link href="/login" className="rounded-xl px-4 py-2 text-sm font-bold text-brand-purple hover:bg-brand-bg-muted no-underline">로그인</Link>
              )}
            </nav>
            <button type="button" onClick={() => setIsOpen((v) => !v)} className="inline-flex h-10 w-10 items-center justify-center rounded-lg sm:hidden" aria-expanded={isOpen} aria-label="메뉴 토글">
              {isOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </>
        )}
      </div>

      {!help && isOpen && (
        <nav className="absolute left-0 right-0 border-b border-brand-border-muted bg-brand-bg-light px-6 py-4 shadow-lg sm:hidden">
          <div className="grid gap-3">
            {navItems.map((item) => (
              <Link key={item.href} href={item.href} onClick={() => setIsOpen(false)} className={cn("flex items-center gap-4 rounded-xl p-3 font-semibold", item.href === active ? "bg-brand-purple-ring text-brand-purple" : "text-brand-text-secondary")}>
                <item.icon className="h-5 w-5" /><span>{item.label}</span>
              </Link>
            ))}
            {!loading && (
              <div className="mt-2 border-t border-brand-border-muted pt-3">
                {user ? (
                  <div className="flex items-center justify-between px-3 py-2">
                    <div className="min-w-0 flex-1 pr-3"><p className="truncate text-sm font-extrabold">{user.nickname}</p><p className="truncate text-xs text-brand-text-muted">{user.email}</p></div>
                    <button type="button" onClick={() => { handleLogout(); setIsOpen(false); }} className="rounded-lg bg-destructive/10 px-3 py-1.5 text-xs font-bold text-destructive">로그아웃</button>
                  </div>
                ) : (
                  <Link href="/login" onClick={() => setIsOpen(false)} className="flex items-center justify-center rounded-xl bg-brand-purple py-2.5 text-sm font-bold text-white">로그인</Link>
                )}
              </div>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
