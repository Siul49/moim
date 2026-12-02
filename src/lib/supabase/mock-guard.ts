/**
 * Edge Middleware와 Node Server에서 공용으로 사용하는 E2E/개발용 모킹 세션 가드.
 *
 * Prisma 등 Node 전용 모듈을 import하지 않는 순수 TypeScript로 유지해
 * Edge Runtime 번들에서도 안전하게 동작한다.
 */

export const MOCK_SESSION_COOKIE_NAMES = {
  uid: "e2e_mock_uid",
  email: "e2e_mock_email",
  nickname: "e2e_mock_nickname",
} as const;

export interface MockSessionCookies {
  uid?: string;
  email?: string;
  nickname?: string;
}

export interface MockGuardEnv {
  NODE_ENV?: string;
  E2E_TEST?: string;
}

export interface CookieStoreReader {
  get?: (name: string) => { value?: string } | undefined;
}

/**
 * 모킹 세션 우회/대체를 허용할 수 있는 실행 환경인지 판별한다.
 * 프로덕션(`NODE_ENV === "production"` && `E2E_TEST !== "true"`)이나
 * 일반 테스트 환경에서는 항상 false를 반환한다.
 */
export function isMockSessionAllowed(env: MockGuardEnv = process.env): boolean {
  return env.E2E_TEST === "true" || env.NODE_ENV === "development";
}

/**
 * 요청 쿠키에 모킹 세션을 식별할 uid와 email이 모두 들어있는지 확인한다.
 */
export function hasMockSessionIdentity(cookies: MockSessionCookies): boolean {
  return Boolean(cookies.uid?.trim() && cookies.email?.trim());
}

/**
 * 서버 Supabase 클라이언트 대신 E2E/개발 모킹 클라이언트를 사용할지 결정한다.
 * - E2E 테스트 모드(`E2E_TEST === "true"`): 모킹 클라이언트 사용 (미로그인 상태 포함)
 * - 로컬 개발 모드(`NODE_ENV === "development"`): 개발 우회 쿠키가 있을 때만 사용
 * - 그 외(프로덕션 등): 위조 쿠키가 있더라도 절대 사용하지 않음
 */
export function shouldUseMockServerSession(
  cookies: MockSessionCookies,
  env: MockGuardEnv = process.env,
): boolean {
  if (env.E2E_TEST === "true") {
    return true;
  }
  if (env.NODE_ENV === "development") {
    return hasMockSessionIdentity(cookies);
  }
  return false;
}

/**
 * 쿠키 스토어(Next.js `cookies()` 또는 `request.cookies`)에서 모킹 세션 쿠키를 안전하게 읽는다.
 */
export function readMockSessionCookies(
  cookieStore: CookieStoreReader,
): MockSessionCookies {
  if (typeof cookieStore.get !== "function") {
    return {};
  }

  return {
    uid: cookieStore.get(MOCK_SESSION_COOKIE_NAMES.uid)?.value,
    email: cookieStore.get(MOCK_SESSION_COOKIE_NAMES.email)?.value,
    nickname: cookieStore.get(MOCK_SESSION_COOKIE_NAMES.nickname)?.value,
  };
}
