"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  HelpCircle,
  Home,
  ListChecks,
  Menu,
  Settings,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "홈으로 가기", icon: Home },
  { href: "/dashboard/meetings", label: "내 모임", icon: ListChecks },
  { href: "/calendar/connect", label: "캘린더 등록하기", icon: CalendarDays },
  { href: "/schedule/create", label: "모임 만들기", icon: Users },
  { href: "/dashboard/settings", label: "설정", icon: Settings },
];

function resolveActiveNavHref(pathname: string): string {
  if (pathname === "/" || pathname === "/dashboard") return "/";
  if (pathname.startsWith("/dashboard/meetings")) return "/dashboard/meetings";
  if (pathname.startsWith("/dashboard/settings")) return "/dashboard/settings";
  if (pathname.startsWith("/calendar")) return "/calendar/connect";
  if (pathname.startsWith("/schedule/create")) return "/schedule/create";
  return "";
}

export function MoimTopBar({
  closeHref,
  help = false,
  activeHref,
}: {
  closeHref?: string;
  help?: boolean;
  activeHref?: string;
}) {
  const pathname = usePathname() ?? "";
  const resolvedActiveHref = activeHref ?? resolveActiveNavHref(pathname);
  const [isOpen, setIsOpen] = useState(false);
  const [user, setUser] = useState<{ nickname: string; email: string } | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [showDropdown, setShowDropdown] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => {
        if (res.ok) return res.json();
        throw new Error();
      })
      .then((data) => {
        if (data.success && data.user) {
          setUser(data.user);
        } else {
          setUser(null);
        }
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setUser(null);
      setShowDropdown(false);
      window.location.href = "/";
    } catch (e) {
      console.error("[Logout Error]:", e);
    }
  };

  return (
    <header className="relative border-b border-brand-border-muted bg-brand-bg-light z-50">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <div className="flex items-center gap-5">
          {closeHref ? (
            <Link
              href={closeHref}
              aria-label="닫기"
              className="inline-flex h-9 w-9 items-center justify-center text-brand-text-primary"
            >
              <X className="h-5 w-5" />
            </Link>
          ) : null}
          <Link href="/" className="text-2xl font-extrabold text-brand-purple">
            MOIM
          </Link>
        </div>

        {help ? (
          <HelpCircle className="h-6 w-6 text-brand-text-secondary" />
        ) : (
          <>
            <nav className="hidden items-center gap-7 text-brand-text-secondary sm:flex">
              {NAV_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label={item.label}
                  className={cn(
                    "group relative inline-flex items-center justify-center rounded-full p-2 transition-all duration-200 hover:scale-110 active:scale-95",
                    item.href === resolvedActiveHref
                      ? "text-brand-purple"
                      : "text-brand-text-secondary hover:text-brand-purple",
                  )}
                  onClick={(e) => {
                    if (item.href === "#") e.preventDefault();
                  }}
                >
                  <item.icon className="h-6 w-6" />
                  <span className="pointer-events-none absolute top-full mt-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-gray-800 px-2.5 py-1 text-[11px] font-bold text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
                    {item.label}
                  </span>
                </Link>
              ))}

              {loading ? (
                <div className="h-10 w-10 animate-pulse rounded-full bg-brand-bg-muted border border-brand-border-muted" />
              ) : user ? (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowDropdown(!showDropdown)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-brand-purple text-lg font-semibold text-white transition-all hover:scale-105 active:scale-95 shadow-sm border border-brand-purple-dark"
                  >
                    {user.nickname ? user.nickname[0] : "유"}
                  </button>
                  {showDropdown && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setShowDropdown(false)}
                      />
                      <div className="absolute right-0 mt-2.5 w-60 rounded-2xl border border-brand-border-muted bg-white p-5 shadow-premium-lg z-20 animate-in fade-in-50 slide-in-from-top-1 duration-200">
                        <div className="border-b border-brand-border-muted pb-3">
                          <p className="font-extrabold text-brand-text-primary text-base">
                            {user.nickname}
                          </p>
                          <p className="text-xs font-semibold text-brand-text-muted mt-0.5 truncate">
                            {user.email}
                          </p>
                        </div>
                        <div className="grid gap-1.5 pt-3">
                          <Link
                            href="/dashboard/meetings"
                            onClick={() => setShowDropdown(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold text-brand-text-secondary hover:bg-brand-bg-muted hover:text-brand-purple transition-colors"
                          >
                            <ListChecks className="h-4 w-4" />
                            내 모임 관리
                          </Link>
                          <Link
                            href="/calendar/connect"
                            onClick={() => setShowDropdown(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold text-brand-text-secondary hover:bg-brand-bg-muted hover:text-brand-purple transition-colors"
                          >
                            <CalendarDays className="h-4 w-4" />
                            캘린더 연동 관리
                          </Link>
                          <Link
                            href="/dashboard/settings"
                            onClick={() => setShowDropdown(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold text-brand-text-secondary hover:bg-brand-bg-muted hover:text-brand-purple transition-colors"
                          >
                            <Settings className="h-4 w-4" />
                            설정
                          </Link>
                          <button
                            type="button"
                            onClick={handleLogout}
                            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold text-destructive hover:bg-destructive/5 transition-colors text-left"
                          >
                            로그아웃
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <Link
                  href="/login"
                  className="inline-block rounded-xl text-sm font-bold text-brand-purple hover:text-brand-purple-hover hover:scale-105 active:scale-95 transition-all duration-200 px-5 py-2 no-underline"
                >
                  로그인
                </Link>
              )}
            </nav>

            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-brand-text-secondary hover:scale-110 active:scale-95 transition-all duration-200 sm:hidden"
              aria-expanded={isOpen}
              aria-label="메뉴 토글"
            >
              {isOpen ? (
                <X className="h-6 w-6" />
              ) : (
                <Menu className="h-6 w-6" />
              )}
            </button>
          </>
        )}
      </div>

      {!help && isOpen && (
        <nav className="absolute left-0 right-0 border-b border-brand-border-muted bg-brand-bg-light px-6 py-4 shadow-lg sm:hidden">
          <div className="grid gap-3">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={(e) => {
                  if (item.href === "#") {
                    e.preventDefault();
                    return;
                  }
                  setIsOpen(false);
                }}
                className={cn(
                  "flex items-center gap-4 rounded-xl p-3 font-semibold transition-colors hover:bg-brand-bg-muted",
                  item.href === resolvedActiveHref
                    ? "bg-brand-purple-ring text-brand-purple"
                    : "text-brand-text-secondary",
                )}
              >
                <item.icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            ))}

            {!loading && (
              <div className="mt-2 border-t border-brand-border-muted pt-3">
                {user ? (
                  <div className="flex items-center justify-between px-3 py-2">
                    <div className="min-w-0 flex-1 pr-3">
                      <p className="font-extrabold text-brand-text-primary truncate text-sm">
                        {user.nickname}
                      </p>
                      <p className="text-xs text-brand-text-muted truncate">
                        {user.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        handleLogout();
                        setIsOpen(false);
                      }}
                      className="rounded-lg bg-destructive/10 px-3 py-1.5 text-xs font-bold text-destructive hover:bg-destructive/20 shrink-0"
                    >
                      로그아웃
                    </button>
                  </div>
                ) : (
                  <Link
                    href="/login"
                    onClick={() => setIsOpen(false)}
                    className="flex items-center justify-center rounded-xl bg-brand-purple py-2.5 text-sm font-bold text-white hover:bg-brand-purple-hover transition-all active:scale-[0.98]"
                  >
                    로그인
                  </Link>
                )}
              </div>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
