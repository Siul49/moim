import { expect, test } from "@playwright/test";

test("participant can submit and edit availability for specific dates and host can confirm a common slot", async ({
  page,
  request,
}) => {
  const createResponse = await request.post("/api/schedules", {
    data: {
      title: "스터디 모임",
      durationMinutes: 60,
      candidateDays: ["2026-12-05"],
      candidateStartHour: 10,
      candidateEndHour: 13,
    },
  });
  expect(createResponse.ok()).toBe(true);
  const created = await createResponse.json();

  await page.goto(created.participantPath, { timeout: 20000 });
  await expect(
    page.getByRole("heading", { name: "스터디 모임" }),
  ).toBeVisible({
    timeout: 20000,
  });

  await page.getByLabel("이름").fill("민지");
  await page.locator('[data-slot-key="2026-12-05-10"]').click();
  await page.locator('[data-slot-key="2026-12-05-11"]').click();
  await page.getByRole("button", { name: "가능 시간 제출" }).click();

  await expect(
    page.getByRole("heading", { name: "가능 시간이 제출되었습니다" }),
  ).toBeVisible({
    timeout: 15000,
  });

  // 제출 직후 내 가능 시간 수정 -> 12시 추가 선택 후 저장
  await page.getByRole("button", { name: "내 가능 시간 수정" }).click();
  await expect(page.getByLabel("이름")).toHaveValue("민지");
  await expect(
    page.locator('[data-slot-key="2026-12-05-10"]'),
  ).toHaveAttribute("aria-selected", "true");
  await page.locator('[data-slot-key="2026-12-05-12"]').click();
  await page.getByRole("button", { name: "가능 시간 수정 저장" }).click();

  await expect(
    page.getByRole("heading", { name: "가능 시간이 제출되었습니다" }),
  ).toBeVisible({
    timeout: 15000,
  });

  // 제출 직후 결과 현황 보기 전환 검증
  await page.getByRole("button", { name: "결과 현황 보기" }).click();
  await expect(
    page
      .getByTestId("common-slots")
      .getByText("12월 5일 (토) 10:00-13:00", { exact: true }),
  ).toBeVisible({ timeout: 15000 });

  await page.goto(created.hostPath);
  await expect(page.getByText("민지", { exact: true })).toBeVisible({
    timeout: 15000,
  });
  await expect(
    page
      .getByTestId("common-slots")
      .getByText("12월 5일 (토) 10:00-13:00", { exact: true }),
  ).toBeVisible();

  const commonSlots = page.getByTestId("common-slots");
  const targetSlot = commonSlots
    .getByRole("listitem")
    .filter({ hasText: "12월 5일 (토) 10:00-13:00" });
  await targetSlot.getByRole("button", { name: "이 시간 확정" }).click();
  await expect(page.getByText("시간이 확정되었습니다")).toBeVisible();
});
