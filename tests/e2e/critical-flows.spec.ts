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

test("day meal: create with an unchecked linked side, edit, undo completion, delete; past days locked", async ({ page }) => {
  // Friday 2026-11-06 so the seeded week has past, today and future days (Mon 제육볶음 is past, today 김치볶음밥).
  await page.clock.setFixedTime(new Date("2026-11-06T10:00:00"));
  await freshStart(page, "/meals");
  const days = page.getByRole("list", { name: "날짜별 식단" }).getByRole("listitem");
  const monday = days.filter({ hasText: "11월 2일 (월)" });
  const today = days.filter({ hasText: "11월 6일 (금)" });
  // Idempotent: the card keeps its open state when it turns from empty to planned.
  const expandToday = async () => {
    const header = today.getByRole("button", { name: /11월 6일 \(금\)/ });
    if ((await header.getAttribute("aria-expanded")) !== "true") await header.click();
  };

  // Past day: nothing can change.
  await monday.getByRole("button", { name: /11월 2일 \(월\)/ }).click();
  await expect(monday.getByRole("button", { name: "수정" })).toBeDisabled();
  await expect(monday.getByRole("button", { name: "삭제" })).toBeDisabled();

  // Delete today's meal.
  await expandToday();
  await today.getByRole("button", { name: "삭제" }).click();
  await page.getByRole("dialog", { name: "식단 삭제" }).getByRole("button", { name: "삭제" }).click();
  await expect(page.getByText("11월 6일 (금) 식단을 삭제했어요.")).toBeVisible();
  await expect(today).toContainText("식단 없음");

  // `하루 식단 생성`: 제육볶음 with one of its two linked sides unchecked.
  await page.getByRole("button", { name: "하루 식단 생성" }).click();
  const create = page.getByRole("dialog", { name: "하루 식단 생성" });
  await create.getByRole("button", { name: /11월 6일 \(금\)/ }).click();
  await create.getByRole("button", { name: "주 레시피 선택" }).click();
  await page.getByRole("dialog", { name: "주 레시피 선택" }).getByRole("button", { name: /제육볶음/ }).click();
  await expect(create.getByRole("checkbox", { name: /시금치나물/ })).toBeChecked();
  await create.getByRole("checkbox", { name: /계란말이/ }).uncheck();
  await create.getByRole("button", { name: "저장" }).click();
  await expect(page.getByText("11월 6일 (금) 식단을 저장했어요.")).toBeVisible();
  await expect(today).toContainText("제육볶음");
  await expandToday();
  await today.getByRole("button", { name: "곁들임 1개" }).click();
  await expect(today.getByRole("link", { name: "시금치나물" })).toBeVisible();
  await expect(today.getByRole("link", { name: "계란말이" })).toHaveCount(0);

  // `수정`: replace the main recipe; the shopping list follows.
  await today.getByRole("button", { name: "수정" }).click();
  const edit = page.getByRole("dialog", { name: "식단 수정" });
  await edit.getByRole("button", { name: "변경" }).click();
  await page.getByRole("dialog", { name: "주 레시피 선택" }).getByRole("button", { name: /참치마요 덮밥/ }).click();
  await edit.getByRole("button", { name: "저장" }).click();
  await expect(page.getByText("11월 6일 (금) 식단을 저장했어요.")).toBeVisible();
  await expect(today).toContainText("참치마요 덮밥");
  await openMeals(page, "장보기");
  await expect(page.getByText("참치캔", { exact: true })).toBeVisible();

  // Complete it from the cooking screen, then `완료 취소` unlocks `수정`.
  await openMeals(page, "캘린더");
  await today.getByRole("link").first().click();
  await page.getByRole("button", { name: "요리 완료" }).click();
  // Escape instead of `스킵`: the Next dev issues badge overlaps that button on this viewport.
  await expect(page.getByRole("dialog", { name: "요리 평가" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "요리 평가" })).toHaveCount(0);
  // The cooking screen has no tab bar: back to the weekly screen it was opened from.
  await page.goBack();
  await expandToday();
  await expect(today.getByRole("button", { name: "수정" })).toBeDisabled();
  await today.getByRole("button", { name: "완료 취소" }).click();
  await page.getByRole("dialog", { name: "요리 완료 취소" }).getByRole("button", { name: "완료 취소" }).click();
  await expect(page.getByText("11월 6일 (금) 식단의 요리 완료를 취소했어요.")).toBeVisible();
  await expect(today.getByRole("button", { name: "수정" })).toBeEnabled();
});

test("prepare ingredients and apply a substitute on the shopping list", async ({ page }) => {
  await freshStart(page, "/meals/shopping");
  const summary = page.getByRole("region", { name: "장보기 요약" });
  await expect(summary).toContainText("필요한 재료");
  const butter = page.getByRole("listitem").filter({ has: page.getByText("버터", { exact: true }) });

  await expect(butter.getByRole("link", { name: /쿠팡 검색/ })).toHaveAttribute("href", /coupang\.com\/np\/search\?q=%EB%B2%84%ED%84%B0/);
  await butter.getByRole("button", { name: "대체 관리" }).click();
  const dialog = page.getByRole("dialog", { name: "대체 관리" });
  await dialog.getByRole("radio", { name: /식용유/ }).check();
  await dialog.getByRole("button", { name: "이 메뉴에 적용" }).click();
  await expect(page.getByText(/식용유\(으\)로 바꿨어요/)).toBeVisible();

  const oil = page.getByRole("listitem").filter({ has: page.getByText("식용유", { exact: true }) });
  await expect(oil.getByText("대체 적용")).toBeVisible();
  // Controlled checkbox: the optimistic cache update re-renders on the next tick, so click and then assert.
  const saved = page.waitForResponse((r) => r.url().includes("/shopping-lists/") && r.request().method() === "PATCH");
  await oil.getByRole("checkbox").click();
  await expect(oil.getByRole("checkbox")).toBeChecked();
  expect((await saved).ok()).toBe(true);
  await expect(oil.getByRole("link", { name: /쿠팡 검색/ })).toHaveCount(0);
  // Reload without `?scenario=` (which would reseed) to confirm the state persisted.
  await page.goto("/meals/shopping");
  await expect(page.getByRole("listitem").filter({ has: page.getByText("식용유", { exact: true }) }).getByRole("checkbox")).toBeChecked();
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
  await sheet.getByRole("button", { name: "기록 저장" }).click();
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
