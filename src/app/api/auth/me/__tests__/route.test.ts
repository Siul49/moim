// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

const getSessionMock = vi.fn();
const getProfileSummaryMock = vi.fn();
const updateProfileSettingsMock = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getSession: (...args: unknown[]) => getSessionMock(...args),
}));

vi.mock("@/lib/profiles", async () => {
  class ProfileConflictError extends Error {
    constructor(public readonly field: string | null) {
      super("conflict");
    }
  }
  return {
    ProfileConflictError,
    getProfileSummary: (...args: unknown[]) => getProfileSummaryMock(...args),
    updateProfileSettings: (...args: unknown[]) =>
      updateProfileSettingsMock(...args),
  };
});

import { ProfileConflictError } from "@/lib/profiles";
import { GET, PATCH } from "../route";

const session = { userId: "u1", email: "a@example.com" };
const summary = {
  id: "u1",
  email: "a@example.com",
  nickname: "민지",
  phoneNumber: "010-1234-5678",
};

function patch(body: unknown) {
  return new NextRequest("http://localhost:4000/api/auth/me", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("/api/auth/me", () => {
  beforeEach(() => {
    getSessionMock.mockReset();
    getProfileSummaryMock.mockReset();
    updateProfileSettingsMock.mockReset();
  });

  test("GET: 로그인하지 않으면 401", async () => {
    getSessionMock.mockResolvedValue(null);
    const res = await GET(new NextRequest("http://localhost:4000/api/auth/me"));
    expect(res.status).toBe(401);
    expect(getProfileSummaryMock).not.toHaveBeenCalled();
  });

  test("GET: 세션 사용자의 프로필만 조회해 돌려준다", async () => {
    getSessionMock.mockResolvedValue(session);
    getProfileSummaryMock.mockResolvedValue(summary);

    const res = await GET(new NextRequest("http://localhost:4000/api/auth/me"));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(getProfileSummaryMock).toHaveBeenCalledWith("u1");
    expect(body.user).toEqual({
      id: "u1",
      email: "a@example.com",
      nickname: "민지",
      phoneNumber: "010-1234-5678",
    });
  });

  test("PATCH: 닉네임 공백 제거, 전화번호 정규화 후 세션 사용자 행만 갱신한다", async () => {
    getSessionMock.mockResolvedValue(session);
    updateProfileSettingsMock.mockResolvedValue(summary);

    const res = await PATCH(
      patch({
        nickname: "  민지  ",
        phoneNumber: "01012345678",
        id: "someone-else",
      }),
    );

    expect(res.status).toBe(200);
    expect(updateProfileSettingsMock).toHaveBeenCalledWith("u1", {
      nickname: "민지",
      phoneNumber: "010-1234-5678",
    });
  });

  test("PATCH: 전화번호를 비우면 null로 저장한다", async () => {
    getSessionMock.mockResolvedValue(session);
    updateProfileSettingsMock.mockResolvedValue({
      ...summary,
      phoneNumber: null,
    });

    const res = await PATCH(patch({ nickname: "민지", phoneNumber: "" }));

    expect(res.status).toBe(200);
    expect(updateProfileSettingsMock).toHaveBeenCalledWith("u1", {
      nickname: "민지",
      phoneNumber: null,
    });
  });

  test("PATCH: 잘못된 전화번호·짧은 닉네임은 저장하지 않는다", async () => {
    getSessionMock.mockResolvedValue(session);

    const badPhone = await PATCH(
      patch({ nickname: "민지", phoneNumber: "123" }),
    );
    const shortNick = await PATCH(patch({ nickname: "a", phoneNumber: "" }));

    expect(badPhone.status).toBeGreaterThanOrEqual(400);
    expect(shortNick.status).toBeGreaterThanOrEqual(400);
    expect(updateProfileSettingsMock).not.toHaveBeenCalled();
  });

  test("PATCH: 고유 제약 충돌은 필드를 알려 409로 돌려준다", async () => {
    getSessionMock.mockResolvedValue(session);
    updateProfileSettingsMock.mockRejectedValue(
      new ProfileConflictError("phoneNumber"),
    );

    const res = await PATCH(
      patch({ nickname: "민지", phoneNumber: "010-1234-5678" }),
    );
    const body = await res.json();

    expect(res.status).toBe(409);
    expect(body).toMatchObject({
      success: false,
      field: "phoneNumber",
      message: "이미 사용 중인 전화번호입니다.",
    });
  });

  test("PATCH: 로그인하지 않으면 401", async () => {
    getSessionMock.mockResolvedValue(null);
    const res = await PATCH(patch({ nickname: "민지" }));
    expect(res.status).toBe(401);
  });
});
