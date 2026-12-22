import { expect, test, type Page } from "@playwright/test";
import { startSignedIn } from "./auth-session";

/** RECIPE-007 (cooking record from the detail), RECIPE-008 (compact filters), RECIPE-009 (register screen) and the UI-004 colours, against MSW. */

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

test.beforeEach(async ({ page }) => {
  await startSignedIn(page);
});

/** `SHOT_DIR=docs/refs/... pnpm test:e2e` also writes the phone screenshots used in the PR. */
async function shot(page: Page, name: string) {
  const dir = process.env.SHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

const freshStart = (page: Page, path: string) => page.goto(`${path}${path.includes("?") ? "&" : "?"}scenario=default`);
const settle = (page: Page) => page.waitForTimeout(400); // sheet slide-in

test("detail: two CTAs in the bottom bar; the record sheet saves without a meal and shows server field errors", async ({ page }) => {
  await freshStart(page, "/recipes/r-jeyuk");
  await expect(page.getByRole("heading", { level: 2, name: "제육볶음" })).toBeVisible();
  const source = page.getByRole("link", { name: /원본 영상 보기/ });
  await expect(source).toHaveAttribute("href", "https://www.youtube.com/watch?v=jeyuk001");
  await expect(source).toHaveAttribute("target", "_blank");
  await expect(page.getByRole("navigation", { name: "주요 화면" })).toHaveCount(0);
  await shot(page, "01-detail-ctas");

  await page.getByRole("button", { name: "요리 완료 · 기록하기" }).click();
  const sheet = page.getByRole("dialog", { name: "요리 기록 남기기" });
  await settle(page);
  await sheet.getByRole("radio", { name: "4점" }).click();
  await shot(page, "02-record-sheet");

  // Memo without a rating: the server answers 422 `fieldErrors.memo` and the sheet stays open.
  await sheet.getByRole("radio", { name: "4점" }).click(); // tapping the chosen star clears it
  await sheet.getByLabel(/메모/).fill("간을 줄여야겠다");
  await sheet.getByRole("button", { name: "기록 저장" }).click();
  await expect(sheet.getByRole("alert").filter({ hasText: "별점과 함께" })).toBeVisible();
  await shot(page, "03-record-sheet-validation-error");

  await sheet.getByRole("radio", { name: "4점" }).click();
  await sheet.getByRole("button", { name: "기록 저장" }).click();
  await expect(page.getByText("요리 기록을 남겼어요.")).toBeVisible();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("region", { name: "내 요리 기록" }).getByText("간을 줄여야겠다")).toBeVisible();
});

test("explore: quick chips and a filter button in one 160px sticky block; the sheet combines sort, category and applies on 레시피 보기", async ({ page }) => {
  await freshStart(page, "/explore");
  await expect(page.getByRole("listitem", { name: "김치볶음밥" })).toBeVisible();
  const chips = page.getByRole("group", { name: "빠른 선택" });
  const box = await chips.boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(160);
  expect(box!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole("button", { name: "메인" }).click();
  await expect(page).toHaveURL(/category=main/);
  await expect(page.getByRole("listitem", { name: "비빔밥" })).toBeVisible();
  await shot(page, "04-explore-chips");

  await page.getByRole("button", { name: /^필터/ }).click();
  const sheet = page.getByRole("dialog", { name: "필터" });
  await settle(page);
  await sheet.getByRole("button", { name: "추천순" }).click();
  await shot(page, "05-explore-filter-sheet");
  await sheet.getByRole("button", { name: "레시피 보기" }).click();
  await expect(page).toHaveURL(/sort=likes/);
  await expect(page.getByRole("button", { name: "필터, 2개 적용" })).toBeVisible();
});

test("register: paste a link, watch the progress card, review the extraction (colour option A throughout)", async ({ page }) => {
  await freshStart(page, "/");
  await shot(page, "10-home-nav-colour-a");

  await page.getByRole("navigation", { name: "주요 화면" }).getByRole("link", { name: "등록" }).click();
  await expect(page).toHaveURL(/\/recipes\/new$/);
  await page.getByLabel(/레시피 링크/).fill("https://www.youtube.com/watch?v=abc123xyz");
  await shot(page, "06-register-input");
  await page.getByRole("button", { name: "AI로 등록하기" }).click();

  await expect(page).toHaveURL(/\/recipes\?highlight=r-/);
  await expect(page.getByRole("list", { name: "분석 중인 레시피" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^필터/ })).toBeVisible();
  await shot(page, "07-register-progress");

  const attention = page.getByRole("region", { name: /검토 필요/ });
  await expect(attention).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("list", { name: "분석 중인 레시피" })).toHaveCount(0);
  await shot(page, "08-register-review-pinned");

  const id = new URL(page.url()).searchParams.get("highlight");
  await page.locator(`#recipe-${id}`).getByRole("button", { name: "검토하고 저장하기" }).click();
  await settle(page);
  await expect(page.getByRole("dialog", { name: "레시피 확인" })).toBeVisible();
  await shot(page, "09-register-review-sheet");
});

test("내 레시피: one control row with search, sort and filter; no floating add button", async ({ page }) => {
  await freshStart(page, "/recipes");
  await expect(page.getByRole("listitem", { name: "제육볶음" })).toBeVisible();
  await expect(page.getByRole("button", { name: "레시피 추가" })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "정렬" })).toBeVisible();
  const row = await page.getByRole("searchbox", { name: "레시피 이름 검색" }).boundingBox();
  expect(row!.y + row!.height).toBeLessThanOrEqual(180); // 160 + the 레시피 | 요리 기록 segment above the row (UI-004)
  await shot(page, "11-myrecipes-filter-row");
});
