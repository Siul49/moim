import { describe, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { InAppBrowserBanner } from "../InAppBrowserBanner";
import { detectInAppBrowser } from "@/lib/browser/in-app-browser";

describe("InAppBrowserBanner", () => {
  test("일반 브라우저에서는 배너를 렌더링하지 않는다", () => {
    const chrome = detectInAppBrowser(
      "Mozilla/5.0 (Windows NT 10.0) Chrome/126.0.0.0 Safari/537.36",
    );
    const { container } = render(<InAppBrowserBanner browserInfo={chrome} />);
    expect(container.firstChild).toBeNull();
  });

  test("카카오톡 iOS 인앱 브라우저에서는 Safari로 열기 버튼과 링크 복사 버튼을 표시한다", () => {
    const kakaoIos = detectInAppBrowser("iPhone KAKAOTALK 10.7.0");
    render(
      <InAppBrowserBanner
        browserInfo={kakaoIos}
        featureLabel="Google 로그인"
      />,
    );

    expect(screen.getByTestId("inapp-browser-banner")).toBeInTheDocument();
    expect(screen.getByText(/카카오톡에서는 Google 로그인/)).toBeInTheDocument();
    expect(screen.getByTestId("open-external-browser-btn")).toHaveTextContent(
      "Safari로 열기",
    );
    expect(screen.getByTestId("copy-inapp-url-btn")).toBeInTheDocument();
  });

  test("iOS 인스타그램 인앱 브라우저에서는 외부 스킴 대신 링크 복사 안내만 표시한다", () => {
    const igIos = detectInAppBrowser("iPhone Instagram 330.0");
    render(<InAppBrowserBanner browserInfo={igIos} />);

    expect(screen.getByTestId("inapp-browser-banner")).toBeInTheDocument();
    expect(
      screen.queryByTestId("open-external-browser-btn"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("copy-inapp-url-btn")).toBeInTheDocument();
  });
});
