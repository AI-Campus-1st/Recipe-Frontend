import { expect, test, type Page } from "@playwright/test";
import { startSignedIn } from "./auth-session";

/** Critical flows against the MSW-mocked app (`NEXT_PUBLIC_API_MOCKING=enabled`). */

// These flows belong to a signed-in user; the guest and account flows are in auth.spec.ts.
test.beforeEach(async ({ page }) => {
  await startSignedIn(page);
});

/** 캘린더 and 장보기 are the two sides of the 식단 tab. */
async function openMeals(page: Page, side: "캘린더" | "장보기") {
  await page.getByRole("navigation", { name: "주요 화면" }).getByRole("link", { name: "식단" }).click();
  await page.getByRole("navigation", { name: "식단 보기" }).getByRole("link", { name: new RegExp(`^${side}`) }).click();
}

async function freshStart(page: Page, path = "/") {
  // `?scenario=default` reseeds the mock database so every test starts from the same fixtures.
  await page.goto(`${path}${path.includes("?") ? "&" : "?"}scenario=default`);
}

test("add a recipe by link, watch it collect, review it and see it saved", async ({ page }) => {
  await freshStart(page, "/recipes/new");
  await page.getByLabel(/레시피 링크/).fill("https://www.10000recipe.com/recipe/7000001");
  await page.getByRole("button", { name: "AI로 등록하기" }).click();
  // Registering moves on to 내 레시피 with the new recipe highlighted and a progress card on top.
  await expect(page).toHaveURL(/\/recipes\?highlight=r-/);
  const id = new URL(page.url()).searchParams.get("highlight");
  const item = page.locator(`#recipe-${id}`);
  await expect(page.getByRole("list", { name: "분석 중인 레시피" }).getByText(/AI가 분석 중이에요/)).toBeVisible();
  // Polling moves it to the pinned review section once collection finishes. This fixture extracts no ingredients.
  await expect(item.getByText("확인 필요")).toBeVisible({ timeout: 10_000 });
  await item.getByRole("button", { name: "검토하고 저장하기" }).click();

  const review = page.getByRole("dialog", { name: "레시피 확인" });
  await expect(review.getByRole("button", { name: "확인 처리" })).toBeDisabled();
  await review.getByLabel(/수정 요청사항/).fill("재료 목록을 다시 확인해 주세요");
  await review.getByRole("button", { name: "수정사항 반영 요청" }).click();
  await expect(page.getByText("수정 요청을 보냈어요.", { exact: false })).toBeVisible();

  await expect(page.getByRole("list", { name: "분석 중인 레시피" })).toBeVisible();
  await expect(item.getByText("확인 필요")).toBeVisible({ timeout: 10_000 });
  await item.getByRole("button", { name: "검토하고 저장하기" }).click();
  await page.getByRole("dialog", { name: "레시피 확인" }).getByRole("button", { name: "확인 처리" }).click();
  await expect(item.getByText("저장 완료")).toBeVisible();

  // Saved recipes open their detail screen.
  await page.getByRole("button", { name: "제육볶음 상세 보기" }).click();
  await expect(page).toHaveURL(/\/recipes\/r-jeyuk$/);
  await expect(page.getByRole("heading", { level: 2, name: "제육볶음" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "재료" })).toBeVisible();
});

test("calendar and shopping: add two recipes, check an ingredient, add a meal and see the shortfall, move it, record cooking", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-22T10:00:00"));
  await freshStart(page, "/meals");
  const panel = (day: string) => page.getByRole("region", { name: `${day} 식단` });
  await expect(panel("12월 22일").getByRole("listitem")).toHaveCount(3);

  // Add two recipes at once to an empty day (12/24); one of them is the first pick's linked side.
  await page.getByRole("button", { name: /^12월 24일$/ }).click();
  await page.getByRole("button", { name: "12월 24일 레시피 추가" }).click();
  const add = page.getByRole("dialog", { name: "레시피 추가" });
  await add.getByRole("checkbox", { name: /제육볶음/ }).click();
  await expect(add.getByText("제육볶음과 함께 만든 레시피")).toBeVisible();
  await add.getByRole("checkbox", { name: /크림 파스타/ }).click();
  await add.getByRole("button", { name: "레시피 2개 선택 · 다음" }).click();
  await add.getByRole("button", { name: "12월 24일에 레시피 2개 추가" }).click();
  await expect(panel("12월 24일").getByRole("listitem")).toHaveCount(2);

  // Check the onion on the shopping list.
  await openMeals(page, "장보기");
  const onion = page.getByRole("listitem").filter({ has: page.getByText("양파", { exact: true }) });
  const saved = page.waitForResponse((r) => r.url().includes("/shopping-lists/items/") && r.request().method() === "PATCH");
  await onion.getByRole("checkbox").click();
  expect((await saved).ok()).toBe(true);
  await expect(page.getByRole("region", { name: "이미 있어요" }).getByText("양파", { exact: true })).toBeVisible();

  // A new meal that needs more onion brings it back with only the shortfall.
  await openMeals(page, "캘린더");
  await page.getByRole("button", { name: /^12월 26일$/ }).click();
  await page.getByRole("button", { name: "12월 26일 레시피 추가" }).click();
  const second = page.getByRole("dialog", { name: "레시피 추가" });
  await second.getByRole("checkbox", { name: /불고기/ }).click();
  await second.getByRole("button", { name: "레시피 1개 선택 · 다음" }).click();
  await second.getByRole("button", { name: "12월 26일에 레시피 1개 추가" }).click();
  await expect(panel("12월 26일").getByRole("listitem")).toHaveCount(1);
  await openMeals(page, "장보기");
  const returned = page.getByRole("listitem").filter({ has: page.getByText("양파", { exact: true }) });
  await expect(returned.getByText("추가 필요")).toBeVisible();
  await expect(returned.getByText(/추가로 1개/)).toBeVisible();
  await expect(page.getByRole("status")).toContainText("다시 살 재료로 돌아왔어요");

  // Move the new meal to another date: the shortfall (the check records) follows it.
  await openMeals(page, "캘린더");
  await page.getByRole("button", { name: /^12월 26일/ }).click();
  await page.getByRole("button", { name: /불고기.*수정/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "날짜 옮기기" }).click();
  const picker = page.getByRole("dialog", { name: "날짜 옮기기" });
  await expect(picker.getByRole("button", { name: /12월 21일 지난 날짜/ })).toBeDisabled();
  await expect(picker.getByText(/장보기에서 체크한 재료는 그대로/)).toBeVisible();
  await picker.getByRole("button", { name: /^12월 28일/ }).click();
  await picker.getByRole("button", { name: "12월 28일로 옮기기" }).click();
  await expect(panel("12월 28일").getByRole("listitem")).toHaveCount(1);
  await openMeals(page, "장보기");
  await expect(page.getByRole("listitem").filter({ has: page.getByText("양파", { exact: true }) }).getByText("추가 필요")).toBeVisible();

  // Record today's meal: complete + rating on one log.
  await openMeals(page, "캘린더");
  await page.getByRole("button", { name: "제육볶음 기록하기" }).click();
  const sheet = page.getByRole("dialog", { name: "요리 기록 남기기" });
  await sheet.getByRole("radio", { name: "4점" }).click();
  await sheet.getByRole("button", { name: "기록하기" }).click();
  await expect(panel("12월 22일").getByText("완료", { exact: true })).toHaveCount(1);
  await expect(panel("12월 22일")).toContainText("레시피 3개 · 1개 완료");
});

test("prepare ingredients and apply a substitute on the shopping list", async ({ page }) => {
  await freshStart(page, "/meals/shopping");
  await expect(page.getByRole("region", { name: "요약" })).toContainText("살 재료");
  const butter = page.getByRole("listitem").filter({ has: page.getByText("버터", { exact: true }) });

  await expect(butter.getByRole("link", { name: /쿠팡/ })).toHaveAttribute("href", /coupang\.com\/np\/search\?q=%EB%B2%84%ED%84%B0/);
  await butter.getByRole("button", { name: "버터 대체 재료 보기" }).click();
  const dialog = page.getByRole("dialog", { name: "대체 관리" });
  await dialog.getByRole("radio", { name: /식용유/ }).check();
  await dialog.getByRole("button", { name: "이 메뉴에 적용" }).click();
  await expect(page.getByText(/식용유\(으\)로 바꿨어요/)).toBeVisible();

  const oil = page.getByRole("listitem").filter({ has: page.getByText("식용유", { exact: true }) });
  await expect(oil.getByText("버터 대체")).toBeVisible();
  // Controlled checkbox: the optimistic cache update re-renders on the next tick, so click and then assert.
  const saved = page.waitForResponse((r) => r.url().includes("/shopping-lists/items/") && r.request().method() === "PATCH");
  await oil.getByRole("checkbox").click();
  expect((await saved).ok()).toBe(true);
  await expect(page.getByRole("region", { name: "이미 있어요" }).getByText("식용유", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "이미 있어요" }).getByRole("link", { name: /쿠팡/ })).toHaveCount(0);
  // Reload without `?scenario=` (which would reseed) to confirm the state persisted.
  await page.goto("/meals/shopping");
  await expect(page.getByRole("region", { name: "이미 있어요" }).getByText("식용유", { exact: true })).toBeVisible();
});

test("record today's meal from home: the cooking-log sheet, not cook mode; the row turns to 완료 and persists", async ({ page }) => {
  await freshStart(page, "/");
  const meals = page.getByRole("region", { name: "오늘의 식단" });
  const record = meals.getByRole("button", { name: /기록하기$/ }).first();
  await expect(record).toBeVisible();
  const total = await meals.getByRole("listitem").count();
  await record.click();
  const sheet = page.getByRole("dialog", { name: "요리 기록 남기기" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "기록하기" }).click();
  await expect(page).toHaveURL(/\/\?scenario=default$/);
  await expect(meals.getByText("완료", { exact: true })).toHaveCount(1);
  await expect(meals.getByRole("button", { name: /기록하기$/ })).toHaveCount(total - 1);

  // Reload without `?scenario=` (which would reseed): the record persisted.
  await page.goto("/");
  await expect(page.getByRole("region", { name: "오늘의 식단" }).getByText("완료", { exact: true })).toHaveCount(1);
});

test("like another user's recipe and record cooking without a meal, counts follow and persist", async ({ page }) => {
  await freshStart(page, "/explore");
  await page.getByRole("button", { name: "잡채 상세 보기" }).click();
  await expect(page).toHaveURL(/\/recipes\/r-c-japchae$/);
  const stats = page.getByRole("list", { name: "레시피 집계" });
  await expect(stats.getByLabel("추천 40개")).toBeVisible();
  await expect(stats.getByLabel("요리 60회")).toBeVisible();

  await page.getByRole("button", { name: "추천하기" }).click();
  await expect(page.getByRole("button", { name: "추천함" })).toBeVisible();
  await expect(stats.getByLabel("추천 41개")).toBeVisible();
  // The old 조리했어요 toggle is gone: cooking is recorded through the sheet (POST /recipes/{id}/cooking-logs).
  await expect(page.getByRole("button", { name: "조리했어요" })).toHaveCount(0);
  const logged = page.waitForResponse((r) => r.url().includes("/cooking-logs") && r.request().method() === "POST");
  await page.getByRole("button", { name: "요리 완료 · 기록하기" }).click();
  const sheet = page.getByRole("dialog", { name: "요리 기록 남기기" });
  await sheet.getByRole("radio", { name: "5점" }).click();
  await sheet.getByLabel(/메모/).fill("당면을 덜 삶기");
  await sheet.getByRole("button", { name: "기록 저장" }).click();
  expect((await logged).status()).toBe(201);
  await expect(page.getByText("요리 기록을 남겼어요.")).toBeVisible();
  await expect(page.getByRole("region", { name: "내 요리 기록" }).getByText("당면을 덜 삶기")).toBeVisible();
  await expect(stats.getByLabel("요리 61회")).toBeVisible();

  // Reload without `?scenario=` (which would reseed): the counts, the like and the record persisted.
  await page.goto("/recipes/r-c-japchae");
  await expect(stats.getByLabel("추천 41개")).toBeVisible();
  await expect(stats.getByLabel("요리 61회")).toBeVisible();
  await page.getByRole("button", { name: "추천함" }).click();
  await expect(stats.getByLabel("추천 40개")).toBeVisible();
  // Cooking is read-only now: withdrawing the like leaves the cook count alone.
  await expect(stats.getByLabel("요리 61회")).toBeVisible();
  await expect(page.getByText("요리해 봤어요")).toBeVisible();
});

test("only the owner sees delete and change buttons", async ({ page }) => {
  await freshStart(page, "/explore");
  const theirs = page.getByRole("listitem", { name: "잡채" });
  await expect(theirs).toBeVisible();
  await expect(theirs.getByRole("button", { name: "잡채 삭제" })).toHaveCount(0);

  const mine = page.getByRole("listitem", { name: "감자조림" });
  await mine.getByRole("button", { name: "감자조림 삭제" }).click();
  await page.getByRole("dialog", { name: "레시피 삭제" }).getByRole("button", { name: "삭제" }).click();
  await expect(page.getByText("레시피를 삭제했어요.")).toBeVisible();
  await expect(mine).toHaveCount(0);
});

test("a guest sees the counts but gets the login sheet when pressing like", async ({ page }) => {
  // The signed-in session from `beforeEach` is dropped before the first load.
  await page.addInitScript(() => window.localStorage.removeItem("recipe.auth.session"));
  await page.goto("/recipes/r-c-japchae?scenario=default");
  await expect(page.getByRole("list", { name: "레시피 집계" }).getByLabel("추천 40개")).toBeVisible();
  await expect(page.getByRole("button", { name: /삭제$/ })).toHaveCount(0);
  await page.getByRole("button", { name: "추천하기" }).click();
  const sheet = page.getByRole("dialog", { name: "로그인이 필요해요" });
  await expect(sheet.getByRole("link", { name: "로그인" })).toHaveAttribute("href", /\/login\?next=%2Frecipes%2Fr-c-japchae.*&reason=like$/);
});

test("explore is graded by default, re-sorts with chips and the filter sheet, searches on the server; 내 레시피 lists only mine", async ({ page }) => {
  await freshStart(page, "/explore");
  const cards = page.locator("li[id^='recipe-']");
  await expect(cards.first()).toHaveAttribute("aria-label", "김치볶음밥");
  await expect(page.getByRole("button", { name: "인기" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "많이 만든" }).click();
  await expect(page).toHaveURL(/sort=cooks/);
  await expect(cards.first()).toHaveAttribute("aria-label", "비빔밥");

  await page.getByRole("button", { name: /^필터/ }).click();
  const sheet = page.getByRole("dialog", { name: "필터" });
  await sheet.getByRole("button", { name: "조회순" }).click();
  await sheet.getByRole("button", { name: "레시피 보기" }).click();
  await expect(page).toHaveURL(/sort=views/);
  await expect(cards.nth(1)).toHaveAttribute("aria-label", "제육볶음");
  // Back restores the previous choice.
  await page.goBack();
  await expect(page).toHaveURL(/sort=cooks/);
  await expect(page.getByRole("button", { name: "많이 만든" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("searchbox", { name: "레시피 이름 검색" }).fill("김치 볶음밥");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toHaveAttribute("aria-label", "김치볶음밥");
  await page.getByRole("button", { name: "검색어 지우기" }).first().click();

  await page.getByRole("navigation", { name: "주요 화면" }).getByRole("link", { name: "내 레시피" }).click();
  await expect(page).toHaveURL(/\/recipes$/);
  await expect(page.getByRole("listitem", { name: "제육볶음" })).toBeVisible();
  await expect(page.getByRole("listitem", { name: "잡채" })).toHaveCount(0);
});
