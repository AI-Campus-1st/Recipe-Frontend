import { expect, test, type Page } from "@playwright/test";
import { startSignedIn } from "./auth-session";

/** UI-001 (5-tab navigation) and AUTH-003 (guest gate, login sheet, action restore) against the MSW-mocked app. */

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

/** `SHOT_DIR=docs/refs/... pnpm test:e2e` also writes the phone screenshots used in the PR. */
async function shot(page: Page, name: string) {
  const dir = process.env.SHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

async function freshStart(page: Page, path: string) {
  await page.goto(`${path}${path.includes("?") ? "&" : "?"}scenario=default`);
}

test("five tabs with ＋ in the middle; the old weekly and shopping URLs redirect into the 식단 tab", async ({ page }) => {
  await startSignedIn(page);
  await freshStart(page, "/");
  const nav = page.getByRole("navigation", { name: "주요 화면" });
  await expect(nav.getByRole("link")).toHaveText(["홈", "식단", "등록", "내 레시피", "MY"]);
  await expect(nav.getByRole("link", { name: "홈" })).toHaveAttribute("aria-current", "page");
  await shot(page, "01-nav-home");

  await nav.getByRole("link", { name: "등록" }).click();
  await expect(page).toHaveURL(/\/recipes\/new$/);
  await expect(page.getByRole("heading", { level: 2, name: /링크만 붙여넣으면/ })).toBeVisible();
  await expect(nav).toHaveCount(0);

  for (const [path, target] of [
    ["/weekly", /\/meals$/],
    ["/cook/m-1", /\/meals$/],
    ["/shopping", /\/meals\/shopping$/],
  ] as const) {
    await page.goto(path);
    await expect(page).toHaveURL(target);
    await expect(page.getByRole("heading", { level: 1, name: "식단" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "식단 보기" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "주요 화면" }).getByRole("link", { name: "식단" })).toHaveAttribute("aria-current", "page");
  }
});

test("the ＋ button is a circle that rises slightly above the bar, its label level with the others", async ({ page }) => {
  await freshStart(page, "/");
  const nav = page.getByRole("navigation", { name: "주요 화면" });
  const plus = nav.getByRole("link", { name: "등록" });
  const bar = (await nav.boundingBox())!;
  const circle = (await plus.locator("span").first().boundingBox())!;
  const label = (await plus.getByText("등록").boundingBox())!;
  const home = (await nav.getByText("홈").boundingBox())!;

  expect(circle.width).toBe(circle.height);
  expect(bar.y - circle.y).toBeGreaterThanOrEqual(10);
  expect(bar.y - circle.y).toBeLessThanOrEqual(14);
  expect(Math.abs(label.y + label.height - (home.y + home.height))).toBeLessThanOrEqual(2);
});

test("guests: 내 레시피 and MY show the gate, the tab bar stays", async ({ page }) => {
  await freshStart(page, "/");
  const nav = page.getByRole("navigation", { name: "주요 화면" });
  await nav.getByRole("link", { name: "내 레시피" }).click();
  await expect(page).toHaveURL(/\/recipes$/);
  await expect(page.getByRole("heading", { level: 2, name: /나만의 레시피북/ })).toBeVisible();
  await expect(nav).toBeVisible();
  await shot(page, "02-gate-my-recipes");

  await nav.getByRole("link", { name: "MY" }).click();
  await expect(page.getByRole("heading", { level: 2, name: /내 활동을 확인/ })).toBeVisible();
  await shot(page, "03-gate-my");

  await page.getByRole("link", { name: /둘러보기/ }).click();
  await expect(page).toHaveURL(/\/explore$/);
  await expect(page.getByRole("button", { name: "제육볶음 상세 보기" })).toBeVisible();
});

test("a guest's like continues after login from the sheet", async ({ page }) => {
  await page.goto("/recipes/r-c-japchae"); // no `?scenario=`: it would end up in the return path
  await expect(page.getByRole("heading", { level: 2, name: "잡채" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "주요 화면" })).toHaveCount(0);
  await page.getByRole("button", { name: "추천하기" }).click();
  const sheet = page.getByRole("dialog", { name: "로그인이 필요해요" });
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(400); // slide-in animation
  await shot(page, "04-login-sheet");

  await sheet.getByRole("link", { name: "로그인" }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Frecipes%2Fr-c-japchae&reason=like$/);
  await expect(page.getByRole("note")).toContainText("추천하려면 로그인이 필요해요");
  await shot(page, "05-login-reason-banner");
  await page.getByLabel(/^아이디/).fill("demo_cook");
  await page.getByLabel(/^비밀번호/).fill("password123");
  await page.getByRole("button", { name: "로그인" }).click();

  await expect(page).toHaveURL(/\/recipes\/r-c-japchae$/);
  await expect(page.getByRole("button", { name: "추천함" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("list", { name: "레시피 집계" }).getByLabel("추천 41개")).toBeVisible();
  await shot(page, "06-action-restored-after-login");
});

test("session expiry shows the sheet over the screen; 나중에 continues as a guest", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "recipe.auth.session",
      JSON.stringify({ accessToken: "mock-access.u-demo.1", refreshToken: "revoked", expiresAt: 1, user: { id: "u-demo", username: "demo_cook" } }),
    );
  });
  await page.goto("/explore");
  const sheet = page.getByRole("dialog", { name: "로그인이 만료됐어요" });
  await expect(sheet).toBeVisible();
  await expect(page.getByRole("button", { name: "제육볶음 상세 보기" })).toBeVisible();
  await page.waitForTimeout(400);
  await shot(page, "07-session-expired-sheet");
  await expect(sheet.getByRole("link", { name: "다시 로그인" })).toHaveAttribute("href", "/login?next=%2Fexplore&reason=expired");
  await sheet.getByRole("button", { name: "나중에" }).click();
  await expect(sheet).toHaveCount(0);
});
