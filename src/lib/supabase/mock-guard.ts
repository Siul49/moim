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

export function isMockSessionAllowed(env: MockGuardEnv = process.env): boolean {
  return env.E2E_TEST === "true" || env.NODE_ENV === "development";
}

export function hasMockSessionIdentity(cookies: MockSessionCookies): boolean {
  return Boolean(cookies.uid?.trim() && cookies.email?.trim());
}

export function shouldUseMockServerSession(
  cookies: MockSessionCookies,
  env: MockGuardEnv = process.env,
): boolean {
  if (env.E2E_TEST === "true") return true;
  if (env.NODE_ENV === "development") return hasMockSessionIdentity(cookies);
  return false;
}

export function readMockSessionCookies(cookieStore: CookieStoreReader): MockSessionCookies {
  if (typeof cookieStore.get !== "function") return {};
  return {
    uid: cookieStore.get(MOCK_SESSION_COOKIE_NAMES.uid)?.value,
    email: cookieStore.get(MOCK_SESSION_COOKIE_NAMES.email)?.value,
    nickname: cookieStore.get(MOCK_SESSION_COOKIE_NAMES.nickname)?.value,
  };
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** 브라우저 document.cookie 문자열에서 모킹 세션 쿠키를 안전하게 파싱·디코딩한다. */
export function readMockCookiesFromDocument(cookieHeader: string): MockSessionCookies {
  const map = new Map<string, string>();
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) map.set(key, safeDecode(val));
  }
  return {
    uid: map.get(MOCK_SESSION_COOKIE_NAMES.uid),
    email: map.get(MOCK_SESSION_COOKIE_NAMES.email),
    nickname: map.get(MOCK_SESSION_COOKIE_NAMES.nickname),
  };
}
