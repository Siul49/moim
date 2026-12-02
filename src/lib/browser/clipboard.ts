/**
 * 브라우저 클립보드 복사 유틸리티.
 *
 * HTTPS/Clipboard API가 가능하면 `navigator.clipboard.writeText`를 사용하고,
 * 인앱 브라우저·구형 환경 등에서는 숨겨진 textarea + `document.execCommand("copy")`로 폴백한다.
 */
export async function copyTextToClipboard(value: string): Promise<boolean> {
  if (!value) {
    return false;
  }

  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // 보안 컨텍스트가 아니거나 권한이 거부되면 아래 레거시 방식으로 폴백
  }

  try {
    if (typeof document === "undefined") {
      return false;
    }
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return Boolean(ok);
  } catch {
    return false;
  }
}
