"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(
      JSON.stringify({
        event: "client_error_boundary",
        digest: error.digest ?? null,
        errorName: error.name,
        message: error.message,
        timestamp: new Date().toISOString(),
      }),
    );
  }, [error]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#FFFDF7] px-4 py-12 text-[#1F1F1F]">
      <div className="w-full max-w-md rounded-2xl border border-black/10 bg-white p-8 text-center shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-600">
          일시적인 오류
        </p>
        <h1 className="mt-2 text-2xl font-bold">
          화면을 불러오는 중 문제가 발생했습니다
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-neutral-600">
          잠시 후 다시 시도해 주세요. 문제가 계속되면 홈으로 이동해 처음부터
          다시 진행할 수 있습니다.
        </p>
        {error.digest && (
          <p className="mt-3 font-mono text-xs text-neutral-400">
            오류 코드: {error.digest}
          </p>
        )}
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center justify-center rounded-xl bg-[#FEE500] px-5 py-3 text-sm font-semibold text-[#191919] transition hover:brightness-95"
          >
            다시 시도
          </button>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl border border-black/10 bg-white px-5 py-3 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-50"
          >
            홈으로 이동
          </Link>
        </div>
      </div>
    </main>
  );
}
