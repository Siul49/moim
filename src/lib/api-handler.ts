import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession, Session } from "@/lib/auth/session";
import { MoimError } from "@/lib/errors";
import { logServerError } from "@/lib/observability";
import {
  buildRateLimitHeaders,
  checkRateLimit,
  extractClientIp,
  RateLimitPolicy,
  shouldBypassRateLimit,
} from "@/lib/rate-limit";

export interface ApiContext<TBody = unknown, TParams = unknown> {
  req: NextRequest;
  session: Session | null;
  body: TBody;
  params: TParams;
}

export interface ApiHandlerOptions<TBodySchema extends z.ZodTypeAny = z.ZodTypeAny> {
  requireAuth?: boolean;
  loadSession?: boolean;
  bodySchema?: TBodySchema;
  rateLimit?: RateLimitPolicy;
}

const REQUIRED_ENV_KEYS = [
  "DATABASE_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
] as const;

export function createApiHandler<
  TBodySchema extends z.ZodTypeAny = z.ZodTypeAny,
  TParams = unknown,
>(
  options: ApiHandlerOptions<TBodySchema>,
  handler: (context: ApiContext<z.infer<TBodySchema>, TParams>) => Promise<NextResponse | Response>,
) {
  return async function (
    req: NextRequest,
    routeContext?: { params: Promise<TParams> } | unknown,
  ): Promise<NextResponse | Response> {
    try {
      let rateLimitHeaders: Record<string, string> | null = null;
      if (options.rateLimit && !shouldBypassRateLimit()) {
        const result = checkRateLimit(options.rateLimit, extractClientIp(req));
        rateLimitHeaders = buildRateLimitHeaders(result);
        if (!result.allowed) {
          return NextResponse.json(
            { success: false, code: "RATE_LIMITED", message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." },
            { status: 429, headers: rateLimitHeaders },
          );
        }
      }

      const params =
        routeContext && typeof routeContext === "object" && "params" in routeContext
          ? await (routeContext as { params: Promise<TParams> }).params
          : ({} as TParams);

      const session = options.requireAuth || options.loadSession ? await getSession() : null;
      if (options.requireAuth && !session) {
        return NextResponse.json({ success: false, message: "인증이 필요합니다." }, { status: 401 });
      }

      let body: z.infer<TBodySchema> | null = null;
      if (options.bodySchema) {
        let rawBody: unknown;
        try {
          rawBody = await req.json();
        } catch {
          return NextResponse.json({ success: false, message: "요청 형식이 올바르지 않습니다." }, { status: 400 });
        }

        const parsed = options.bodySchema.safeParse(rawBody);
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          return NextResponse.json(
            { success: false, message: issue.message, field: issue.path[0] ?? null },
            { status: 422 },
          );
        }
        body = parsed.data;
      }

      const response = await handler({ req, session, body: body as z.infer<TBodySchema>, params });
      if (rateLimitHeaders) {
        for (const [k, v] of Object.entries(rateLimitHeaders)) response.headers.set(k, v);
      }
      return response;
    } catch (err) {
      return apiErrorHandler(err, req);
    }
  };
}

function apiErrorHandler(err: unknown, req?: NextRequest): NextResponse {
  if (isNextControlError(err)) throw err;

  logServerError({
    event: "api_error",
    path: req?.nextUrl?.pathname,
    method: req?.method,
    statusCode: err instanceof MoimError ? err.statusCode : 500,
    code: err instanceof MoimError ? err.code : undefined,
    error: err,
  });

  const isDev = process.env.NODE_ENV === "development";
  const errObj = err instanceof Error ? err : null;
  const missingEnvKeys = REQUIRED_ENV_KEYS.filter((k) => !process.env[k]);
  const isEnvError = missingEnvKeys.length > 0;

  const devPayload = isDev
    ? {
        errorType: errObj?.name ?? typeof err,
        isEnvError,
        devHint: isEnvError
          ? `누락된 필수 환경변수가 감지되었습니다: ${missingEnvKeys.join(", ")}. .env 파일을 확인해 주세요.`
          : "발생한 오류의 예외 클래스 타입과 스택 트레이스를 확인하여 디버깅하십시오.",
        envStatus: {
          DATABASE_URL: !!process.env.DATABASE_URL,
          NEXT_PUBLIC_SUPABASE_URL: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
          NAVER_CLIENT_ID: !!process.env.NAVER_CLIENT_ID,
          NAVER_CLIENT_SECRET: !!process.env.NAVER_CLIENT_SECRET,
          GEMINI_API_KEY: !!process.env.GEMINI_API_KEY,
        },
        stack: errObj?.stack,
      }
    : {};

  if (err instanceof MoimError) {
    return NextResponse.json(
      { success: false, message: err.clientMessage, code: err.code, details: err.details, ...devPayload },
      { status: err.statusCode },
    );
  }

  return NextResponse.json(
    {
      success: false,
      message: isDev && errObj ? errObj.message : "서버 내부 오류가 발생했습니다.",
      ...devPayload,
    },
    { status: 500 },
  );
}

function isNextControlError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const digest = (err as Record<string, unknown>).digest;
  return typeof digest === "string" && (digest.startsWith("NEXT_REDIRECT") || digest === "NEXT_NOT_FOUND");
}
