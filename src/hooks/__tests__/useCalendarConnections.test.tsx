import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCalendarConnections } from "../useCalendarConnections";

describe("useCalendarConnections", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("마운트 시 /api/calendar/status를 조회해 Google·iCloud 연동 상태를 반영한다", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          googleConnected: true,
          googleEmail: "host@gmail.com",
          icloudConnected: false,
          icloudAppleId: "",
        }),
        { status: 200 },
      ),
    );

    const { result } = renderHook(() => useCalendarConnections());

    await waitFor(() => expect(result.current.isStatusLoading).toBe(false));
    expect(fetchMock).toHaveBeenCalledWith("/api/calendar/status");
    expect(result.current.googleConnected).toBe(true);
    expect(result.current.googleEmail).toBe("host@gmail.com");
    expect(result.current.icloudConnected).toBe(false);
  });

  it("connectIcloud 성공 시 상태를 갱신하고 refreshStatus를 호출하며, 실패 시 에러를 반환한다", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "인증 실패" }), { status: 401 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ connectionId: "ic-1" }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            googleConnected: false,
            googleEmail: "",
            icloudConnected: true,
            icloudAppleId: "user@icloud.com",
          }),
          { status: 200 },
        ),
      );

    const { result } = renderHook(() =>
      useCalendarConnections({ autoLoad: false }),
    );

    let failResult;
    await act(async () => {
      failResult = await result.current.connectIcloud({
        appleId: "user@icloud.com",
        appPassword: "bad-password",
      });
    });
    expect(failResult).toEqual({ ok: false, error: "인증 실패" });
    expect(result.current.icloudConnected).toBe(false);

    let okResult;
    await act(async () => {
      okResult = await result.current.connectIcloud({
        appleId: "user@icloud.com",
        appPassword: "abcd-efgh-ijkl-mnop",
      });
    });
    expect(okResult).toEqual({ ok: true });
    expect(result.current.icloudConnected).toBe(true);
    expect(result.current.icloudAppleId).toBe("user@icloud.com");
  });

  it("disconnectGoogle 성공 시 Google 연동 상태를 초기화한다", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            googleConnected: true,
            googleEmail: "host@gmail.com",
            icloudConnected: false,
            icloudAppleId: "",
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true }), { status: 200 }),
      );

    const { result } = renderHook(() => useCalendarConnections());
    await waitFor(() => expect(result.current.googleConnected).toBe(true));

    await act(async () => {
      const res = await result.current.disconnectGoogle();
      expect(res).toEqual({ ok: true });
    });
    expect(result.current.googleConnected).toBe(false);
    expect(result.current.googleEmail).toBe("");
  });

  it("disconnectIcloud 성공 시 iCloud 연동 상태를 초기화한다", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            googleConnected: false,
            googleEmail: "",
            icloudConnected: true,
            icloudAppleId: "user@icloud.com",
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true }), { status: 200 }),
      );

    const { result } = renderHook(() => useCalendarConnections());
    await waitFor(() => expect(result.current.icloudConnected).toBe(true));

    await act(async () => {
      const res = await result.current.disconnectIcloud();
      expect(res).toEqual({ ok: true });
    });
    expect(result.current.icloudConnected).toBe(false);
    expect(result.current.icloudAppleId).toBe("");
  });
});
