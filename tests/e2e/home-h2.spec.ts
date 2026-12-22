import { expect, test, type Page } from "@playwright/test";
import { startSignedIn } from "./auth-session";

/** UI-008: home layout H2, explore under 홈, the 식단 tab frame and the guest gate, on the MSW-mocked app. */

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

const TODAY = "2026-12-22"; // Tuesday
const DB_KEY = "recipe-app-mock-db-v4";

/** `SHOT_DIR=docs/refs/... pnpm test:e2e` also writes the phone screenshots used in the PR. */
async function shot(page: Page, name: string) {
  const dir = process.env.SHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

type Db = { entries: Array<{ id: string; date: string; recipeId: string; completedAt: string | null; cookingLogId: string | null }>; logs: Array<Record<string, unknown>> };

/** Reseeds the mock database, then edits it in localStorage and reloads (no `?scenario=`, which would reseed again). */
async function startWith(page: Page, path: string, edit?: (db: Db) => void) {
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

/** The seed has three meals today (제육볶음, 된장찌개, 계란말이); this completes 된장찌개 with its one log. */
const threeMeals = (db: Db) => {
  const entry = db.entries.find((e) => e.date === "2026-12-22" && e.recipeId === "r-doenjang")!;
  entry.completedAt = "2026-12-22T09:00:00.000Z";
  entry.cookingLogId = "log-today";
  db.logs.push({ id: "log-today", entryId: entry.id, recipeId: "r-doenjang", mealDate: "2026-12-22", completedAt: entry.completedAt, rating: null, memo: null });
};
const noMealWithLog = (db: Db) => {
  db.entries = db.entries.filter((e) => e.date !== "2026-12-22");
  db.logs = [{ id: "log-latest", entryId: null, recipeId: "r-doenjang", mealDate: "2026-12-20", completedAt: "2026-12-20T19:00:00.000Z", rating: 4, memo: "두부 더 넣기" }];
};
const noMealNoLog = (db: Db) => {
  db.entries = db.entries.filter((e) => e.date !== "2026-12-22");
  db.logs = [];
};

const ready = async (page: Page) => {
  await expect(page.getByRole("link", { name: /^1위 / })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
};

test("home a: today's meals as rows; 기록하기 opens the cooking-log sheet, not cook mode", async ({ page }) => {
  await startSignedIn(page);
  await startWith(page, "/", threeMeals);
  const meals = page.getByRole("region", { name: "오늘의 식단" });
  await expect(meals.getByText("12/22 (화) · 1/3 완료")).toBeVisible();
  await expect(meals.getByRole("listitem")).toHaveCount(3);
  await expect(meals.getByText("메인 · 2인분")).toBeVisible();
  await expect(meals.getByText("완료", { exact: true })).toHaveCount(1);
  const cart = page.getByRole("link", { name: /^장보기, 살 것 \d+개$/ });
  await expect(cart).toBeVisible();
  await ready(page);
  await shot(page, "01-home-a-meals");

  await meals.getByRole("button", { name: "제육볶음 기록하기" }).click();
  await expect(page).toHaveURL(/\/$/);
  const sheet = page.getByRole("dialog", { name: "요리 기록 남기기" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("radio", { name: "4점" }).click();
  await sheet.getByRole("button", { name: "기록하기" }).click();
  await expect(meals.getByText("12/22 (화) · 2/3 완료")).toBeVisible();
  await shot(page, "01b-home-a-after-record");
});

test("home b: no meal today shows the latest cooking log", async ({ page }) => {
  await startSignedIn(page);
  await startWith(page, "/", noMealWithLog);
  const log = page.getByRole("region", { name: "최근 요리 기록" });
  await expect(log.getByRole("link", { name: "된장찌개 상세 보기" })).toBeVisible();
  await expect(page.getByRole("region", { name: "오늘의 식단" })).toHaveCount(0);
  await ready(page);
  await shot(page, "02-home-b-latest-log");
});

test("home c: no meal and no log", async ({ page }) => {
  await startSignedIn(page);
  await startWith(page, "/", noMealNoLog);
  await expect(page.getByText("아직 요리 기록이 없어요")).toBeVisible();
  await ready(page);
  await shot(page, "03-home-c-no-log");
});

test("home d: guest intro, no cart, login button", async ({ page }) => {
  await startWith(page, "/");
  await expect(page.getByRole("region", { name: "요리담 소개" })).toBeVisible();
  await expect(page.getByRole("link", { name: /장보기/ })).toHaveCount(0);
  await ready(page);
  await shot(page, "04-home-d-guest");
});

test("search and chips on home open the explore list; 홈 stays lit, back returns home", async ({ page }) => {
  await startSignedIn(page);
  await startWith(page, "/", noMealWithLog);
  const nav = page.getByRole("navigation", { name: "주요 화면" });

  await page.getByRole("searchbox", { name: "레시피 검색" }).fill("김치");
  await page.getByRole("searchbox", { name: "레시피 검색" }).press("Enter");
  await expect(page).toHaveURL(/\/explore\?q=%EA%B9%80%EC%B9%98$/);
  await expect(page.getByRole("searchbox", { name: "레시피 이름 검색" })).toHaveValue("김치");
  await expect(page.getByRole("button", { name: /^김치볶음밥 상세 보기$/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: "홈" })).toHaveAttribute("aria-current", "page");
  await page.evaluate(() => document.fonts.ready);
  await shot(page, "05-explore-from-search");
  await page.getByRole("button", { name: "뒤로 가기" }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.getByRole("group", { name: "빠른 선택" }).getByRole("link", { name: "많이 만든" }).click();
  await expect(page).toHaveURL(/\/explore\?sort=cooks$/);
  await expect(page.getByRole("button", { name: "많이 만든" })).toHaveAttribute("aria-pressed", "true");
  await expect(nav.getByRole("link", { name: "홈" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: /상세 보기$/ }).first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await shot(page, "06-explore-from-chip");
});

test("식단 tab: [캘린더 | 장보기 N] switch at one place on both sides; old URLs redirect", async ({ page }) => {
  await startSignedIn(page);
  await startWith(page, "/meals", threeMeals);
  const nav = page.getByRole("navigation", { name: "주요 화면" });
  const switcher = page.getByRole("navigation", { name: "식단 보기" });
  await expect(nav.getByRole("link", { name: "식단" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "뒤로 가기" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "12월 22일 식단" }).getByRole("listitem")).toHaveCount(3);
  const calendarBox = (await switcher.boundingBox())!;
  await page.evaluate(() => document.fonts.ready);
  await shot(page, "07-meals-calendar");

  await switcher.getByRole("link", { name: /^장보기/ }).click();
  await expect(page).toHaveURL(/\/meals\/shopping$/);
  await expect(page.getByRole("region", { name: "요약" })).toBeVisible();
  const shoppingBox = (await switcher.boundingBox())!;
  expect(shoppingBox).toEqual(calendarBox);
  await expect(nav.getByRole("link", { name: "식단" })).toHaveAttribute("aria-current", "page");
  await page.evaluate(() => document.fonts.ready);
  await shot(page, "08-meals-shopping");

  await page.goto("/weekly");
  await expect(page).toHaveURL(/\/meals$/);
  await page.goto("/cook/m-2026-12-22-r-jeyuk");
  await expect(page).toHaveURL(/\/meals$/);
  await page.goto("/shopping");
  await expect(page).toHaveURL(/\/meals\/shopping$/);
});

test("식단 tab as a guest: the gate, no back button, tab bar stays", async ({ page }) => {
  await page.goto("/meals");
  await expect(page.getByRole("heading", { level: 1, name: "식단" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "로그인이 필요해요" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "주요 화면" })).toBeVisible();
  await expect(page.getByRole("button", { name: "뒤로 가기" })).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await shot(page, "09-meals-gate-guest");
  await page.getByRole("link", { name: "로그인", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fmeals&reason=meals$/);
});

test("MY keeps 요리 기록 and no longer links to meals or shopping", async ({ page }) => {
  await startSignedIn(page);
  await startWith(page, "/my");
  await expect(page.getByRole("link", { name: "요리 기록" })).toBeVisible();
  await expect(page.getByLabel("내 활동 요약").getByText("–")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "주간 식단" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^장보기/ })).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await shot(page, "10-my");
});
