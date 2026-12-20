import { describe, expect, test, afterEach } from "vitest";
import type { TimeSlot } from "@/types/schedule";
import {
  addParticipantAvailability,
  clearSchedules,
  confirmSchedule,
  createSchedule,
  deleteScheduleByCreator,
  getScheduleParticipantForUser,
  getScheduleForHost,
  getSchedulePublic,
  getScheduleResult,
} from "../store";

describe("schedule store", () => {
  afterEach(async () => {
    await clearSchedules();
  });

  test("creates an unguessable schedule id and keeps the host token out of public data", async () => {
    const created = await createSchedule({
      title: "제품 회의",
      durationMinutes: 60,
      candidateDays: ["MON", "TUE"],
      candidateStartHour: 9,
      candidateEndHour: 18,
    });

    expect(created.id).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    expect(created.hostToken).toMatch(/^[A-Za-z0-9_-]{32,}$/);

    const publicSchedule = await getSchedulePublic(created.id);

    expect(publicSchedule).toMatchObject({
      id: created.id,
      title: "제품 회의",
      participantCount: 0,
    });
    expect(publicSchedule).not.toHaveProperty("hostToken");
    expect(publicSchedule).not.toHaveProperty("participants");
  });

  test("persists schedules across fresh reads", async () => {
    const created = await createSchedule({
      title: "저장 확인",
      durationMinutes: 45,
      candidateDays: ["WED"],
      candidateStartHour: 13,
      candidateEndHour: 17,
    });

    const firstRead = await getSchedulePublic(created.id);
    const secondRead = await getSchedulePublic(created.id);

    expect(firstRead?.title).toBe("저장 확인");
    expect(secondRead).toEqual(firstRead);
  });

  test("requires the host token before returning participant details and common slots", async () => {
    const created = await createSchedule({
      title: "인터뷰 일정",
      durationMinutes: 60,
      candidateDays: ["MON"],
      candidateStartHour: 9,
      candidateEndHour: 18,
    });

    await addParticipantAvailability(created.id, {
      name: "민지",
      available: [{ day: "MON", startHour: 10, endHour: 14 }],
    });
    await addParticipantAvailability(created.id, {
      name: "준호",
      available: [{ day: "MON", startHour: 12, endHour: 16 }],
    });

    expect(await getScheduleForHost(created.id, "wrong-token")).toBeNull();

    const hostSchedule = await getScheduleForHost(
      created.id,
      created.hostToken,
    );

    expect(hostSchedule?.participants.map((p) => p.name)).toEqual([
      "민지",
      "준호",
    ]);
    expect(hostSchedule?.commonSlots).toEqual([
      { day: "MON", startHour: 12, endHour: 14 },
    ]);
    expect(hostSchedule).not.toHaveProperty("hostToken");
  });

  test("returns read-only result data without requiring a host token", async () => {
    const created = await createSchedule({
      title: "참여자 결과 확인",
      durationMinutes: 60,
      candidateDays: ["MON"],
      candidateStartHour: 9,
      candidateEndHour: 18,
    });

    await addParticipantAvailability(created.id, {
      name: "민지",
      available: [{ day: "MON", startHour: 10, endHour: 14 }],
    });
    await addParticipantAvailability(created.id, {
      name: "준호",
      available: [{ day: "MON", startHour: 12, endHour: 16 }],
    });

    const result = await getScheduleResult(created.id);

    expect(result?.participants.map((p) => p.name)).toEqual(["민지", "준호"]);
    expect(result?.commonSlots).toEqual([
      { day: "MON", startHour: 12, endHour: 14 },
    ]);
    expect(result).not.toHaveProperty("hostToken");
  });

  test("finds a submitted participant by schedule and user id", async () => {
    const created = await createSchedule({
      title: "로그인 참여자 조회",
      durationMinutes: 60,
      candidateDays: ["TUE"],
      candidateStartHour: 10,
      candidateEndHour: 15,
    });

    await addParticipantAvailability(created.id, {
      name: "수아",
      userId: "user-1",
      available: [{ day: "TUE", startHour: 11, endHour: 13 }],
    });

    const participant = await getScheduleParticipantForUser(
      created.id,
      "user-1",
    );

    expect(participant?.name).toBe("수아");
    expect(participant?.available).toEqual([
      { day: "TUE", startHour: 11, endHour: 13 },
    ]);
    expect(
      await getScheduleParticipantForUser(created.id, "other-user"),
    ).toBeNull();
    expect(await getScheduleParticipantForUser(created.id, "")).toBeNull();
  });

  test("rejects participant slots outside the schedule candidate window", async () => {
    const created = await createSchedule({
      title: "저녁 약속",
      durationMinutes: 60,
      candidateDays: ["FRI"],
      candidateStartHour: 18,
      candidateEndHour: 22,
    });
    const invalidSlot: TimeSlot = {
      day: "THU",
      startHour: 18,
      endHour: 20,
    };

    await expect(
      addParticipantAvailability(created.id, {
        name: "수아",
        available: [invalidSlot],
      }),
    ).rejects.toThrow("candidate window");
  });

  test("rejects empty participant names", async () => {
    const created = await createSchedule({
      title: "스터디",
      durationMinutes: 60,
      candidateDays: ["SAT"],
      candidateStartHour: 10,
      candidateEndHour: 14,
    });

    await expect(
      addParticipantAvailability(created.id, {
        name: "",
        available: [{ day: "SAT", startHour: 10, endHour: 11 }],
      }),
    ).rejects.toThrow("name");
  });

  test("rejects empty availability", async () => {
    const created = await createSchedule({
      title: "스터디",
      durationMinutes: 60,
      candidateDays: ["SAT"],
      candidateStartHour: 10,
      candidateEndHour: 14,
    });

    await expect(
      addParticipantAvailability(created.id, {
        name: "하린",
        available: [],
      }),
    ).rejects.toThrow("availability");
  });

  test("lets the host confirm one of the common slots", async () => {
    const created = await createSchedule({
      title: "주간 회의",
      durationMinutes: 60,
      candidateDays: ["FRI"],
      candidateStartHour: 18,
      candidateEndHour: 22,
    });

    await addParticipantAvailability(created.id, {
      name: "민지",
      available: [{ day: "FRI", startHour: 19, endHour: 21 }],
    });
    await addParticipantAvailability(created.id, {
      name: "준호",
      available: [{ day: "FRI", startHour: 19, endHour: 22 }],
    });

    const confirmed = await confirmSchedule(created.id, created.hostToken, {
      day: "FRI",
      startHour: 19,
      endHour: 20,
    });

    expect(confirmed.status).toBe("confirmed");
    expect(confirmed.confirmedSlot).toEqual({
      day: "FRI",
      startHour: 19,
      endHour: 20,
    });
    expect((await getSchedulePublic(created.id))?.status).toBe("confirmed");
  });

  test("rejects participant availability after the schedule is confirmed", async () => {
    const created = await createSchedule({
      title: "confirmed schedule",
      durationMinutes: 60,
      candidateDays: ["FRI"],
      candidateStartHour: 18,
      candidateEndHour: 22,
    });

    await addParticipantAvailability(created.id, {
      name: "first",
      available: [{ day: "FRI", startHour: 19, endHour: 21 }],
    });
    await confirmSchedule(created.id, created.hostToken, {
      day: "FRI",
      startHour: 19,
      endHour: 20,
    });

    await expect(
      addParticipantAvailability(created.id, {
        name: "late",
        available: [{ day: "FRI", startHour: 19, endHour: 20 }],
      }),
    ).rejects.toThrow("not open");
  });

  test("rejects confirming an already confirmed schedule", async () => {
    const created = await createSchedule({
      title: "single confirmation",
      durationMinutes: 60,
      candidateDays: ["FRI"],
      candidateStartHour: 18,
      candidateEndHour: 22,
    });

    await addParticipantAvailability(created.id, {
      name: "first",
      available: [{ day: "FRI", startHour: 19, endHour: 21 }],
    });
    await confirmSchedule(created.id, created.hostToken, {
      day: "FRI",
      startHour: 19,
      endHour: 20,
    });

    await expect(
      confirmSchedule(created.id, created.hostToken, {
        day: "FRI",
        startHour: 19,
        endHour: 20,
      }),
    ).rejects.toThrow("not open");
  });

  test("rejects confirmation with an invalid host token", async () => {
    const created = await createSchedule({
      title: "주간 회의",
      durationMinutes: 60,
      candidateDays: ["FRI"],
      candidateStartHour: 18,
      candidateEndHour: 22,
    });

    await expect(
      confirmSchedule(created.id, "wrong-token", {
        day: "FRI",
        startHour: 19,
        endHour: 20,
      }),
    ).rejects.toThrow("invalid host token");
  });

  test("rejects confirmation outside the current common slots", async () => {
    const created = await createSchedule({
      title: "주간 회의",
      durationMinutes: 60,
      candidateDays: ["FRI"],
      candidateStartHour: 18,
      candidateEndHour: 22,
    });

    await addParticipantAvailability(created.id, {
      name: "민지",
      available: [{ day: "FRI", startHour: 19, endHour: 20 }],
    });
    await addParticipantAvailability(created.id, {
      name: "준호",
      available: [{ day: "FRI", startHour: 20, endHour: 21 }],
    });

    await expect(
      confirmSchedule(created.id, created.hostToken, {
        day: "FRI",
        startHour: 19,
        endHour: 20,
      }),
    ).rejects.toThrow("common slots");
  });

  test("rejects schedule creation if duration exceeds candidate range", async () => {
    await expect(
      createSchedule({
        title: "오버플로우 일정",
        durationMinutes: 120,
        candidateDays: ["MON"],
        candidateStartHour: 10,
        candidateEndHour: 11,
      }),
    ).rejects.toThrow(
      "durationMinutes must not exceed the candidate time range",
    );
  });

  test("deleteScheduleByCreator는 생성자가 아니면 삭제를 거부한다", async () => {
    const created = await createSchedule({
      title: "삭제 권한 테스트",
      durationMinutes: 60,
      candidateDays: ["MON"],
      candidateStartHour: 9,
      candidateEndHour: 18,
      creatorId: "creator-1",
    });

    await expect(
      deleteScheduleByCreator(created.id, "other-user"),
    ).rejects.toThrow("forbidden");

    expect(await getSchedulePublic(created.id)).not.toBeNull();
  });

  test("deleteScheduleByCreator는 존재하지 않는 모임이면 거부한다", async () => {
    await expect(
      deleteScheduleByCreator("nonexistent-id", "creator-1"),
    ).rejects.toThrow("schedule not found");
  });

  test("deleteScheduleByCreator는 생성자가 호출하면 모임과 참여자를 함께 삭제한다", async () => {
    const created = await createSchedule({
      title: "삭제 성공 테스트",
      durationMinutes: 60,
      candidateDays: ["MON"],
      candidateStartHour: 9,
      candidateEndHour: 18,
      creatorId: "creator-1",
    });
    await addParticipantAvailability(created.id, {
      name: "민지",
      available: [{ day: "MON", startHour: 10, endHour: 12 }],
    });

    await deleteScheduleByCreator(created.id, "creator-1");

    expect(await getSchedulePublic(created.id)).toBeNull();
  });

  test("특정 날짜(YYYY-MM-DD) 후보로 모임 생성, 참여자 제출, 공통 시간 계산, 확정까지 동작한다", async () => {
    const created = await createSchedule({
      title: "송년회 날짜 정하기",
      durationMinutes: 120,
      candidateDays: ["2026-12-05", "2026-12-06"],
      candidateStartHour: 18,
      candidateEndHour: 22,
    });

    const pub = await getSchedulePublic(created.id);
    expect(pub?.candidateDays).toEqual(["2026-12-05", "2026-12-06"]);

    await addParticipantAvailability(created.id, {
      name: "민지",
      available: [
        { day: "2026-12-05", startHour: 18, endHour: 21 },
        { day: "2026-12-06", startHour: 19, endHour: 22 },
      ],
    });
    await addParticipantAvailability(created.id, {
      name: "준호",
      available: [{ day: "2026-12-05", startHour: 19, endHour: 22 }],
    });

    const hostView = await getScheduleForHost(created.id, created.hostToken);
    expect(hostView?.commonSlots).toEqual([
      { day: "2026-12-05", startHour: 19, endHour: 21 },
    ]);

    const confirmed = await confirmSchedule(created.id, created.hostToken, {
      day: "2026-12-05",
      startHour: 19,
      endHour: 21,
    });
    expect(confirmed.status).toBe("confirmed");
    expect(confirmed.confirmedSlot).toEqual({
      day: "2026-12-05",
      startHour: 19,
      endHour: 21,
    });
  });

  test("반례 C1·C2·C7 회귀: 게스트의 로그인 참여자 덮어쓰기 차단, 소요시간 미달 교집합 배제, 역순 날짜 정규 정렬", async () => {
    const created = await createSchedule({
      title: "불변 조건 회귀",
      durationMinutes: 120,
      candidateDays: ["2026-12-10", "2026-12-05"],
      candidateStartHour: 10,
      candidateEndHour: 15,
    });

    // C7: 역순 입력도 날짜 오름차순으로 정규 저장
    const pub = await getSchedulePublic(created.id);
    expect(pub?.candidateDays).toEqual(["2026-12-05", "2026-12-10"]);

    // C1: 로그인 참여자("user-auth")와 같은 이름의 비로그인 게스트 제출 시 별도 행으로 격리
    await addParticipantAvailability(created.id, {
      name: "민지",
      userId: "user-auth",
      available: [{ day: "2026-12-05", startHour: 10, endHour: 11 }],
    });
    await addParticipantAvailability(created.id, {
      name: "민지",
      available: [{ day: "2026-12-05", startHour: 10, endHour: 11 }],
    });

    const authRow = await getScheduleParticipantForUser(created.id, "user-auth");
    expect(authRow?.available).toEqual([{ day: "2026-12-05", startHour: 10, endHour: 11 }]);

    // C2: 120분 모임에 60분(10~11시)만 겹치면 commonSlots에서 제외
    const hostView = await getScheduleForHost(created.id, created.hostToken);
    expect(hostView?.participants).toHaveLength(2);
    expect(hostView?.commonSlots).toEqual([]);
  });
});
