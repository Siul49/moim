import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-[#FFFDF7] px-4 py-12 text-[#1F1F1F]">
      <div className="w-full max-w-md rounded-2xl border border-black/10 bg-white p-8 text-center shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-600">
          404
        </p>
        <h1 className="mt-2 text-2xl font-bold">페이지를 찾을 수 없습니다</h1>
        <p className="mt-3 text-sm leading-relaxed text-neutral-600">
          삭제된 모임 링크이거나 주소가 잘못 입력되었습니다. 링크를 다시
          확인하거나 새 모임을 만들어 주세요.
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Link
            href="/schedule/create"
            className="inline-flex items-center justify-center rounded-xl bg-[#FEE500] px-5 py-3 text-sm font-semibold text-[#191919] transition hover:brightness-95"
          >
            새 모임 만들기
          </Link>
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
