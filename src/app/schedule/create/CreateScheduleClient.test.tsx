import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CreateScheduleClient } from "./CreateScheduleClient";

const SCHEDULE_ID = "abc123token";

function mockSchedulesApi() {
  return vi.spyOn(global, "fetch").mockImplementation(
    async () =>
      new Response(
        JSON.stringify({
          schedule: { id: SCHEDULE_ID },
          participantPath: `/schedule/${SCHEDULE_ID}`,
          hostPath: `/schedule/${SCHEDULE_ID}`,
          hostToken: "host-token",
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      ),
  );
}

async function submitAndWaitForLinks(user: ReturnType<typeof userEvent.setup>) {
  const titleInput = screen.getByLabelText("모임 제목") as HTMLInputElement;
  if (!titleInput.value) {
    await user.type(titleInput, "12월 동기 모임");
  }
  await user.click(screen.getByRole("button", { name: "초대 링크 만들기" }));
  await screen.findByText(/초대 링크가 준비됐습니다/);
}

describe("CreateScheduleClient 1화면 날짜 생성 및 복사 피드백", () => {
  let clipboardText = "";
  const mockWriteText = vi.fn();
  const mockReadText = vi.fn();

  function mockClipboard(writeTextImpl: unknown, readTextImpl: unknown) {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: writeTextImpl,
        readText: readTextImpl,
      },
      configurable: true,
      writable: true,
    });
  }

  beforeEach(() => {
    clipboardText = "";
    mockWriteText.mockReset();
    mockReadText.mockReset();

    mockWriteText.mockImplementation(async (text: string) => {
      clipboardText = text;
      return Promise.resolve();
    });
    mockReadText.mockImplementation(async () => {
      return Promise.resolve(clipboardText);
    });

    mockClipboard(mockWriteText, mockReadText);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
    if ("execCommand" in document) {
      delete (document as unknown as Record<string, unknown>).execCommand;
    }
  });

  it("하단 노란 '참여자 링크 복사' 버튼 클릭 시 클립보드에 쓰고 '복사됨'으로 바뀐다", async () => {
    mockSchedulesApi();
    const user = userEvent.setup();
    render(<CreateScheduleClient />);
    await submitAndWaitForLinks(user);

    const yellowButton = screen.getByTestId("copy-participant-link-bottom");
    await user.click(yellowButton);

    const text = await navigator.clipboard.readText();
    expect(text).toBe(`${window.location.origin}/schedule/${SCHEDULE_ID}`);
    await screen.findByRole("button", { name: "복사됨" });
  });

  it("링크 입력칸 안의 복사 아이콘 클릭 시 클립보드에 쓰고 '복사됨' 상태가 된다", async () => {
    mockSchedulesApi();
    const user = userEvent.setup();
    render(<CreateScheduleClient />);
    await submitAndWaitForLinks(user);

    const hostCopy = screen.getByRole("button", {
      name: "호스트 결과 링크 복사",
    });
    await user.click(hostCopy);

    const text = await navigator.clipboard.readText();
    expect(text).toBe(`${window.location.origin}/schedule/${SCHEDULE_ID}`);
    await screen.findByRole("button", { name: "호스트 결과 링크 복사됨" });
  });

  it("클립보드 API 실패 시 폴백을 시도하고 실패하면 '복사됨' 상태로 바뀌지 않는다", async () => {
    mockSchedulesApi();
    const user = userEvent.setup();
    mockWriteText.mockImplementation(() =>
      Promise.reject(new Error("Permission denied")),
    );
    mockClipboard(mockWriteText, mockReadText);
    document.execCommand = vi.fn().mockReturnValue(false);

    render(<CreateScheduleClient />);
    await submitAndWaitForLinks(user);

    const yellowButton = screen.getByTestId("copy-participant-link-bottom");
    await user.click(yellowButton);

    expect(
      screen.queryByRole("button", { name: "복사됨" }),
    ).not.toBeInTheDocument();
    expect(yellowButton.textContent).toContain("참여자 링크 복사");
    expect(document.execCommand).toHaveBeenCalledWith("copy");
  });

  it("클립보드 API 실패 시 execCommand 폴백이 성공하면 '복사됨' 상태로 바뀐다", async () => {
    mockSchedulesApi();
    const user = userEvent.setup();
    mockWriteText.mockImplementation(() =>
      Promise.reject(new Error("Not available")),
    );
    mockClipboard(mockWriteText, mockReadText);
    document.execCommand = vi.fn().mockReturnValue(true);

    render(<CreateScheduleClient />);
    await submitAndWaitForLinks(user);

    const yellowButton = screen.getByTestId("copy-participant-link-bottom");
    await user.click(yellowButton);

    await screen.findByRole("button", { name: "복사됨" });
    expect(document.execCommand).toHaveBeenCalledWith("copy");
  });

  it("복사 버튼이 resetMs 후 자동으로 초기 상태로 돌아간다", async () => {
    mockSchedulesApi();
    const user = userEvent.setup();
    render(<CreateScheduleClient />);
    await submitAndWaitForLinks(user);

    vi.useFakeTimers();

    const yellowButton = screen.getByTestId("copy-participant-link-bottom");
    fireEvent.click(yellowButton);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });

    expect(yellowButton.textContent).toContain("복사됨");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1800);
    });

    expect(yellowButton.textContent).toContain("참여자 링크 복사");

    vi.useRealTimers();
  });

  it("로그인 호스트로 완료 화면에 진입하면 가입 유도 대신 대시보드 관리 안내를 표시한다", async () => {
    mockSchedulesApi();
    const user = userEvent.setup();
    render(<CreateScheduleClient isLoggedIn />);
    await submitAndWaitForLinks(user);

    expect(
      screen.getByText("대시보드에 자동 저장되었습니다"),
    ).toBeInTheDocument();
    const manageLink = screen.getByRole("link", {
      name: "내 모임 대시보드에서 관리하기",
    });
    expect(manageLink).toHaveAttribute("href", "/dashboard/meetings");
    expect(
      screen.queryByText("모임 목록 저장하기 (선택)"),
    ).not.toBeInTheDocument();
  });

  it("initialDraft가 주어지면 이전 모임 설정을 폼에 채우고 초기화 버튼으로 비울 수 있다", async () => {
    mockSchedulesApi();
    const user = userEvent.setup();
    render(
      <CreateScheduleClient
        initialDraft={{
          sourceId: "prev-1",
          sourceTitle: "정기 회의 3차",
          title: "정기 회의 4차",
          durationMinutes: 90,
          candidateDays: ["TUE", "THU"],
          candidateStartHour: 14,
          candidateEndHour: 17,
          selectedSlots: [
            "TUE-14",
            "TUE-15",
            "TUE-16",
            "THU-14",
            "THU-15",
            "THU-16",
          ],
        }}
      />,
    );

    expect(screen.getByTestId("cloned-draft-banner")).toBeInTheDocument();
    expect(screen.getByLabelText("모임 제목")).toHaveValue("정기 회의 4차");
    expect(screen.getByLabelText("예상 소요시간")).toHaveValue(90);

    await user.click(screen.getByRole("button", { name: "직접 새로 작성" }));

    expect(screen.queryByTestId("cloned-draft-banner")).not.toBeInTheDocument();
    expect(screen.getByLabelText("모임 제목")).toHaveValue("");
    expect(screen.getByLabelText("예상 소요시간")).toHaveValue(60);
  });

  it("특정 날짜 프리셋을 선택하고 제출하면 candidateDays에 YYYY-MM-DD 배열을 전송한다", async () => {
    const fetchSpy = mockSchedulesApi();
    const user = userEvent.setup();
    render(<CreateScheduleClient />);

    await user.type(screen.getByLabelText("모임 제목"), "연말 저녁 모임");
    await user.click(screen.getByRole("button", { name: "초기화" }));

    const activeDayButtons = document.querySelectorAll(
      'button[data-date-key]:not([disabled])',
    );
    expect(activeDayButtons.length).toBeGreaterThanOrEqual(2);

    const firstKey = activeDayButtons[0].getAttribute("data-date-key")!;
    const secondKey = activeDayButtons[1].getAttribute("data-date-key")!;
    await user.click(activeDayButtons[0]);
    await user.click(activeDayButtons[1]);

    await user.click(screen.getByRole("button", { name: "저녁 (18~23시)" }));
    await user.click(screen.getByRole("button", { name: "초대 링크 만들기" }));
    await screen.findByText(/초대 링크가 준비됐습니다/);

    const scheduleCall = fetchSpy.mock.calls.find(
      ([url]) => url === "/api/schedules",
    );
    expect(scheduleCall).toBeDefined();
    const body = JSON.parse(String(scheduleCall![1]?.body));
    expect(body).toMatchObject({
      title: "연말 저녁 모임",
      durationMinutes: 60,
      candidateDays: [firstKey, secondKey],
      candidateStartHour: 18,
      candidateEndHour: 23,
    });
  });

  it("후보 날짜는 14일을 초과해 선택하려 하면 안내 메시지를 표시한다", async () => {
    mockSchedulesApi();
    const user = userEvent.setup();
    render(<CreateScheduleClient />);

    await user.click(screen.getByRole("button", { name: "초기화" }));

    let clicked = 0;
    while (clicked < 15) {
      const unselected = Array.from(
        document.querySelectorAll<HTMLButtonElement>(
          'button[data-date-key]:not([disabled])[aria-pressed="false"]',
        ),
      );
      if (unselected.length === 0) {
        await user.click(screen.getByRole("button", { name: "다음 달" }));
        continue;
      }
      await user.click(unselected[0]);
      clicked += 1;
    }

    expect(screen.getByRole("alert")).toHaveTextContent(
      "후보 날짜는 최대 14일까지 선택할 수 있습니다.",
    );
  });
});
