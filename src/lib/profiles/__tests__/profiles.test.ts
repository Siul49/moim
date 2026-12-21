// @vitest-environment node
import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, test, vi } from "vitest";

const profile = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  update: vi.fn(),
  updateMany: vi.fn(),
  createMany: vi.fn(),
  create: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: { profile } }));

import {
  completeProfile,
  ensureProfile,
  findEmailByNickname,
  findProfileForNaverLogin,
  ProfileConflictError,
  updateProfileSettings,
} from "../index";

function uniqueViolation(target: string[]) {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "test",
    meta: { target },
  });
}

describe("lib/profiles", () => {
  beforeEach(() => {
    Object.values(profile).forEach((fn) => fn.mockReset());
  });

  test("닉네임으로 이메일을 찾고, 없으면 null을 돌려준다", async () => {
    profile.findUnique
      .mockResolvedValueOnce({ email: "a@example.com" })
      .mockResolvedValueOnce(null);

    await expect(findEmailByNickname("민지")).resolves.toBe("a@example.com");
    await expect(findEmailByNickname("없음")).resolves.toBeNull();
    expect(profile.findUnique).toHaveBeenCalledWith({
      where: { nickname: "민지" },
      select: { email: true },
    });
  });

  test("ensureProfile은 이미 있는 행을 덮어쓰지 않는다(skipDuplicates)", async () => {
    profile.createMany.mockResolvedValueOnce({ count: 0 });
    const input = {
      id: "u1",
      email: "a@example.com",
      nickname: "민지",
      avatarUrl: null,
    };

    await ensureProfile(input);

    expect(profile.createMany).toHaveBeenCalledWith({
      data: [input],
      skipDuplicates: true,
    });
  });

  test("갱신할 행이 없으면 null을 돌려주고 조회하지 않는다", async () => {
    profile.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(
      updateProfileSettings("u1", { nickname: "민지", phoneNumber: null }),
    ).resolves.toBeNull();
    expect(profile.updateMany).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: { nickname: "민지", phoneNumber: null },
    });
    expect(profile.findUnique).not.toHaveBeenCalled();
  });

  test("갱신 성공 시 요약 필드를 돌려준다", async () => {
    const summary = {
      id: "u1",
      email: "a@example.com",
      nickname: "민지",
      phoneNumber: "010-1234-5678",
    };
    profile.updateMany.mockResolvedValueOnce({ count: 1 });
    profile.findUnique.mockResolvedValueOnce(summary);

    await expect(
      updateProfileSettings("u1", {
        nickname: "민지",
        phoneNumber: "010-1234-5678",
      }),
    ).resolves.toEqual(summary);
  });

  test("고유 제약 충돌(P2002)은 어느 필드인지 담은 ProfileConflictError로 바꾼다", async () => {
    profile.updateMany.mockRejectedValueOnce(uniqueViolation(["phone_number"]));
    const err = await completeProfile("u1", {
      phoneNumber: "010-1234-5678",
      isAgeOver14: true,
      termsAgreedAt: new Date(),
      privacyAgreedAt: new Date(),
      marketingAgreed: false,
      eventSmsAgreed: false,
    }).catch((e) => e);

    expect(err).toBeInstanceOf(ProfileConflictError);
    expect(err.field).toBe("phoneNumber");

    profile.updateMany.mockRejectedValueOnce(uniqueViolation(["nickname"]));
    const err2 = await updateProfileSettings("u1", {
      nickname: "중복",
      phoneNumber: null,
    }).catch((e) => e);
    expect(err2).toBeInstanceOf(ProfileConflictError);
    expect(err2.field).toBe("nickname");
  });

  test("고유 제약 외의 오류는 그대로 던진다", async () => {
    const boom = new Error("connection lost");
    profile.updateMany.mockRejectedValueOnce(boom);

    await expect(
      updateProfileSettings("u1", { nickname: "민지", phoneNumber: null }),
    ).rejects.toBe(boom);
  });

  describe("findProfileForNaverLogin", () => {
    test("naver_id로 찾으면 이메일 조회를 하지 않는다", async () => {
      const row = {
        id: "u1",
        phoneNumber: null,
        termsAgreedAt: null,
        naverId: "N1",
      };
      profile.findUnique.mockResolvedValueOnce(row);

      await expect(
        findProfileForNaverLogin("N1", "a@example.com"),
      ).resolves.toEqual(row);
      expect(profile.findFirst).not.toHaveBeenCalled();
    });

    test("이메일로 찾았고 naver_id가 비어 있으면 채운다", async () => {
      profile.findUnique.mockResolvedValueOnce(null);
      profile.findFirst.mockResolvedValueOnce({
        id: "u1",
        phoneNumber: null,
        termsAgreedAt: null,
        naverId: null,
      });

      const found = await findProfileForNaverLogin("N1", "a@example.com");

      expect(found?.id).toBe("u1");
      expect(profile.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { email: "a@example.com" } }),
      );
      expect(profile.update).toHaveBeenCalledWith({
        where: { id: "u1" },
        data: { naverId: "N1" },
      });
    });

    test("이메일 행에 다른 naver_id가 이미 있으면 덮어쓰지 않는다", async () => {
      profile.findUnique.mockResolvedValueOnce(null);
      profile.findFirst.mockResolvedValueOnce({
        id: "u1",
        phoneNumber: null,
        termsAgreedAt: null,
        naverId: "OTHER",
      });

      await findProfileForNaverLogin("N1", "a@example.com");

      expect(profile.update).not.toHaveBeenCalled();
    });

    test("어디에도 없으면 null", async () => {
      profile.findUnique.mockResolvedValueOnce(null);
      profile.findFirst.mockResolvedValueOnce(null);

      await expect(
        findProfileForNaverLogin("N1", "a@example.com"),
      ).resolves.toBeNull();
    });
  });
});
