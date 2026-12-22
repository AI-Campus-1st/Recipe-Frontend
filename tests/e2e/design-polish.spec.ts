import { expect, test, type Page } from "@playwright/test";
import { startSignedIn } from "./auth-session";

/** UI-007 (design system polish, unslop) and UI-003 (home), against MSW. Visual invariants are asserted; `SHOT_DIR` also writes the screenshots. */

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

async function shot(page: Page, name: string) {
  const dir = process.env.SHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

const freshStart = (page: Page, path: string) => page.goto(`${path}${path.includes("?") ? "&" : "?"}scenario=default`);
const settle = (page: Page) => page.waitForTimeout(400);
const PAPER = "rgb(246, 245, 240)";

test("tokens: paper page, white home, deep-green field, no shadow except the ＋ button and the link card", async ({ page }) => {
  await startSignedIn(page);
  await freshStart(page, "/");
  await expect(page.getByRole("region", { name: "오늘의 추천" })).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(PAPER);
  expect(await page.evaluate(() => document.documentElement.lang)).toBe("ko");
  expect(await page.evaluate(() => getComputedStyle(document.body).wordBreak)).toBe("keep-all");
  await expect(page.getByRole("region", { name: "요리담" })).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(page.locator(".app-frame")).toHaveCSS("background-color", "rgb(255, 255, 255)"); // home sits on white
  // Depth is surface steps + hairlines: the only boxes with a shadow are the centre ＋ tab's round button and the link card on the green edge.
  const shadowed = await page.evaluate(() =>
    [...document.querySelectorAll("body *")].filter((el) => getComputedStyle(el).boxShadow !== "none").map((el) => el.closest("a")?.getAttribute("href") ?? el.tagName),
  );
  expect(shadowed).toEqual(["/recipes/new", "/recipes/new"]);
});

// Home states (meals, latest log, no log, guest) are covered in home-h2.spec.ts.

test("screens in the new system: explore, detail, record sheet, register, 내 레시피, MY, login, gate", async ({ page }) => {
  await freshStart(page, "/explore");
  await expect(page.getByRole("button", { name: "잡채 상세 보기" })).toBeVisible();
  await shot(page, "05-explore");
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1, name: "로그인" })).toBeVisible();
  await shot(page, "12-login");
  await page.goto("/meals");
  await expect(page.getByRole("heading", { level: 2, name: /로그인이 필요해요/ })).toBeVisible();
  await shot(page, "13-guest-gate");

  await startSignedIn(page);
  await freshStart(page, "/recipes/r-jeyuk");
  await expect(page.getByRole("heading", { level: 2, name: "제육볶음" })).toBeVisible();
  await shot(page, "06-recipe-detail");
  await page.getByRole("button", { name: "요리 완료 · 기록하기" }).click();
  await settle(page);
  await page.getByRole("dialog").getByRole("radio", { name: "4점" }).click();
  await shot(page, "07-record-sheet");

  await freshStart(page, "/recipes/new");
  await expect(page.getByRole("heading", { level: 2, name: /링크만 붙여넣으면/ })).toBeVisible();
  await shot(page, "08-register");
  await freshStart(page, "/recipes");
  await expect(page.getByRole("listitem", { name: "제육볶음" })).toBeVisible();
  await shot(page, "09-my-recipes");
  await page.getByRole("tab", { name: /^요리 기록/ }).click();
  await expect(page.getByRole("list", { name: "요리 기록" })).toBeVisible();
  await shot(page, "10-my-cooking-logs");
  await freshStart(page, "/my");
  await expect(page.getByLabel("내 활동 요약").getByText("받은 추천")).toBeVisible();
  await expect(page.getByLabel("내 활동 요약").getByText("–")).toHaveCount(0);
  await shot(page, "11-my");
});
