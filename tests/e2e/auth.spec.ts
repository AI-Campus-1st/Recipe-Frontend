import { expect, test, type Page } from "@playwright/test";
import { startSignedIn } from "./auth-session";

/** Account flows against the MSW-mocked app (`NEXT_PUBLIC_API_MOCKING=enabled`). */

async function freshStart(page: Page, path: string) {
  await page.goto(`${path}${path.includes("?") ? "&" : "?"}scenario=default`);
}

/** MY tab → 로그아웃 → confirm sheet → confirm: ends on the guest home. */
async function logoutFromMy(page: Page) {
  await page.getByRole("navigation", { name: "주요 화면" }).getByRole("link", { name: "MY" }).click();
  await page.getByRole("button", { name: "로그아웃" }).click();
  await page.getByRole("dialog", { name: "로그아웃할까요?" }).getByRole("button", { name: "로그아웃" }).click();
  await expect(page).toHaveURL(/\/$/);
}

test("guests browse the public list and detail; personal screens show a gate instead of redirecting", async ({ page }) => {
  await freshStart(page, "/explore");
  await expect(page.getByRole("button", { name: "제육볶음 상세 보기" })).toBeVisible();
  await page.getByRole("button", { name: "제육볶음 상세 보기" }).click();
  await expect(page).toHaveURL(/\/recipes\/r-jeyuk$/);
  await expect(page.getByRole("heading", { level: 2, name: "제육볶음" })).toBeVisible();

  await page.goto("/weekly");
  await expect(page).toHaveURL(/\/meals$/);
  await expect(page.getByRole("heading", { level: 2, name: /로그인이 필요해요/ })).toBeVisible();
  await page.getByRole("link", { name: "로그인" }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fmeals&reason=meals$/);
  await expect(page.getByRole("heading", { level: 1, name: "로그인" })).toBeVisible();

  // Home no longer redirects guests.
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "레시피 둘러보기" })).toBeVisible();
});

test("sign up → log out → log in (with return to the guarded page) → log out", async ({ page }) => {
  await freshStart(page, "/signup");
  await page.getByLabel(/^아이디/).fill("e2e_cook");
  await page.getByLabel(/^비밀번호(?! 확인)/).fill("password123");
  await page.getByLabel(/^비밀번호 확인/).fill("password123");
  await page.getByRole("button", { name: "가입하기" }).click();

  // Signed in right after sign-up: the onboarding card first, then home with the account; logout lives in MY.
  await expect(page.getByRole("link", { name: "첫 레시피 등록하기" })).toBeVisible();
  await page.getByRole("button", { name: "나중에 할게요" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: /^장보기/ })).toBeVisible(); // the cart only shows when signed in
  await logoutFromMy(page);
  await expect(page.getByRole("link", { name: "로그인" })).toBeVisible();

  // The guarded route shows the gate, asks for login and returns after it.
  await page.goto("/shopping");
  await page.getByRole("link", { name: "로그인" }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fmeals%2Fshopping&reason=meals$/);
  await page.getByLabel(/^아이디/).fill("e2e_cook");
  await page.getByLabel(/^비밀번호/).fill("wrong-password");
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page.getByRole("form", { name: "로그인" }).getByRole("alert")).toHaveText("아이디 또는 비밀번호가 올바르지 않아요.");
  await page.getByLabel(/^비밀번호/).fill("password123");
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page).toHaveURL(/\/meals\/shopping$/);
  await expect(page.getByRole("region", { name: "장보기 요약" })).toBeVisible();

  // The session survives a reload.
  await page.reload();
  await expect(page.getByRole("region", { name: "장보기 요약" })).toBeVisible();

  await logoutFromMy(page);
  await expect(page.getByRole("link", { name: "로그인" })).toBeVisible();
  await page.goto("/weekly");
  await expect(page.getByRole("heading", { level: 2, name: /로그인이 필요해요/ })).toBeVisible();
});

test("sign-up reports a taken username", async ({ page }) => {
  await freshStart(page, "/signup");
  await page.getByLabel(/^아이디/).fill("DEMO_cook");
  await page.getByLabel(/^비밀번호(?! 확인)/).fill("password123");
  await page.getByLabel(/^비밀번호 확인/).fill("password123");
  await page.getByRole("button", { name: "가입하기" }).click();
  await expect(page.getByText("이미 사용 중인 아이디예요.")).toBeVisible();
  await expect(page).toHaveURL(/\/signup/);
});

test("an expired access token is refreshed and the guarded screen still loads", async ({ page }) => {
  await startSignedIn(page, { expiresAt: Math.floor(Date.now() / 1000) - 60 });
  await freshStart(page, "/meals");
  await expect(page.getByRole("list", { name: "날짜별 식단" })).toBeVisible();
  // The renewed session replaces the expired one (the guarded screen renders while the refresh is in flight).
  await expect
    .poll(() => page.evaluate(() => JSON.parse(window.localStorage.getItem("recipe.auth.session") ?? "null")?.expiresAt ?? 0))
    .toBeGreaterThan(Math.floor(Date.now() / 1000));
});

test("a rejected refresh token ends the session and shows the expired sheet", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "recipe.auth.session",
      JSON.stringify({
        accessToken: "mock-access.u-demo.1",
        refreshToken: "revoked",
        expiresAt: 1,
        user: { id: "u-demo", username: "demo_cook" },
      }),
    );
  });
  await freshStart(page, "/meals");
  const sheet = page.getByRole("dialog", { name: "로그인이 만료됐어요" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "나중에" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 2, name: /로그인이 필요해요/ })).toBeVisible();
});
