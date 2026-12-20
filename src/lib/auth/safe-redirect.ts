const AUTH_LOOP_PATHS = new Set(["/login", "/signup"]);
const SENTINEL_ORIGIN = "https://moim.internal";
const UNSAFE_CHARS = /[\u0000-\u001F\u007F\\]/;

/**
 * 로그인·회원가입 완료 후 돌아갈 내부 리다이렉트 경로를 안전하게 검증한다.
 * 제어문자(\t/\r/\n), 백슬래시, 외부 도메인, 인증 페이지 무한 루프를 차단한다.
 */
export function resolveSafeRedirectPath(
  raw: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || UNSAFE_CHARS.test(trimmed)) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, SENTINEL_ORIGIN);
    if (parsed.origin !== SENTINEL_ORIGIN || !parsed.pathname.startsWith("/")) {
      return fallback;
    }
    const normalizedPath = parsed.pathname.replace(/\/+$/, "") || "/";
    if (AUTH_LOOP_PATHS.has(normalizedPath)) return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function readSafeRedirectFromSearch(search: string, fallback = "/dashboard"): string {
  const params = new URLSearchParams(search);
  return resolveSafeRedirectPath(params.get("next") ?? params.get("redirect"), fallback);
}
