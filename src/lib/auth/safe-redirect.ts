const AUTH_LOOP_PATHS = ["/login", "/signup"];

/**
 * 로그인·회원가입 완료 후 돌아갈 내부 리다이렉트 경로를 안전하게 검증한다.
 * 외부 도메인(https://..., //evil.com), 프로토콜 주입, 인증 페이지 무한 루프를 차단한다.
 */
export function resolveSafeRedirectPath(
  raw: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;

  const pathOnly = trimmed.split(/[?#]/)[0];
  if (AUTH_LOOP_PATHS.includes(pathOnly)) {
    return fallback;
  }

  return trimmed;
}

/**
 * URL 쿼리스트링에서 ?next= 또는 ?redirect= 파라미터를 읽어 안전한 내부 경로를 반환한다.
 */
export function readSafeRedirectFromSearch(
  search: string,
  fallback = "/dashboard",
): string {
  const params = new URLSearchParams(search);
  const candidate = params.get("next") ?? params.get("redirect");
  return resolveSafeRedirectPath(candidate, fallback);
}
