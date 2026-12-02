/**
 * E2E 테스트 및 로컬 개발 우회(dev-bypass) 전용 Supabase 서버 모킹 클라이언트.
 *
 * `mock-guard.ts`의 환경 검증을 통과한 경우에만 `server.ts`에서 동적으로 로드한다.
 */

import type { createServerClient } from "@supabase/ssr";
import type { MockSessionCookies } from "./mock-guard";

type ServerSupabaseClient = ReturnType<typeof createServerClient>;

interface ProfileUpdatePayload {
  nickname?: string;
  phone_number?: string;
  terms_agreed_at?: string | null;
  privacy_agreed_at?: string | null;
  marketing_agreed?: boolean;
  event_sms_agreed?: boolean;
  id?: string;
  email?: string;
}

export function createMockServerClient(
  cookies: MockSessionCookies,
): ServerSupabaseClient {
  const mockUid = cookies.uid;
  const mockEmail = cookies.email;
  const mockNickname = cookies.nickname || "e2e_user";

  const authMock = {
    getUser: async () => {
      if (!mockEmail || !mockUid) {
        return {
          data: { user: null },
          error: new Error("No E2E mock session"),
        };
      }
      return {
        data: {
          user: {
            id: mockUid,
            email: mockEmail,
            user_metadata: { nickname: mockNickname },
          },
        },
        error: null,
      };
    },
    signUp: async ({
      email,
      options,
    }: {
      email: string;
      options?: { data?: Record<string, unknown> };
    }) => {
      const uid = `e2e_uid_${Date.now()}`;
      return {
        data: {
          user: {
            id: uid,
            email,
            user_metadata: options?.data || {},
          },
        },
        error: null,
      };
    },
    signInWithPassword: async ({ email }: { email: string }) => {
      return {
        data: {
          user: {
            id: mockUid || "e2e_default_uid",
            email,
            user_metadata: { nickname: mockNickname },
          },
          session: { access_token: "mock_jwt_token" },
        },
        error: null,
      };
    },
    signOut: async () => {
      return { error: null };
    },
    verifyOtp: async () => {
      return {
        data: {
          user: {
            id: mockUid || `e2e_naver_uid_${Date.now()}`,
            email: mockEmail || "naver_user@example.com",
            user_metadata: { nickname: mockNickname },
          },
          session: { access_token: "mock_jwt_token" },
        },
        error: null,
      };
    },
    updateUser: async ({ data }: { data: Record<string, unknown> }) => {
      return {
        data: {
          user: {
            id: mockUid || "e2e_default_uid",
            email: mockEmail || "e2e_default_email@example.com",
            user_metadata: { ...data, nickname: mockNickname },
          },
        },
        error: null,
      };
    },
    setSession: async () => {
      return {
        data: {
          session: { access_token: "mock_jwt_token" },
        },
        error: null,
      };
    },
  };

  return new Proxy({} as Record<string, unknown>, {
    get(target, prop, receiver) {
      if (prop === "auth") {
        return authMock;
      }
      if (prop === "from") {
        return (table: string) => new MockSupabaseQueryBuilder(table);
      }
      return Reflect.get(target, prop, receiver);
    },
  }) as unknown as ServerSupabaseClient;
}

class MockSupabaseQueryBuilder {
  private table: string;
  private eqFilters: Record<string, string> = {};
  private updateData: ProfileUpdatePayload | null = null;
  private isUpsert = false;

  constructor(table: string) {
    this.table = table;
  }

  select(fields?: string) {
    void fields;
    return this;
  }

  eq(column: string, value: string) {
    this.eqFilters[column] = value;
    return this;
  }

  update(data: ProfileUpdatePayload) {
    this.updateData = data;
    return this;
  }

  upsert(data: ProfileUpdatePayload) {
    this.updateData = data;
    this.isUpsert = true;
    return this;
  }

  async execute() {
    if (this.table !== "profiles") {
      return {
        data: null,
        error: new Error(`MockTable ${this.table} not implemented`),
      };
    }

    const { prisma } = await import("@/lib/prisma");
    const id = this.eqFilters.id;
    const email = this.eqFilters.email;
    const nickname = this.eqFilters.nickname;
    const naverId = this.eqFilters.naver_id;

    if (this.updateData) {
      const data: {
        nickname?: string;
        phoneNumber?: string;
        termsAgreedAt?: Date | null;
        privacyAgreedAt?: Date | null;
        marketingAgreed?: boolean;
        eventSmsAgreed?: boolean;
      } = {};

      if (this.updateData.nickname !== undefined) {
        data.nickname = this.updateData.nickname;
      }
      if (this.updateData.phone_number !== undefined) {
        data.phoneNumber = this.updateData.phone_number;
      }
      if (this.updateData.terms_agreed_at !== undefined) {
        data.termsAgreedAt = this.updateData.terms_agreed_at
          ? new Date(this.updateData.terms_agreed_at)
          : null;
      }
      if (this.updateData.privacy_agreed_at !== undefined) {
        data.privacyAgreedAt = this.updateData.privacy_agreed_at
          ? new Date(this.updateData.privacy_agreed_at)
          : null;
      }
      if (this.updateData.marketing_agreed !== undefined) {
        data.marketingAgreed = this.updateData.marketing_agreed;
      }
      if (this.updateData.event_sms_agreed !== undefined) {
        data.eventSmsAgreed = this.updateData.event_sms_agreed;
      }

      let user;
      if (this.isUpsert) {
        const lookupId = this.updateData.id || id || "";
        user = await prisma.user.upsert({
          where: { id: lookupId },
          create: {
            id: lookupId,
            email:
              this.updateData.email ||
              email ||
              `user_${Date.now()}@example.com`,
            nickname:
              this.updateData.nickname || nickname || `user_${Date.now()}`,
            ...data,
          },
          update: data,
        });
      } else {
        const where: { id?: string; email?: string; nickname?: string } = {};
        if (id) where.id = id;
        else if (email) where.email = email;
        else if (nickname) where.nickname = nickname;

        user = await prisma.user.update({
          where: where as { id: string } | { email: string } | { nickname: string },
          data,
        });
      }

      return {
        data: {
          id: user.id,
          email: user.email,
          nickname: user.nickname,
          phone_number: user.phoneNumber,
          terms_agreed_at: user.termsAgreedAt,
          privacy_agreed_at: user.privacyAgreedAt,
          marketing_agreed: user.marketingAgreed,
          event_sms_agreed: user.eventSmsAgreed,
        },
        error: null,
      };
    }

    let user = null;
    if (id) {
      user = await prisma.user.findUnique({ where: { id } });
    } else if (email) {
      user = await prisma.user.findUnique({ where: { email } });
    } else if (nickname) {
      user = await prisma.user.findUnique({ where: { nickname } });
    } else if (naverId) {
      user = await prisma.user.findFirst({
        where: {
          OR: [
            { id: naverId },
            { id: `naver_${naverId}` },
            { email: `naver_${naverId}@naver.invalid` },
          ],
        },
      });
    }

    if (!user) {
      return { data: null, error: null };
    }

    return {
      data: {
        id: user.id,
        email: user.email,
        nickname: user.nickname,
        phone_number: user.phoneNumber,
        terms_agreed_at: user.termsAgreedAt,
        privacy_agreed_at: user.privacyAgreedAt,
        marketing_agreed: user.marketingAgreed,
        event_sms_agreed: user.eventSmsAgreed,
      },
      error: null,
    };
  }

  then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?:
      | ((value: Awaited<ReturnType<MockSupabaseQueryBuilder["execute"]>>) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ) {
    return this.execute().then(onfulfilled, onrejected);
  }

  maybeSingle() {
    return this;
  }

  single() {
    return this;
  }
}
