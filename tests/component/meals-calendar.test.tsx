import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MealsCalendarScreen } from "@/features/meal-plans/MealsCalendarScreen";
import { dayState, monthGrid } from "@/features/meal-plans/calendarModel";
import { addDays, formatMonthDay, todayISO } from "@/lib/date";
import { createSeed, getDb, resetDb } from "@/mocks/db";
import { getMonthPlan } from "@/mocks/service";
import { renderWithProviders } from "../test-utils";

/** A fixed mid-month day, so the relative test dates never cross a month end. */
let today = "";
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 14, 12));
  resetDb(createSeed());
  today = todayISO();
});
afterEach(() => vi.useRealTimers());

type User = ReturnType<typeof userEvent.setup>;
/** Selects a date, paging to its month first (the test dates are relative to today and may cross a month end). */
const openDay = async (user: User, date: string) => {
  if (date.slice(0, 7) > today.slice(0, 7)) await user.click(await screen.findByRole("button", { name: "다음 달" }));
  if (date.slice(0, 7) < today.slice(0, 7)) await user.click(await screen.findByRole("button", { name: "이전 달" }));
  await user.click(await screen.findByRole("button", { name: new RegExp(`^${formatMonthDay(date)}(?! 오늘)`) }));
};
const dayPanel = () => screen.getByRole("region", { name: `${formatMonthDay(today)} 식단` });
const todayMeals = () => getMonthPlan(today.slice(0, 7)).days.find((d) => d.date === today)!.meals;

describe("MealsCalendarScreen (UI-009)", () => {
  it("shows today's recipes as one row each with category, servings and 기록하기", async () => {
    renderWithProviders(<MealsCalendarScreen />);
    await screen.findByRole("button", { name: `${formatMonthDay(today)} 오늘, 예정` });
    const rows = await within(dayPanel()).findAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByText("메인 · 2인분")).toBeInTheDocument();
    expect(within(dayPanel()).getAllByRole("button", { name: /기록하기$/ })).toHaveLength(3);
    expect(within(dayPanel()).getByText("레시피 3개 · 0개 완료")).toBeInTheDocument();
  });

  it("records a meal into its own log and marks it 완료 (no second log)", async () => {
    const user = userEvent.setup();
    renderWithProviders(<MealsCalendarScreen />);
    await within(await screen.findByRole("region", { name: `${formatMonthDay(today)} 식단` })).findAllByRole("listitem");
    await user.click(within(dayPanel()).getByRole("button", { name: "제육볶음 기록하기" }));
    const sheet = await screen.findByRole("dialog", { name: "요리 기록 남기기" });
    await user.type(within(sheet).getByLabelText(/메모/), "메모만");
    await user.click(within(sheet).getByRole("button", { name: "기록하기" }));
    expect(await within(sheet).findByText(/별점과 함께/)).toBeInTheDocument();
    await user.click(within(sheet).getByRole("radio", { name: "5점" }));
    await user.click(within(sheet).getByRole("button", { name: "기록하기" }));
    await waitFor(() => expect(within(dayPanel()).getByText("완료")).toBeInTheDocument());
    const logs = getDb().logs.filter((log) => log.entryId === todayMeals()[0].id);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ rating: 5, memo: "메모만" });
  });

  it("edits servings and removes a row from the day", async () => {
    const user = userEvent.setup();
    renderWithProviders(<MealsCalendarScreen />);
    await within(await screen.findByRole("region", { name: `${formatMonthDay(today)} 식단` })).findAllByRole("listitem");
    await user.click(within(dayPanel()).getByRole("button", { name: "제육볶음 2인분 수정" }));
    const sheet = await screen.findByRole("dialog", { name: "제육볶음" });
    await user.click(within(sheet).getByRole("button", { name: "제육볶음 인분 늘리기" }));
    await user.click(within(sheet).getByRole("button", { name: "저장" }));
    await waitFor(() => expect(within(dayPanel()).getByText("메인 · 3인분")).toBeInTheDocument());

    await user.click(within(dayPanel()).getByRole("button", { name: "제육볶음 3인분 수정" }));
    await user.click(within(await screen.findByRole("dialog", { name: "제육볶음" })).getByRole("button", { name: "이 날에서 빼기" }));
    await waitFor(() => expect(within(dayPanel()).queryByText("제육볶음")).not.toBeInTheDocument());
    expect(within(dayPanel()).getAllByRole("listitem")).toHaveLength(2);
  });

  it("adds several recipes at once, offering the linked sides of the first pick", async () => {
    const user = userEvent.setup();
    renderWithProviders(<MealsCalendarScreen />);
    const target = addDays(today, 7);
    await openDay(user, target);
    await user.click(await screen.findByRole("button", { name: `${formatMonthDay(target)} 레시피 추가` }));
    const dialog = await screen.findByRole("dialog", { name: "레시피 추가" });
    await user.click(await within(dialog).findByRole("checkbox", { name: /제육볶음/ }));
    expect(await within(dialog).findByText("제육볶음과 함께 만든 레시피")).toBeInTheDocument();
    // A linked side is a one-tap chip; recipes of other users never appear in the list.
    expect(within(dialog).queryByRole("checkbox", { name: /잡채/ })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("checkbox", { name: /김치볶음밥/ }));
    await user.click(within(dialog).getByRole("button", { name: "레시피 2개 선택 · 다음" }));
    await user.click(within(dialog).getByRole("button", { name: "제육볶음 인분 늘리기" }));
    await user.click(within(dialog).getByRole("button", { name: `${formatMonthDay(target)}에 레시피 2개 추가` }));
    await waitFor(() => expect(within(screen.getByRole("region", { name: `${formatMonthDay(target)} 식단` })).getAllByRole("listitem")).toHaveLength(2));
    expect(getMonthPlan(target.slice(0, 7)).days.find((d) => d.date === target)!.meals.map((m) => [m.recipe.id, m.servings])).toEqual([
      ["r-jeyuk", 3],
      ["r-kimchi-rice", 1],
    ]);
  });

  it("moves a recipe to another date; a day that already has it is explained, past dates are disabled", async () => {
    const user = userEvent.setup();
    renderWithProviders(<MealsCalendarScreen />);
    await within(await screen.findByRole("region", { name: `${formatMonthDay(today)} 식단` })).findAllByRole("listitem");
    // 김치볶음밥 is planned tomorrow, 오이무침 both tomorrow and today+5.
    await openDay(user, addDays(today, 1));
    await user.click(await screen.findByRole("button", { name: /오이무침 1인분 수정/ }));
    await user.click(within(await screen.findByRole("dialog", { name: "오이무침" })).getByRole("button", { name: "날짜 옮기기" }));
    const picker = await screen.findByRole("dialog", { name: "날짜 옮기기" });
    expect(within(picker).getByRole("button", { name: `${formatMonthDay(addDays(today, -1))} 지난 날짜` })).toBeDisabled();
    expect(within(picker).getByText(/장보기에서 체크한 재료는 그대로/)).toBeInTheDocument();

    await user.click(await within(picker).findByRole("button", { name: new RegExp(`^${formatMonthDay(addDays(today, 5))}.*이미 있는 레시피`) }));
    expect(within(picker).getByRole("alert")).toHaveTextContent("이미 오이무침이(가) 있어요");
    expect(within(picker).getByRole("button", { name: "옮기기" })).toBeDisabled();

    const free = addDays(today, 4);
    await user.click(within(picker).getByRole("button", { name: new RegExp(`^${formatMonthDay(free)}`) }));
    await user.click(within(picker).getByRole("button", { name: `${formatMonthDay(free)}로 옮기기` }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "날짜 옮기기" })).not.toBeInTheDocument());
    const moved = getMonthPlan(free.slice(0, 7)).days.find((d) => d.date === free)!.meals;
    expect(moved.map((m) => m.recipe.id)).toContain("r-cucumber");
  });

  it("makes a past day read-only with the hint", async () => {
    const user = userEvent.setup();
    renderWithProviders(<MealsCalendarScreen />);
    await openDay(user, addDays(today, -2));
    const panel = await screen.findByRole("region", { name: `${formatMonthDay(addDays(today, -2))} 식단` });
    await within(panel).findAllByRole("listitem");
    expect(within(panel).getByText("지난 날짜의 식단은 바꿀 수 없어요")).toBeInTheDocument();
    expect(within(panel).queryByRole("button", { name: /레시피 추가|수정|기록하기/ })).not.toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: /조리 기록/ })).toHaveAttribute("href", "/recipes?view=logs");
  });

  it("shows an empty day with an add button", async () => {
    const user = userEvent.setup();
    renderWithProviders(<MealsCalendarScreen />);
    const empty = addDays(today, 2);
    await openDay(user, empty);
    expect(await screen.findByText("레시피가 없어요")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `${formatMonthDay(empty)} 레시피 추가` })).toBeInTheDocument();
  });
});

describe("calendar model", () => {
  const meal = (done: boolean) => ({ completedAt: done ? "x" : null }) as never;
  it("names the dot of a day", () => {
    expect(dayState([], "2026-12-22", "2026-12-22")).toBeNull();
    expect(dayState([meal(true), meal(true)], "2026-12-20", "2026-12-22")).toBe("done");
    expect(dayState([meal(true), meal(false)], "2026-12-22", "2026-12-22")).toBe("partial");
    expect(dayState([meal(false)], "2026-12-22", "2026-12-22")).toBe("planned");
    expect(dayState([meal(false)], "2026-12-20", "2026-12-22")).toBe("missed");
  });

  it("lays the month out in Sunday-first weeks", () => {
    const grid = monthGrid("2026-12");
    expect(grid[0][0]).toEqual({ date: "2026-11-29", inMonth: false });
    expect(grid[0][2]).toEqual({ date: "2026-12-01", inMonth: true });
    expect(grid.at(-1)!.at(-1)!.date).toBe("2027-01-02");
    expect(grid.every((week) => week.length === 7)).toBe(true);
  });
});
