/**
 * 브라우저에서 내 프로필을 읽는다. profiles 테이블을 직접 조회하지 않고 /api/auth/me를 거친다.
 * 로그인하지 않았거나 프로필이 없으면 null.
 */
export interface MyProfile {
  id: string;
  email: string | null;
  nickname: string | null;
  phoneNumber: string | null;
}

export async function fetchMyProfile(): Promise<MyProfile | null> {
  try {
    const res = await fetch("/api/auth/me", { cache: "no-store" });
    if (!res.ok) return null;
    const result = await res.json();
    return result?.success ? (result.user as MyProfile) : null;
  } catch {
    return null;
  }
}
