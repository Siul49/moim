export interface RateLimitPolicy {
  /** 엔드포인트/정책 식별자 (예: "schedules:create") */
  id: string;
  /** 윈도우 내 허용 최대 요청 수 */
  limit: number;
  /** 윈도우 길이 (ms) */
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

const MAX_BUCKETS = 5_000;
const globalForRateLimit = globalThis as unknown as {
  __moimRateLimitBuckets?: Map<string, BucketEntry>;
};

const buckets =
  globalForRateLimit.__moimRateLimitBuckets ?? new Map<string, BucketEntry>();

if (!globalForRateLimit.__moimRateLimitBuckets) {
  globalForRateLimit.__moimRateLimitBuckets = buckets;
}

/**
 * E2E 테스트 러너나 명시적 비활성화 플래그에서만 Rate Limit을 우회한다.
 */
export function shouldBypassRateLimit(): boolean {
  return (
    process.env.E2E_TEST === "true" ||
    process.env.RATE_LIMIT_DISABLED === "true"
  );
}

/**
 * 프록시 헤더(Vercel/Cloudflare 등)에서 클라이언트 IP를 추출한다.
 */
export function extractClientIp(
  req: { headers?: { get?: (name: string) => string | null } } | null | undefined,
): string {
  const getHeader = req?.headers?.get?.bind(req.headers);
  if (!getHeader) {
    return "anonymous";
  }

  const forwardedFor = getHeader("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }

  const realIp = getHeader("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }

  return "anonymous";
}

function pruneExpiredBuckets(now: number): void {
  if (buckets.size < MAX_BUCKETS) {
    return;
  }

  for (const [key, entry] of buckets.entries()) {
    if (entry.resetAt <= now) {
      buckets.delete(key);
    }
  }

  // 만료 정리 후에도 상한을 넘으면 가장 오래된 항목부터 제거
  while (buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey === undefined) break;
    buckets.delete(oldestKey);
  }
}

/**
 * 고정 윈도우 인메모리 Rate Limiter.
 * 멀티 인스턴스 공유 저장소(Redis 등)가 필요해지면 이 함수 내부 구현만 교체한다.
 */
export function checkRateLimit(
  policy: RateLimitPolicy,
  clientKey: string,
  now = Date.now(),
): RateLimitResult {
  pruneExpiredBuckets(now);

  const bucketKey = `${policy.id}:${clientKey}`;
  const existing = buckets.get(bucketKey);

  if (!existing || existing.resetAt <= now) {
    const resetAt = now + policy.windowMs;
    buckets.set(bucketKey, { count: 1, resetAt });
    return {
      allowed: true,
      limit: policy.limit,
      remaining: Math.max(0, policy.limit - 1),
      resetAt,
      retryAfterSeconds: Math.max(1, Math.ceil(policy.windowMs / 1000)),
    };
  }

  if (existing.count >= policy.limit) {
    return {
      allowed: false,
      limit: policy.limit,
      remaining: 0,
      resetAt: existing.resetAt,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    limit: policy.limit,
    remaining: Math.max(0, policy.limit - existing.count),
    resetAt: existing.resetAt,
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

export function buildRateLimitHeaders(
  result: RateLimitResult,
): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
  };

  if (!result.allowed) {
    headers["Retry-After"] = String(result.retryAfterSeconds);
  }

  return headers;
}

export function resetRateLimitStore(): void {
  buckets.clear();
}

/** 공개 무로그인 API 기본 정책 */
export const RATE_LIMIT_POLICIES = {
  createSchedule: {
    id: "schedules:create",
    limit: 15,
    windowMs: 60_000,
  },
  submitAvailability: {
    id: "schedules:availability",
    limit: 30,
    windowMs: 60_000,
  },
  scheduleInsight: {
    id: "schedules:insight",
    limit: 20,
    windowMs: 60_000,
  },
} as const satisfies Record<string, RateLimitPolicy>;
