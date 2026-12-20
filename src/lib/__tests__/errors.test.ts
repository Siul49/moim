import { describe, expect, test } from "vitest";
import { ForbiddenError, MoimError, UnauthorizedError } from "../errors";

describe("MoimError hierarchy", () => {
  test("MoimError, UnauthorizedError, ForbiddenError 기본 상태코드 및 코드 검증", () => {
    const base = new MoimError("boom");
    expect(base.statusCode).toBe(500);
    expect(base.code).toBe("INTERNAL_ERROR");

    const unauth = new UnauthorizedError();
    expect(unauth).toBeInstanceOf(MoimError);
    expect(unauth.statusCode).toBe(401);
    expect(unauth.code).toBe("UNAUTHORIZED");

    const forbidden = new ForbiddenError();
    expect(forbidden).toBeInstanceOf(MoimError);
    expect(forbidden.statusCode).toBe(403);
    expect(forbidden.code).toBe("FORBIDDEN");
  });
});
