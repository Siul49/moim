export interface ServerErrorLogPayload {
  event: string;
  path?: string;
  method?: string;
  statusCode: number;
  code?: string;
  errorName: string;
  message: string;
  timestamp: string;
}

/**
 * Vercel Logs 등 외부 로그 수집기에서 필드 단위로 필터링할 수 있도록
 * JSON 한 줄 형식으로 서버 에러를 기록한다.
 */
export function logServerError(params: {
  event?: string;
  path?: string;
  method?: string;
  statusCode: number;
  code?: string;
  error: unknown;
}): void {
  const errInstance = params.error instanceof Error ? params.error : null;
  const errorName = errInstance
    ? errInstance.name
    : params.error && typeof params.error === "object"
      ? params.error.constructor?.name || "UnknownObject"
      : typeof params.error;

  const payload: ServerErrorLogPayload = {
    event: params.event ?? "api_error",
    path: params.path,
    method: params.method,
    statusCode: params.statusCode,
    code: params.code,
    errorName,
    message: errInstance ? errInstance.message : String(params.error),
    timestamp: new Date().toISOString(),
  };

  console.error(JSON.stringify(payload));
}
