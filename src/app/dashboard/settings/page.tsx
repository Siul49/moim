"use client";

import { useEffect, useMemo, useState } from "react";
import { Save, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (
    typeof err === "object" &&
    err !== null &&
    "message" in err &&
    typeof (err as { message: unknown }).message === "string" &&
    (err as { message: string }).message
  ) {
    return (err as { message: string }).message;
  }
  return fallback;
}

export default function DashboardSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [email, setEmail] = useState("");
  const [nickname, setNickname] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);

  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    async function loadProfile() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }

      setEmail(user.email || "");

      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();

      if (profile) {
        setNickname(profile.nickname || user.user_metadata?.nickname || "");
        setPhoneNumber(profile.phone_number || "");
      } else {
        setNickname(user.user_metadata?.nickname || "");
      }

      setLoading(false);
    }

    loadProfile();
  }, [supabase]);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (updating) return;

    setUpdating(true);
    setMessage("");
    setMessageIsError(false);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("사용자 정보를 찾을 수 없습니다.");

      const { error: profileError } = await supabase
        .from("profiles")
        .update({
          email,
          nickname,
          phone_number: phoneNumber,
          updated_at: new Date().toISOString(),
        })
        .eq("id", user.id)
        .select("id")
        .single();

      if (profileError) throw profileError;

      const { error: userError } = await supabase.auth.updateUser({
        data: { nickname },
      });

      if (userError) throw userError;

      setMessage("프로필 설정이 저장되었습니다.");
      setMessageIsError(false);
    } catch (err) {
      console.error(err);
      setMessage(getErrorMessage(err, "업데이트 중 오류가 발생했습니다."));
      setMessageIsError(true);
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <span className="h-6 w-6 rounded-full border-2 border-brand-purple border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-brand-text-primary">
          계정 설정
        </h1>
        <p className="mt-1 text-xs text-brand-text-muted">
          모임에서 기본으로 표시되는 이름과 연락처 정보를 관리합니다.
        </p>
      </div>

      {message ? (
        <div
          role="alert"
          className={`rounded-xl p-4 text-xs font-bold ${
            messageIsError
              ? "border border-red-100 bg-red-50 text-red-600"
              : "border border-green-100 bg-green-50 text-green-600"
          }`}
        >
          {message}
        </div>
      ) : null}

      <form onSubmit={handleUpdateProfile} className="space-y-6">
        <div className="space-y-4 rounded-[1.5rem] border border-brand-border-muted bg-white p-6 shadow-premium">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-extrabold text-brand-text-primary">
            <User className="h-4 w-4 text-brand-purple" />내 프로필 설정
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 text-xs font-bold text-brand-text-secondary">
              이메일 주소 (수정 불가)
              <input
                type="email"
                value={email}
                disabled
                className="moim-input cursor-not-allowed bg-brand-bg-light/50 text-sm text-brand-text-muted"
              />
            </label>

            <label className="grid gap-2 text-xs font-bold text-brand-text-secondary">
              닉네임
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="닉네임을 입력하세요"
                className="moim-input text-sm font-normal"
                required
              />
            </label>

            <label className="grid gap-2 text-xs font-bold text-brand-text-secondary sm:col-span-2">
              전화번호
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="010-1234-5678"
                className="moim-input text-sm font-normal"
              />
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={updating}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-purple px-6 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-purple-hover disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {updating ? "저장 중..." : "프로필 저장"}
          </button>
        </div>
      </form>
    </div>
  );
}
