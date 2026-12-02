import { expect, test } from "@playwright/test";

test("guest host can open create page directly from home and generate safe links", async ({
  page,
}) => {
  test.slow();

  // 1. 비로그인 상태에서 랜딩 진입 후 "지금 모임 만들기" 클릭 -> 로그인 없이 바로 생성 페이지 이동
  await page.goto("/");
  await page.getByRole("link", { name: "지금 모임 만들기" }).first().click();
  await page.waitForURL("**/schedule/create", { timeout: 20000 });

  const titleInput = page.getByLabel("모임 제목");
  await titleInput.waitFor({ state: "visible", timeout: 15000 });
  await titleInput.fill("제품 인터뷰");

  const durationInput = page.getByLabel("예상 소요시간");
  await durationInput.fill("60");

  // 2. 1화면 폼 제출 -> 초대 링크 생성 완료
  await page.getByRole("button", { name: "초대 링크 만들기" }).click();
  await expect(page.getByText("초대 링크가 준비됐습니다")).toBeVisible({
    timeout: 15000,
  });

  const participantLink = await page
    .getByTestId("participant-link")
    .inputValue();
  const hostLink = await page.getByTestId("host-link").inputValue();

  expect(participantLink).toContain("/schedule/");
  expect(participantLink).not.toContain("hostToken=");
  expect(hostLink).toContain("/schedule/");
  expect(hostLink).toContain("hostToken=");

  // 3. 호스트 링크로 결과 화면 진입 확인
  await page.goto(hostLink);
  await expect(
    page.getByRole("heading", { name: "제품 인터뷰" }),
  ).toBeVisible({ timeout: 15000 });
  await expect(page.getByText("아직 제출한 참여자가 없습니다")).toBeVisible({
    timeout: 15000,
  });
});
