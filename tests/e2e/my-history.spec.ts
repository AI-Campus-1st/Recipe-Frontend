import { expect, test, type Page } from "@playwright/test";
import { startSignedIn } from "./auth-session";

/** UI-002 (MY + logout sheet), UI-004 (내 레시피 segments, cooking history) and UI-007 (sign-up onboarding), against MSW. */

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

/** `SHOT_DIR=docs/refs/... pnpm test:e2e` also writes the phone screenshots used in the PR. */
async function shot(page: Page, name: string) {
  const dir = process.env.SHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

const freshStart = (page: Page, path: string) => page.goto(`${path}${path.includes("?") ? "&" : "?"}scenario=default`);
const settle = (page: Page) => page.waitForTimeout(400); // sheet slide-in

test("MY shows the summary and 요리 기록 (no meal or shopping links), and logout asks first", async ({ page }) => {
  await startSignedIn(page);
  await freshStart(page, "/my");
  await expect(page.getByRole("heading", { level: 1, name: "MY" })).toBeVisible();
  const stats = page.getByLabel("내 활동 요약");
  await expect(stats.getByText("받은 추천")).toBeVisible();
  await expect(stats.getByText("–")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "요리 기록" })).toBeVisible();
  await expect(page.getByRole("link", { name: "주간 식단" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^장보기/ })).toHaveCount(0);
  await shot(page, "01-my");

  await page.getByRole("button", { name: "로그아웃" }).click();
  await settle(page);
  await shot(page, "02-logout-sheet");
  await page.getByRole("dialog").getByRole("button", { name: "취소" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "MY" })).toBeVisible();

  await page.getByRole("link", { name: "요리 기록" }).click();
  await expect(page).toHaveURL(/\/recipes\?view=logs$/);
});

test("내 레시피: recipes segment, then the cooking history with a new record on top", async ({ page }) => {
  await startSignedIn(page);
  await freshStart(page, "/recipes");
  await expect(page.getByRole("tab", { name: /^레시피/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("listitem", { name: "제육볶음" })).toBeVisible();
  await expect(page.getByRole("listitem", { name: "잡채" })).toHaveCount(0); // someone else's recipe
  await shot(page, "03-my-recipes");

  await page.getByRole("tab", { name: /^요리 기록/ }).click();
  const list = page.getByRole("list", { name: "요리 기록" });
  await expect(list).toBeVisible();
  await expect(page).toHaveURL(/view=logs/);
  await shot(page, "04-cooking-history");

  // Record cooking on a recipe: it shows up first in the history.
  await page.goto("/recipes/r-jeyuk");
  await page.getByRole("button", { name: "요리 완료 · 기록하기" }).click();
  const sheet = page.getByRole("dialog", { name: "요리 기록 남기기" });
  await settle(page);
  await sheet.getByRole("radio", { name: "5점" }).click();
  await sheet.getByRole("button", { name: "기록 저장" }).click();
  await expect(sheet).toBeHidden();
  await page.goto("/recipes?view=logs");
  const first = page.getByRole("list", { name: "요리 기록" }).getByRole("link").first();
  await expect(first).toContainText("제육볶음");
  await first.click();
  await expect(page).toHaveURL(/\/recipes\/r-jeyuk$/);
});

test("sign-up ends on the onboarding card; the password can be shown", async ({ page }) => {
  await freshStart(page, "/signup");
  await page.getByLabel(/^아이디/).fill("onboard_cook");
  await page.getByLabel(/^비밀번호(?! 확인)/).fill("password123");
  await page.getByLabel(/^비밀번호 확인/).fill("password123");
  await page.getByRole("button", { name: "보기" }).first().click();
  await expect(page.getByLabel(/^비밀번호(?! 확인)/)).toHaveAttribute("type", "text");
  await shot(page, "05-signup-password-shown");
  await page.getByRole("button", { name: "가입하기" }).click();
  await expect(page.getByRole("link", { name: "첫 레시피 등록하기" })).toBeVisible();
  await shot(page, "06-signup-onboarding");
  await page.getByRole("link", { name: "첫 레시피 등록하기" }).click();
  await expect(page).toHaveURL(/\/recipes\/new$/);
});
