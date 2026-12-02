import { afterEach, describe, expect, it, vi } from "vitest";
import { copyTextToClipboard } from "../clipboard";

describe("copyTextToClipboard", () => {
  const originalClipboard = navigator.clipboard;
  const originalExecCommand = (document as unknown as Record<string, unknown>)
    .execCommand;

  afterEach(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: originalClipboard,
      configurable: true,
    });
    if (originalExecCommand !== undefined) {
      (document as unknown as Record<string, unknown>).execCommand =
        originalExecCommand;
    } else {
      delete (document as unknown as Record<string, unknown>).execCommand;
    }
    vi.restoreAllMocks();
  });

  it("빈 문자열이면 복사를 시도하지 않고 false를 반환한다", async () => {
    const writeText = vi.fn();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    expect(await copyTextToClipboard("")).toBe(false);
    expect(writeText).not.toHaveBeenCalled();
  });

  it("navigator.clipboard.writeText가 성공하면 true를 반환한다", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    expect(await copyTextToClipboard("https://moim.kr/schedule/abc")).toBe(
      true,
    );
    expect(writeText).toHaveBeenCalledWith("https://moim.kr/schedule/abc");
  });

  it("Clipboard API 실패 시 execCommand('copy') 폴백 결과를 반환한다", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("permission denied"));
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    document.execCommand = vi.fn().mockReturnValue(true);
    expect(await copyTextToClipboard("fallback-text")).toBe(true);
    expect(document.execCommand).toHaveBeenCalledWith("copy");

    document.execCommand = vi.fn().mockReturnValue(false);
    expect(await copyTextToClipboard("fallback-text")).toBe(false);
  });

  it("Clipboard API와 execCommand가 모두 실패하거나 미지원이면 false를 반환한다", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: undefined,
      configurable: true,
    });
    document.execCommand = vi.fn(() => {
      throw new Error("unsupported");
    });

    expect(await copyTextToClipboard("some-text")).toBe(false);
  });
});
