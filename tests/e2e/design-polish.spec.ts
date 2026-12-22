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
const GREEN = "rgb(47, 107, 42)";
const PAPER = "rgb(246, 245, 240)";

/** Calls the mock API from the page (the service worker answers) as the signed-in demo account. */
async function api(page: Page, path: string, method: string, body: unknown) {
  await page.evaluate(
    async ([path, method, body]) => {
      const session = JSON.parse(window.localStorage.getItem(Object.keys(window.localStorage).find((k) => k.includes("auth")) ?? "") ?? "{}");
      const res = await fetch(`http://localhost:8000${path}`, {
        method,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`${method} ${path} ${res.status}`);
    },
    [path, method, body] as const,
  );
}

test("tokens: paper page, white cards, deep-green hero, no shadow except the ＋ button", async ({ page }) => {
  await startSignedIn(page);
  await freshStart(page, "/");
  await expect(page.getByRole("region", { name: "오늘의 추천" })).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(PAPER);
  expect(await page.evaluate(() => document.documentElement.lang)).toBe("ko");
  expect(await page.evaluate(() => getComputedStyle(document.body).wordBreak)).toBe("keep-all");
  await expect(page.getByRole("region", { name: "요리 기록" })).toHaveCSS("background-color", GREEN);
  // Depth is surface steps + hairlines: the only element with a box-shadow is the centre ＋ tab's round button.
  const shadowed = await page.evaluate(() =>
    [...document.querySelectorAll("body *")].filter((el) => getComputedStyle(el).boxShadow !== "none").map((el) => el.closest("a")?.getAttribute("href") ?? el.tagName),
  );
  expect(shadowed).toEqual(["/recipes/new"]);
});

test("home, signed in with a cooking log: hero with the latest log, the link card overlaps its edge", async ({ page }) => {
  await startSignedIn(page);
  await freshStart(page, "/");
  await expect(page.getByRole("region", { name: "오늘의 추천" })).toBeVisible();
  await api(page, "/recipes/r-doenjang/cooking-logs", "POST", { rating: 4, memo: "두부 더 넣기" });
  await page.goto("/");
  const hero = page.getByRole("region", { name: "요리 기록" });
  await expect(hero.getByRole("link", { name: "된장찌개 상세 보기" })).toBeVisible();
  await expect(hero.getByText("“두부 더 넣기”")).toBeVisible();
  const heroBox = (await hero.boundingBox())!;
  const cardBox = (await page.getByRole("region", { name: "링크로 레시피 만들기" }).boundingBox())!;
  expect(cardBox.y).toBeLessThan(heroBox.y + heroBox.height);
  expect(cardBox.y + cardBox.height).toBeGreaterThan(heroBox.y + heroBox.height);
  await expect(page.getByRole("region", { name: "인기 랭킹" }).getByRole("link").first()).toBeVisible();
  // Grade badges are one pill: S lime on deep green, A deep green on soft green.
  const sPill = page.getByRole("region", { name: "오늘의 추천" }).getByText("등급 S").first();
  await expect(sPill).toHaveCSS("background-color", GREEN);
  await expect(sPill).toHaveCSS("color", "rgb(127, 245, 24)");
  await expect(page.getByRole("region", { name: "오늘의 추천" }).getByText("등급 A").first()).toHaveCSS("background-color", "rgb(232, 241, 223)");
  await shot(page, "01-home-with-log");
  await page.getByRole("region", { name: "링크로 레시피 만들기" }).getByRole("link", { name: "AI 등록" }).click();
  await expect(page).toHaveURL(/\/recipes\/new$/);
});

test("home with a very long dish name stays in two lines", async ({ page }) => {
  await startSignedIn(page);
  await freshStart(page, "/");
  await expect(page.getByRole("region", { name: "오늘의 추천" })).toBeVisible();
  const title = "백종원의 초간단 김치볶음밥 황금 레시피 모음 영상 풀버전 이렇게 만들면 실패 없어요 꼭 보세요";
  await api(page, "/recipes", "POST", { title, ingredients: [{ name: "김치", quantity: 1, unit: "컵" }], steps: ["볶는다"] });
  const id = await page.evaluate(async (title) => {
    const session = JSON.parse(window.localStorage.getItem(Object.keys(window.localStorage).find((k) => k.includes("auth")) ?? "") ?? "{}");
    const res = await fetch("http://localhost:8000/recipes?mine=true&sort=newest&limit=5", { headers: { Authorization: `Bearer ${session.accessToken}` } });
    return ((await res.json()) as { id: string; title: string }[]).find((r) => r.title === title)!.id;
  }, title);
  await api(page, `/recipes/${id}/cooking-logs`, "POST", { rating: 5, memo: "다음엔 김치를 더" });
  await page.goto("/");
  const name = page.getByRole("region", { name: "요리 기록" }).getByRole("link", { name: `${title} 상세 보기` }).locator("p").first();
  await expect(name).toBeVisible();
  const lines = await name.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
  expect(lines).toBeLessThanOrEqual(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await shot(page, "02-home-long-name");
});

test("home, signed in without a log: the hero invites the first record", async ({ page }) => {
  await freshStart(page, "/signup");
  await page.getByLabel(/^아이디/).fill("polish_cook");
  await page.getByLabel(/^비밀번호(?! 확인)/).fill("password123");
  await page.getByLabel(/^비밀번호 확인/).fill("password123");
  await page.getByRole("button", { name: "가입하기" }).click();
  await page.waitForFunction(() => Object.keys(window.localStorage).some((k) => k.includes("auth") && window.localStorage.getItem(k)?.includes("polish_cook")));
  await page.goto("/");
  const hero = page.getByRole("region", { name: "요리 기록" });
  await expect(hero.getByText("아직 요리 기록이 없어요")).toBeVisible();
  await expect(hero.getByRole("link", { name: "레시피 고르고 첫 기록 남기기" })).toHaveAttribute("href", "/explore");
  await expect(page.getByRole("link", { name: "AI 등록" })).toBeVisible();
  await expect(page.getByRole("region", { name: "인기 랭킹" }).getByRole("link").first()).toBeVisible();
  await shot(page, "03-home-no-log");
});

test("home as a guest: a non-personal hero, public sections", async ({ page }) => {
  await freshStart(page, "/");
  const hero = page.getByRole("region", { name: "요리 기록" });
  await expect(hero.getByRole("heading", { name: /나만의 레시피북/ })).toBeVisible();
  await expect(hero.getByText("최근 요리 기록")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "오늘의 추천" }).getByRole("link").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "인기 랭킹" }).getByRole("link").first()).toBeVisible();
  await shot(page, "04-home-guest");
});

test("screens in the new system: explore, detail, record sheet, register, 내 레시피, MY, login, gate", async ({ page }) => {
  await freshStart(page, "/explore");
  await expect(page.getByRole("button", { name: "잡채 상세 보기" })).toBeVisible();
  await shot(page, "05-explore");
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1, name: "로그인" })).toBeVisible();
  await shot(page, "12-login");
  await page.goto("/weekly");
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
