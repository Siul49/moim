export class MoimError extends Error {
  constructor(
    message: string,
    public readonly code: string = "INTERNAL_ERROR",
    public readonly statusCode: number = 500,
    public readonly clientMessage: string = "서버 내부 오류가 발생했습니다.",
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = new.target.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class UnauthorizedError extends MoimError {
  constructor(message = "인증이 필요합니다.") {
    super(message, "UNAUTHORIZED", 401, message);
  }
}

export class ForbiddenError extends MoimError {
  constructor(message = "접근 권한이 없습니다.") {
    super(message, "FORBIDDEN", 403, message);
  }
}
