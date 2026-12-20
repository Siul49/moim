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

export function logServerError(params: {
  event?: string;
  path?: string;
  method?: string;
  statusCode: number;
  code?: string;
  error: unknown;
}): void {
  const err = params.error instanceof Error ? params.error : null;
  const payload: ServerErrorLogPayload = {
    event: params.event ?? "api_error",
    path: params.path,
    method: params.method,
    statusCode: params.statusCode,
    code: params.code,
    errorName: err ? err.name : typeof params.error,
    message: err ? err.message : String(params.error),
    timestamp: new Date().toISOString(),
  };
  console.error(JSON.stringify(payload));
}
