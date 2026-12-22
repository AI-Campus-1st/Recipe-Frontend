import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { WeeklyScreen } from "@/features/meal-plans/WeeklyScreen";
import { addDays, monthOf, startOfWeek, todayISO } from "@/lib/date";
import { renderWithProviders } from "../test-utils";

describe("WeeklyScreen", () => {
  it("shows every day of the week with the day meal action", async () => {
    renderWithProviders(<WeeklyScreen />);
    const list = await screen.findByRole("list", { name: "날짜별 식단" });
    expect(screen.queryByRole("banner")).not.toBeInTheDocument(); // the 식단 tab frame owns the header
    expect(screen.queryByRole("button", { name: "다음 주" })).not.toBeInTheDocument();
    expect(within(list).getAllByRole("listitem").length).toBeGreaterThanOrEqual(7);
    expect(screen.getByRole("button", { name: "하루 식단 생성" })).toBeInTheDocument();
  });

  it("shows an empty state with a day meal CTA for a week without meals", async () => {
    const user = userEvent.setup();
    renderWithProviders(<WeeklyScreen />);
    await screen.findByRole("list", { name: "날짜별 식단" });
    // Weeks are changed from the month week strip (the header has no week navigation).
    const target = addDays(startOfWeek(todayISO()), 14);
    if (monthOf(target) !== monthOf(startOfWeek(todayISO()))) await user.click(screen.getByRole("button", { name: "다음 달" }));
    const [, m, d] = target.split("-").map(Number);
    await user.click(await screen.findByRole("button", { name: new RegExp(`${m}월 ${d}일부터`) }));
    expect(await screen.findByText("이번 주 식단이 없어요")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "하루 식단 생성" })).toBeInTheDocument();
  });
});
