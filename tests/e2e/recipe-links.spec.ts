import { expect, test } from "@playwright/test";
import { startSignedIn } from "./auth-session";

test("a recipe card is a real link: new tab by modifier click, Enter from the keyboard, back to the list", async ({ page, context }) => {
  await page.goto("/explore?sort=cooks");
  const card = page.getByRole("link", { name: "제육볶음 상세 보기" });
  await expect(card).toHaveAttribute("href", "/recipes/r-jeyuk");

  const [tab] = await Promise.all([context.waitForEvent("page"), card.click({ modifiers: ["ControlOrMeta"] })]);
  await expect(tab).toHaveURL(/\/recipes\/r-jeyuk$/);
  await expect(page).toHaveURL(/\/explore\?sort=cooks$/);
  await tab.close();

  await card.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/recipes\/r-jeyuk$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/explore\?sort=cooks$/);
  await expect(card).toBeVisible();
});

test("the delete button on a card does not open the recipe", async ({ page }) => {
  await startSignedIn(page);
  await page.goto("/recipes");
  await page.getByRole("button", { name: "제육볶음 삭제" }).click();
  await expect(page.getByRole("dialog", { name: "레시피 삭제" })).toBeVisible();
  await expect(page).toHaveURL(/\/recipes$/);
});

test("guest on /recipes/new asks for no units; after logging in from there the modal lists them", async ({ page }) => {
  const units: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/units") units.push(request.url());
  });
  await page.goto("/recipes/new");
  await page.getByRole("button", { name: "직접 입력하기" }).click();
  const sheet = page.getByRole("dialog", { name: "로그인이 필요해요" });
  await expect(sheet).toBeVisible();
  expect(units).toHaveLength(0);

  await sheet.getByRole("link", { name: "로그인" }).click();
  await page.getByLabel(/^아이디/).fill("demo_cook");
  await page.getByLabel(/^비밀번호/).fill("password123");
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page).toHaveURL(/\/recipes\/new$/);
  expect(units).toHaveLength(0);

  await page.getByRole("button", { name: "직접 입력하기" }).click();
  await expect(page.getByLabel("재료 1 단위").getByRole("option", { name: "큰술" })).toBeAttached();
  expect(units).toHaveLength(1);
});
