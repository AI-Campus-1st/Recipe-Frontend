import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { HomeScreen } from "@/features/home/HomeScreen";
import { createSeed, DEMO_ACCOUNT, getDb, resetDb } from "@/mocks/db";
import { createCookingLog } from "@/mocks/service";
import { todayISO } from "@/lib/date";
import { routerMock } from "../router-mock";
import { renderWithProviders } from "../test-utils";
import { signOutForTest } from "../auth-helpers";

/** The seed puts a meal on today (see createSeed); this variant has none. */
const withoutMealToday = () => {
  const seed = createSeed();
  resetDb({ ...seed, entries: seed.entries.filter((entry) => entry.date !== todayISO()) });
};

describe("HomeScreen (UI-003, UI-008 H2)", () => {
  it("lists today's meals one row per recipe with category and servings, and records without cook mode", async () => {
    const user = userEvent.setup();
    renderWithProviders(<HomeScreen />);
    const meals = await screen.findByRole("region", { name: "오늘의 식단" });
    const rows = await within(meals).findAllByRole("listitem");
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(within(meals).getByRole("link", { name: /캘린더/ })).toHaveAttribute("href", "/meals");
    expect(within(rows[0]).getByText(/인분/)).toBeInTheDocument();
    // No row links to cook mode any more.
    for (const link of within(meals).getAllByRole("link")) expect(link.getAttribute("href")).not.toMatch(/^\/cook/);

    await user.click(within(rows[0]).getByRole("button", { name: /기록하기$/ }));
    const sheet = await screen.findByRole("dialog", { name: "요리 기록 남기기" });
    await user.click(within(sheet).getByRole("radio", { name: "4점" }));
    await user.click(within(sheet).getByRole("button", { name: "기록하기" }));
    await waitFor(() => expect(within(meals).getAllByText("완료").length).toBe(1));
    expect(within(meals).getAllByRole("button", { name: /기록하기$/ })).toHaveLength(rows.length - 1);
    // Completing the meal and rating it is one cooking log, not two.
    const logs = getDb().logs.filter((log) => log.mealDate === todayISO());
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ rating: 4, entryId: expect.any(String) });
  });

  it("shows the latest cooking log when there is no meal today, plus the link card to the AI register screen", async () => {
    withoutMealToday();
    createCookingLog("r-doenjang", DEMO_ACCOUNT.id, { rating: 4, memo: "두부 더 넣기" });
    renderWithProviders(<HomeScreen />);
    const log = await screen.findByRole("region", { name: "최근 요리 기록" });
    expect(await within(log).findByRole("link", { name: "된장찌개 상세 보기" })).toHaveAttribute("href", "/recipes/r-doenjang");
    expect(within(log).getByText("“두부 더 넣기”")).toBeInTheDocument();
    expect(within(log).getByRole("img", { name: "별점 4점" })).toBeInTheDocument();
    expect(within(log).getByRole("link", { name: /전체/ })).toHaveAttribute("href", "/recipes?view=logs");
    expect(screen.queryByRole("region", { name: "오늘의 식단" })).not.toBeInTheDocument();
    const card = screen.getByRole("region", { name: "링크로 레시피 만들기" });
    expect(within(card).getByRole("link")).toHaveAttribute("href", "/recipes/new");
  });

  it("invites the first record when there is no meal and no log", async () => {
    const seed = createSeed();
    resetDb({ ...seed, logs: [], entries: seed.entries.filter((entry) => entry.date !== todayISO()) });
    renderWithProviders(<HomeScreen />);
    expect(await screen.findByText("아직 요리 기록이 없어요")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "레시피 고르고 첫 기록 남기기" })).toHaveAttribute("href", "/explore");
  });

  it("shows guests the intro, a login button and no cart, with the public sections", async () => {
    signOutForTest();
    renderWithProviders(<HomeScreen />);
    const intro = await screen.findByRole("region", { name: "요리담 소개" });
    expect(within(intro).getByRole("link", { name: "레시피 둘러보기" })).toHaveAttribute("href", "/explore");
    expect(screen.getByRole("link", { name: "로그인" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /장보기/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "오늘의 식단" })).not.toBeInTheDocument();
    expect(await screen.findByRole("region", { name: "오늘의 추천" })).toBeInTheDocument();
  });

  it("shows the to-buy count on the cart (links to the shopping side) and hides it at 0", async () => {
    renderWithProviders(<HomeScreen />);
    const cart = await screen.findByRole("link", { name: /^장보기, 살 것 \d+개$/ });
    expect(cart).toHaveAttribute("href", "/meals/shopping");
  });

  it("hides the cart badge when nothing is left to buy", async () => {
    resetDb(createSeed({ empty: true }));
    renderWithProviders(<HomeScreen />);
    const cart = await screen.findByRole("link", { name: "장보기" });
    expect(cart).toHaveTextContent("");
  });

  it("opens the full explore list from the search field and from the chips", async () => {
    const user = userEvent.setup();
    renderWithProviders(<HomeScreen />);
    await user.type(await screen.findByRole("searchbox", { name: "레시피 검색" }), "김치{Enter}");
    expect(routerMock.push).toHaveBeenLastCalledWith("/explore?q=%EA%B9%80%EC%B9%98");
    const chips = screen.getByRole("group", { name: "빠른 선택" });
    expect(within(chips).getByRole("link", { name: "인기" })).toHaveAttribute("href", "/explore");
    expect(within(chips).getByRole("link", { name: "많이 만든" })).toHaveAttribute("href", "/explore?sort=cooks");
    expect(within(chips).getByRole("link", { name: "최신" })).toHaveAttribute("href", "/explore?sort=newest");
    expect(within(chips).getByRole("link", { name: "국" })).toHaveAttribute("href", "/explore?category=soup");
  });

  it("lists the grade top as recommendations and a numbered ranking", async () => {
    renderWithProviders(<HomeScreen />);
    const recommended = await screen.findByRole("region", { name: "오늘의 추천" });
    await within(recommended).findAllByRole("link");
    const ranking = screen.getByRole("region", { name: "인기 랭킹" });
    const rows = await within(ranking).findAllByRole("link", { name: /^\d위 / });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]).toHaveAttribute("href", expect.stringMatching(/^\/recipes\//));
    expect(within(recommended).getByRole("link", { name: /더 보기/ })).toHaveAttribute("href", "/explore");
  });
});
