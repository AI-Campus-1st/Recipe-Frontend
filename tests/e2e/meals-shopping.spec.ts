import { expect, test, type Page } from "@playwright/test";
import { startSignedIn } from "./auth-session";

/** UI-009 / UI-010: the 식단 calendar and the date-range shopping list on the MSW-mocked app, at the approved mockup states. */

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

const TODAY = "2026-12-22"; // Tuesday
const DB_KEY = "recipe-app-mock-db-v4";
const TOKEN = "mock-access.u-demo.9999999999";

/** `SHOT_DIR=docs/refs/... pnpm test:e2e meals-shopping` also writes the phone screenshots used in the PR. */
async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  const dir = process.env.SHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

type Db = { entries: Array<{ id: string; date: string; recipeId: string; completedAt: string | null; cookingLogId: string | null }>; logs: Array<Record<string, unknown>> };

/** Reseeds the mock database, optionally edits it in localStorage, and reloads (no `?scenario=`, which would reseed again). */
async function startWith(page: Page, path: string, edit?: (db: Db) => void) {
  await startSignedIn(page);
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));
  await page.goto(`${path}${path.includes("?") ? "&" : "?"}scenario=default`);
  if (!edit) return;
  await page.waitForFunction((key) => !!window.localStorage.getItem(key), DB_KEY);
  await page.evaluate(
    ([key, source]) => {
      const db = JSON.parse(window.localStorage.getItem(key) ?? "{}");
      new Function("db", source)(db);
      window.localStorage.setItem(key, JSON.stringify(db));
    },
    [DB_KEY, `(${edit.toString()})(db)`] as const,
  );
  await page.goto(path);
}

/** Calls the mocked API from the page, like a second client (a meal added elsewhere). */
async function api<T = unknown>(page: Page, method: string, path: string, body?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p, b, token]) => {
      const response = await fetch(`http://localhost:8000${p}`, {
        method: m,
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: b ? JSON.stringify(b) : undefined,
      });
      return response.status === 204 ? null : await response.json();
    },
    [method, path, body ?? null, TOKEN] as const,
  ) as Promise<T>;
}

const panel = (page: Page, day: string) => page.getByRole("region", { name: `${day} 식단` });
const sheetOpen = (page: Page, name: string | RegExp) => page.getByRole("dialog", { name });

test("calendar: today with three recipes, the edit sheet, a past day, an empty day", async ({ page }) => {
  await startWith(page, "/meals", (db) => {
    // 12/20 was cooked: one completed meal with a rated log.
    const entry = db.entries.find((e) => e.date === "2026-12-20" && e.recipeId === "r-doenjang")!;
    entry.completedAt = "2026-12-20T19:00:00.000Z";
    entry.cookingLogId = "log-1220";
    db.logs.push({ id: "log-1220", entryId: entry.id, recipeId: "r-doenjang", mealDate: "2026-12-20", completedAt: entry.completedAt, rating: 4, memo: null });
    // 12/22: 된장찌개 is already done, so the day reads "1개 완료" with the partial dot.
    const done = db.entries.find((e) => e.date === "2026-12-22" && e.recipeId === "r-doenjang")!;
    done.completedAt = "2026-12-22T09:00:00.000Z";
    done.cookingLogId = "log-1222";
    db.logs.push({ id: "log-1222", entryId: done.id, recipeId: "r-doenjang", mealDate: "2026-12-22", completedAt: done.completedAt, rating: null, memo: null });
  });
  await expect(panel(page, "12월 22일").getByRole("listitem")).toHaveCount(3);
  await expect(panel(page, "12월 22일")).toContainText("레시피 3개 · 1개 완료");
  await expect(page.getByRole("button", { name: "12월 22일 오늘, 일부 완료" })).toBeVisible();
  await expect(page.getByRole("button", { name: "12월 20일, 모두 완료" })).toBeVisible();
  await expect(page.getByRole("button", { name: "12월 25일, 예정" })).toBeVisible();
  // The ＋ tab is a circle.
  const plus = await page.getByRole("navigation", { name: "주요 화면" }).getByRole("link", { name: "등록" }).locator("span").first().boundingBox();
  expect(Math.round(plus!.width)).toBe(Math.round(plus!.height));
  await shot(page, "10-calendar-today");

  await panel(page, "12월 22일").getByRole("button", { name: "제육볶음 2인분 수정" }).click();
  const edit = sheetOpen(page, "제육볶음");
  await expect(edit).toBeVisible();
  // The sheet slides up for 250ms: wait for it to settle, and check that nothing is cut off at 390x844.
  await expect(edit.getByRole("button", { name: "저장" })).toBeVisible();
  await expect(edit.getByRole("button", { name: "이 날에서 빼기" })).toBeVisible();
  await expect.poll(async () => (await edit.boundingBox())!.y + (await edit.boundingBox())!.height).toBe(844);
  await shot(page, "11-row-edit-sheet");
  await page.keyboard.press("Escape");
  await expect(sheetOpen(page, "제육볶음")).toHaveCount(0);

  await page.getByRole("button", { name: /^12월 20일/ }).click();
  await expect(panel(page, "12월 20일")).toContainText("지난 날짜의 식단은 바꿀 수 없어요");
  await shot(page, "12-day-past");

  await page.getByRole("button", { name: /^12월 24일/ }).click();
  await expect(page.getByRole("button", { name: "12월 24일 레시피 추가" })).toBeVisible();
  await shot(page, "13-day-empty");
});


test("add flow: multi-select with linked sides, servings confirm; then move a recipe to another date", async ({ page }) => {
  await startWith(page, "/meals");
  await page.getByRole("button", { name: /^12월 24일/ }).click();
  await page.getByRole("button", { name: "12월 24일 레시피 추가" }).click();
  const add = sheetOpen(page, "레시피 추가");
  await add.getByRole("checkbox", { name: /제육볶음/ }).click();
  await expect(add.getByText("제육볶음과 함께 만든 레시피")).toBeVisible();
  await add.getByRole("checkbox", { name: /크림 파스타/ }).click();
  await expect(add.getByRole("button", { name: "레시피 2개 선택 · 다음" })).toBeVisible();
  await shot(page, "14-picker-multi");
  await add.getByRole("button", { name: "레시피 2개 선택 · 다음" }).click();
  await expect(add.getByRole("button", { name: "12월 24일에 레시피 2개 추가" })).toBeVisible();
  await shot(page, "15-confirm-servings");
  await add.getByRole("button", { name: "12월 24일에 레시피 2개 추가" }).click();
  await expect(panel(page, "12월 24일").getByRole("listitem")).toHaveCount(2);

  // Move 크림 파스타 from 12/24 to 12/26; 12/25 already has one, 12/21 is past.
  await panel(page, "12월 24일").getByRole("button", { name: /크림 파스타.*수정/ }).click();
  await sheetOpen(page, "크림 파스타").getByRole("button", { name: "날짜 옮기기" }).click();
  const picker = sheetOpen(page, "날짜 옮기기");
  await expect(picker.getByRole("button", { name: /12월 21일 지난 날짜/ })).toBeDisabled();
  await shot(page, "16-move-date-picker");
  await picker.getByRole("button", { name: /^12월 25일/ }).click();
  await expect(picker.getByRole("alert")).toContainText("이미 크림 파스타가 있어요");
  await expect(picker.getByRole("button", { name: "옮기기" })).toBeDisabled();
  await shot(page, "17-move-already-there");
  await picker.getByRole("button", { name: /^12월 26일/ }).click();
  await shot(page, "18-move-date-chosen");
  await picker.getByRole("button", { name: "12월 26일로 옮기기" }).click();
  await expect(panel(page, "12월 26일").getByRole("listitem")).toHaveCount(1);
  await expect(panel(page, "12월 26일")).toContainText("크림 파스타");
  await shot(page, "19-after-move");
});

test("shopping: 7-day list, compact header on scroll, returned items, substitute sheet, empty", async ({ page }) => {
  await startWith(page, "/meals/shopping");
  const needed = page.getByRole("region", { name: "살 재료" });
  await expect(needed.getByRole("listitem").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "다음 7일" })).toHaveAttribute("aria-pressed", "true");
  await shot(page, "20-shopping");

  // Compact header after scrolling (hysteresis: not before 260px).
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect(page.getByText(/^살 재료 \d+ · 이미 있어요 \d+ · 식단 \d+일 · 레시피 \d+개$/)).toBeVisible();
  await shot(page, "21-shopping-compact");
  await page.evaluate(() => window.scrollTo(0, 0));

  // Check three ingredients, then a second client adds meals that need more of them.
  const list = await api<{ items: Array<{ id: string; name: string }> }>(page, "GET", "/shopping-lists");
  for (const name of ["양파", "대파", "고추장"]) {
    await api(page, "PATCH", `/shopping-lists/items/${encodeURIComponent(list.items.find((i) => i.name === name)!.id)}`, { checked: true });
  }
  await api(page, "POST", "/meal-plans/days/2026-12-26/meals", {
    meals: [
      { recipeId: "r-bulgogi-set", servings: 2 },
      { recipeId: "r-dakgalbi", servings: 2 },
    ],
  });
  await page.goto("/meals/shopping");
  await expect(page.getByRole("status")).toContainText("12/26에 레시피 2개가 추가돼");
  await expect(needed.getByText("추가 필요").first()).toBeVisible();
  await shot(page, "22-shopping-returned");
  await page.evaluate(() => window.scrollTo(0, 340));
  await shot(page, "23-shopping-returned-bottom");
  await page.evaluate(() => window.scrollTo(0, 0));

  await page.getByRole("button", { name: "생크림 대체 재료 보기" }).click();
  await expect(sheetOpen(page, "생크림 대체")).toBeVisible();
  await expect(sheetOpen(page, "생크림 대체").getByRole("radio").first()).toBeVisible();
  await shot(page, "24-substitute-sheet");
  await page.keyboard.press("Escape");
});

test("shopping: empty state, then widen to 14 days", async ({ page }) => {
  await startWith(page, "/meals/shopping", (db) => {
    db.entries = db.entries.filter((e) => e.date < "2026-12-22");
  });
  await expect(page.getByText("다가오는 식단이 없어요")).toBeVisible();
  await shot(page, "25-shopping-empty");
  await page.getByRole("button", { name: "다음 14일로 넓혀 보기" }).click();
  await expect(page.getByRole("button", { name: "다음 14일" })).toHaveAttribute("aria-pressed", "true");
});
