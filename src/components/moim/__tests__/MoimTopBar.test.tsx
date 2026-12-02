import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MoimTopBar } from "../MoimTopBar";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

describe("MoimTopBar", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it("비로그인 상태에서는 모임 만들기와 로그인만 노출하고 보호 메뉴를 숨긴다", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: false, user: null }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(<MoimTopBar />);

    await screen.findByRole("link", { name: "로그인" });
    expect(screen.getByRole("link", { name: "모임 만들기" })).toHaveAttribute(
      "href",
      "/schedule/create",
    );
    expect(screen.queryByText("내 모임")).not.toBeInTheDocument();
    expect(screen.queryByText("캘린더 등록하기")).not.toBeInTheDocument();
    expect(screen.queryByText("설정")).not.toBeInTheDocument();
  });

  it("로그인 상태에서는 홈·내 모임·모임 만들기와 사용자 메뉴 버튼을 표시한다", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          user: { nickname: "민지", email: "minji@example.com" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<MoimTopBar />);

    await screen.findByRole("button", { name: "사용자 메뉴" });
    expect(screen.getByRole("link", { name: "홈" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "내 모임" })).toHaveAttribute(
      "href",
      "/dashboard/meetings",
    );
    expect(screen.getByRole("link", { name: "모임 만들기" })).toHaveAttribute(
      "href",
      "/schedule/create",
    );
  });
});
