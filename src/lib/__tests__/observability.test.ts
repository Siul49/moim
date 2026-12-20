import { describe, expect, test, vi } from "vitest";
import { logServerError } from "../observability";

describe("logServerError", () => {
  test("서버 에러를 JSON 한 줄 형식으로 기록한다", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    logServerError({
      event: "api_error",
      path: "/api/schedules",
      method: "POST",
      statusCode: 500,
      code: "INTERNAL_ERROR",
      error: new TypeError("unexpected null"),
    });

    expect(spy).toHaveBeenCalledTimes(1);
    const parsed = JSON.parse(String(spy.mock.calls[0]?.[0]));
    expect(parsed.event).toBe("api_error");
    expect(parsed.path).toBe("/api/schedules");
    expect(parsed.method).toBe("POST");
    expect(parsed.statusCode).toBe(500);
    expect(parsed.code).toBe("INTERNAL_ERROR");
    expect(parsed.errorName).toBe("TypeError");
    expect(parsed.message).toBe("unexpected null");
    expect(typeof parsed.timestamp).toBe("string");

    spy.mockRestore();
  });
});
