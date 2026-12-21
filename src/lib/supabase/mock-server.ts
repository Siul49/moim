import type { createServerClient } from "@supabase/ssr";
import type { MockSessionCookies } from "./mock-guard";

type ServerSupabaseClient = ReturnType<typeof createServerClient>;

interface ProfilePayload {
  id?: string;
  email?: string;
  nickname?: string;
  phone_number?: string;
  terms_agreed_at?: string | null;
  privacy_agreed_at?: string | null;
  marketing_agreed?: boolean;
  event_sms_agreed?: boolean;
}

const toProfileRow = (user: {
  id: string;
  email: string | null;
  nickname: string;
  phoneNumber: string | null;
  termsAgreedAt: Date | null;
  privacyAgreedAt: Date | null;
  marketingAgreed: boolean;
  eventSmsAgreed: boolean;
}) => ({
  id: user.id,
  email: user.email,
  nickname: user.nickname,
  phone_number: user.phoneNumber,
  terms_agreed_at: user.termsAgreedAt,
  privacy_agreed_at: user.privacyAgreedAt,
  marketing_agreed: user.marketingAgreed,
  event_sms_agreed: user.eventSmsAgreed,
});

export function createMockServerClient(
  cookies: MockSessionCookies,
): ServerSupabaseClient {
  const { uid, email } = cookies;
  const nickname = cookies.nickname || "e2e_user";

  const authMock = {
    getUser: async () =>
      email && uid
        ? {
            data: { user: { id: uid, email, user_metadata: { nickname } } },
            error: null,
          }
        : { data: { user: null }, error: new Error("No E2E mock session") },
    signUp: async ({
      email: e,
      options,
    }: {
      email: string;
      options?: { data?: Record<string, unknown> };
    }) => ({
      data: {
        user: {
          id: `e2e_uid_${Date.now()}`,
          email: e,
          user_metadata: options?.data || {},
        },
      },
      error: null,
    }),
    signInWithPassword: async ({ email: e }: { email: string }) => ({
      data: {
        user: {
          id: uid || "e2e_default_uid",
          email: e,
          user_metadata: { nickname },
        },
        session: { access_token: "mock_jwt_token" },
      },
      error: null,
    }),
    signOut: async () => ({ error: null }),
    verifyOtp: async () => ({
      data: {
        user: {
          id: uid || `e2e_naver_${Date.now()}`,
          email: email || "naver_user@example.com",
          user_metadata: { nickname },
        },
        session: { access_token: "mock_jwt_token" },
      },
      error: null,
    }),
    updateUser: async ({ data }: { data: Record<string, unknown> }) => ({
      data: {
        user: {
          id: uid || "e2e_default_uid",
          email: email || "e2e_default@example.com",
          user_metadata: { ...data, nickname },
        },
      },
      error: null,
    }),
    setSession: async () => ({
      data: { session: { access_token: "mock_jwt_token" } },
      error: null,
    }),
  };

  return new Proxy({} as Record<string, unknown>, {
    get(target, prop, receiver) {
      if (prop === "auth") return authMock;
      if (prop === "from")
        return (table: string) => new MockQueryBuilder(table);
      return Reflect.get(target, prop, receiver);
    },
  }) as unknown as ServerSupabaseClient;
}

class MockQueryBuilder {
  private eqFilters: Record<string, string> = {};
  private updateData: ProfilePayload | null = null;
  private isUpsert = false;

  constructor(private table: string) {}
  select() {
    return this;
  }
  eq(column: string, value: string) {
    this.eqFilters[column] = value;
    return this;
  }
  update(data: ProfilePayload) {
    this.updateData = data;
    return this;
  }
  upsert(data: ProfilePayload) {
    this.updateData = data;
    this.isUpsert = true;
    return this;
  }
  maybeSingle() {
    return this;
  }
  single() {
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
    const { id, email, nickname, naver_id: naverId } = this.eqFilters;

    if (this.updateData) {
      const p = this.updateData;
      const data = {
        ...(p.nickname !== undefined && { nickname: p.nickname }),
        ...(p.phone_number !== undefined && { phoneNumber: p.phone_number }),
        ...(p.terms_agreed_at !== undefined && {
          termsAgreedAt: p.terms_agreed_at ? new Date(p.terms_agreed_at) : null,
        }),
        ...(p.privacy_agreed_at !== undefined && {
          privacyAgreedAt: p.privacy_agreed_at
            ? new Date(p.privacy_agreed_at)
            : null,
        }),
        ...(p.marketing_agreed !== undefined && {
          marketingAgreed: p.marketing_agreed,
        }),
        ...(p.event_sms_agreed !== undefined && {
          eventSmsAgreed: p.event_sms_agreed,
        }),
      };

      const user = this.isUpsert
        ? await prisma.user.upsert({
            where: { id: p.id || id || "" },
            create: {
              id: p.id || id || "",
              email: p.email || email || `user_${Date.now()}@example.com`,
              nickname: p.nickname || nickname || `user_${Date.now()}`,
              ...data,
            },
            update: data,
          })
        : await prisma.user.update({
            where: (id ? { id } : email ? { email } : { nickname }) as
              | { id: string }
              | { email: string }
              | { nickname: string },
            data,
          });
      return { data: toProfileRow(user), error: null };
    }

    const user = id
      ? await prisma.user.findUnique({ where: { id } })
      : email
        ? await prisma.user.findUnique({ where: { email } })
        : nickname
          ? await prisma.user.findUnique({ where: { nickname } })
          : naverId
            ? await prisma.user.findFirst({
                where: {
                  OR: [
                    { id: naverId },
                    { id: `naver_${naverId}` },
                    { email: `naver_${naverId}@naver.invalid` },
                  ],
                },
              })
            : null;

    return { data: user ? toProfileRow(user) : null, error: null };
  }

  then<T1 = unknown, T2 = never>(
    onfulfilled?:
      | ((
          v: Awaited<ReturnType<MockQueryBuilder["execute"]>>,
        ) => T1 | PromiseLike<T1>)
      | null,
    onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null,
  ) {
    return this.execute().then(onfulfilled, onrejected);
  }
}
