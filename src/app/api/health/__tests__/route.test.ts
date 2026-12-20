import { beforeEach, describe, expect, test, vi } from "vitest";

const queryRawMock = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRaw: (...args: unknown[]) => queryRawMock(...args),
  },
}));

import { GET } from "../route";

describe("GET /api/health", () => {
  beforeEach(() => {
    queryRawMock.mockReset();
  });

  test("DB 연결이 정상이면 200과 ok 상태를 반환한다", async () => {
    queryRawMock.mockResolvedValueOnce([{ 1: 1 }]);

    const res = await GET();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(body.status).toBe("ok");
    expect(body.db).toBe("ok");
    expect(typeof body.timestamp).toBe("string");
    expect(typeof body.uptimeSeconds).toBe("number");
  });

  test("DB 연결에 실패하면 503과 degraded 상태를 반환하고 내부 오류를 노출하지 않는다", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    queryRawMock.mockRejectedValueOnce(
      new Error("postgresql://secret-user:secret-pass@db.internal:5432/moim"),
    );

    const res = await GET();
    const body = await res.json();

    expect(res.status).toBe(503);
    expect(body.status).toBe("degraded");
    expect(body.db).toBe("error");
    expect(JSON.stringify(body)).not.toContain("secret-pass");
    expect(errorSpy).toHaveBeenCalledTimes(1);

    errorSpy.mockRestore();
  });
});
