export interface RateLimitPolicy {
  id: string;
  limit: number;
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
const globalStore = globalThis as unknown as { __moimRateLimitBuckets?: Map<string, BucketEntry> };
const buckets = (globalStore.__moimRateLimitBuckets ??= new Map<string, BucketEntry>());

export const shouldBypassRateLimit = () =>
  process.env.E2E_TEST === "true" || process.env.RATE_LIMIT_DISABLED === "true";

export function extractClientIp(
  req: { headers?: { get?: (name: string) => string | null } } | null | undefined,
): string {
  const getHeader = req?.headers?.get?.bind(req.headers);
  if (!getHeader) return "anonymous";
  const forwarded = getHeader("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || getHeader("x-real-ip")?.trim() || "anonymous";
}

function pruneBuckets(now: number): void {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, entry] of buckets.entries()) {
    if (entry.resetAt <= now) buckets.delete(key);
  }
  while (buckets.size >= MAX_BUCKETS) {
    const oldest = buckets.keys().next().value;
    if (oldest === undefined) break;
    buckets.delete(oldest);
  }
}

export function checkRateLimit(
  policy: RateLimitPolicy,
  clientKey: string,
  now = Date.now(),
): RateLimitResult {
  pruneBuckets(now);
  const key = `${policy.id}:${clientKey}`;
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    const resetAt = now + policy.windowMs;
    buckets.set(key, { count: 1, resetAt });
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

export function buildRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
  };
  if (!result.allowed) headers["Retry-After"] = String(result.retryAfterSeconds);
  return headers;
}

export const resetRateLimitStore = () => buckets.clear();

export const RATE_LIMIT_POLICIES = {
  createSchedule: { id: "schedules:create", limit: 15, windowMs: 60_000 },
  submitAvailability: { id: "schedules:availability", limit: 30, windowMs: 60_000 },
  scheduleInsight: { id: "schedules:insight", limit: 20, windowMs: 60_000 },
} as const satisfies Record<string, RateLimitPolicy>;
