import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TimeSlot } from "@/types/schedule";
import type { HostSchedule } from "./_components/types";
import { ScheduleRoomClient } from "./ScheduleRoomClient";

vi.mock("next/navigation", () => ({
  usePathname: () => "/schedule/sched-1",
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: null } }),
    },
  }),
}));

function selectGridCell(key: string) {
  const cell = document.querySelector(`[data-slot-key="${key}"]`) as HTMLElement;
  expect(cell).not.toBeNull();
  fireEvent.pointerDown(cell, {
    pointerId: 1,
    pointerType: "mouse",
    button: 0,
  });
  fireEvent.pointerUp(cell, {
    pointerId: 1,
    pointerType: "mouse",
    button: 0,
  });
}

function mergeSlots(slots: TimeSlot[]): TimeSlot[] {
  const sorted = [...slots].sort((a, b) => a.startHour - b.startHour);
  const merged: TimeSlot[] = [];
  for (const slot of sorted) {
    const last = merged[merged.length - 1];
    if (last && last.day === slot.day && slot.startHour <= last.endHour) {
      last.endHour = Math.max(last.endHour, slot.endHour);
    } else {
      merged.push({ ...slot });
    }
  }
  return merged;
}

describe("ScheduleRoomClient", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.scrollTo = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  function setupFetchMock() {
    const state: HostSchedule = {
      id: "sched-1",
      title: "12월 송년회",
      durationMinutes: 60,
      candidateDays: ["2026-12-05"],
      candidateStartHour: 18,
      candidateEndHour: 22,
      participantCount: 0,
      status: "open",
      createdAt: "2026-12-01T00:00:00Z",
      participants: [],
      commonSlots: [],
    };

    vi.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url === "/api/auth/me") {
        return new Response(JSON.stringify({ success: false, user: null }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url === "/api/schedules/sched-1" && (!init || !init.method || init.method === "GET")) {
        return new Response(
          JSON.stringify({
            schedule: state,
            isHost: false,
            hasSubmittedAvailability: false,
            participantName: null,
            isAuthenticated: false,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (
        url === "/api/schedules/sched-1/availability" &&
        init?.method === "POST"
      ) {
        const body = JSON.parse(String(init.body)) as {
          name: string;
          available: TimeSlot[];
        };
        const merged = mergeSlots(body.available);
        const existingIndex = state.participants.findIndex(
          (p) => p.name === body.name,
        );
        const entry = {
          id: existingIndex >= 0 ? state.participants[existingIndex].id : "p1",
          name: body.name,
          available: merged,
          submittedAt: "2026-12-02T05:00:00.000Z",
          userId: null,
        };
        if (existingIndex >= 0) {
          state.participants[existingIndex] = entry;
        } else {
          state.participants.push(entry);
        }
        state.participantCount = state.participants.length;
        state.commonSlots = state.participants[0]?.available ?? [];

        return new Response(
          JSON.stringify({
            participant: entry,
            schedule: {
              id: state.id,
              title: state.title,
              durationMinutes: state.durationMinutes,
              candidateDays: state.candidateDays,
              candidateStartHour: state.candidateStartHour,
              candidateEndHour: state.candidateEndHour,
              participantCount: state.participantCount,
              status: state.status,
            },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url === "/api/schedules/sched-1/insight") {
        return new Response(
          JSON.stringify({ insight: null, source: null, fallbackSlots: [] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response(JSON.stringify({}), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    });

    return state;
  }

  it("모임방에서 가짜 시간표 사진 스캔과 에브리타임 입력 UI를 노출하지 않는다", async () => {
    setupFetchMock();
    render(<ScheduleRoomClient scheduleId="sched-1" hostToken="" />);

    await screen.findByRole("heading", { name: "가능한 시간을 알려주세요" });
    expect(screen.queryByText("시간표 사진 스캔")).not.toBeInTheDocument();
    expect(
      screen.queryByPlaceholderText("https://everytime.kr/@..."),
    ).not.toBeInTheDocument();
    expect(screen.getAllByText("12/5(토)").length).toBeGreaterThanOrEqual(2);
  });

  it("참여자가 제출 후 수정 버튼을 누르면 기존 이름·선택이 복원되고, 결과 보기 시 최신 결과를 표시한다", async () => {
    setupFetchMock();
    const user = userEvent.setup();
    render(<ScheduleRoomClient scheduleId="sched-1" hostToken="" />);

    const nameInput = await screen.findByLabelText("이름");
    await user.type(nameInput, "민지");

    selectGridCell("2026-12-05-19");
    selectGridCell("2026-12-05-20");

    await user.click(screen.getByRole("button", { name: "가능 시간 제출" }));

    await screen.findByRole("heading", { name: "가능 시간이 제출되었습니다" });

    // 수정 흐름 검증: 이름과 기존 선택 칸(19시, 20시)이 복원되어야 한다.
    await user.click(screen.getByRole("button", { name: "내 가능 시간 수정" }));
    expect(screen.getByLabelText("이름")).toHaveValue("민지");
    expect(
      document.querySelector('[data-slot-key="2026-12-05-19"]'),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      document.querySelector('[data-slot-key="2026-12-05-20"]'),
    ).toHaveAttribute("aria-selected", "true");

    // 21시 추가 선택 후 재제출
    selectGridCell("2026-12-05-21");
    await user.click(
      screen.getByRole("button", { name: "가능 시간 수정 저장" }),
    );
    await screen.findByRole("heading", { name: "가능 시간이 제출되었습니다" });

    // 결과 현황 보기 클릭 시 최신 HostSchedule(participants, commonSlots)로 전환되어야 한다.
    await user.click(screen.getByRole("button", { name: "결과 현황 보기" }));
    await screen.findByText("1명이 응답했습니다. 공통 가능 시간을 확인할 수 있습니다.");
    expect(
      within(screen.getByTestId("common-slots")).getByText(
        "12월 5일 (토) 19:00-22:00",
        { exact: true },
      ),
    ).toBeInTheDocument();
  });
});
