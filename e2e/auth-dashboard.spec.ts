import { expect, test } from "@playwright/test";

test("user can sign up, log in, and access dashboard meetings and profile settings", async ({
  page,
}) => {
  test.slow();

  const testEmail = `member_${Date.now()}@example.com`;
  const testPhone = `010-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}`;
  const testNickname = `user_${Date.now().toString().slice(-6)}`;

  // 1. 회원가입
  await page.goto("/signup");

  const phoneInput = page.locator("#phoneNumber");
  await phoneInput.waitFor({ state: "visible", timeout: 10000 });
  await phoneInput.fill(testPhone);

  await page.locator("#nickname").fill(testNickname);
  await page.locator("#password").fill("Test1234!");
  await page.locator("#passwordConfirm").fill("Test1234!");
  await page.locator("#email").fill(testEmail);

  await page.getByRole("checkbox", { name: /만 14세 이상입니다/ }).check();
  await page.getByRole("checkbox", { name: /이용약관/ }).check();
  await page.getByRole("checkbox", { name: /개인정보수집/ }).check();
  await page.getByRole("button", { name: "회원가입" }).click();
  await expect(page.getByText("회원가입 완료")).toBeVisible({ timeout: 20000 });

  await page.goto("about:blank");

  // 2. 로그인 -> 대시보드 진입
  await page.goto("/login");

  const loginEmailInput = page.locator("#loginId");
  await loginEmailInput.waitFor({ state: "visible", timeout: 10000 });
  await loginEmailInput.fill(testEmail);
  await page.locator("#password").fill("Test1234!");
  await page.getByRole("button", { name: "로그인" }).click();

  await page.waitForURL("**/dashboard", { timeout: 60000 });

  // 3. 내 모임 목록 화면 확인
  await page.goto("/dashboard/meetings");
  await expect(
    page.getByRole("heading", { name: "내 모임 일정 관리" }),
  ).toBeVisible({ timeout: 15000 });

  // 4. 단순화된 계정 설정 화면 확인
  await page.goto("/dashboard/settings");
  await expect(page.getByRole("heading", { name: "계정 설정" })).toBeVisible({
    timeout: 15000,
  });
  await expect(page.getByText("내 프로필 설정")).toBeVisible();
  await expect(page.getByLabel("닉네임")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "프로필 저장" }),
  ).toBeVisible();
});
