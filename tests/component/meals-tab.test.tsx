import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MealsTab } from "@/features/meals/MealsTab";
import { renderWithProviders } from "../test-utils";
import { signOutForTest } from "../auth-helpers";

describe("MealsTab (UI-008)", () => {
  it("shows the [캘린더 | 장보기 N] switch with the current side marked, above the screen", async () => {
    renderWithProviders(
      <MealsTab view="shopping">
        <p>장보기 내용</p>
      </MealsTab>,
    );
    const switcher = screen.getByRole("navigation", { name: "식단 보기" });
    expect(within(switcher).getByRole("link", { name: "캘린더" })).toHaveAttribute("href", "/meals");
    const shopping = await within(switcher).findByRole("link", { name: /^장보기/ });
    expect(shopping).toHaveAttribute("href", "/meals/shopping");
    expect(shopping).toHaveAttribute("aria-current", "page");
    expect(await within(shopping).findByText(/^\d+$/)).toBeInTheDocument();
    expect(within(switcher).getByRole("link", { name: "캘린더" })).not.toHaveAttribute("aria-current");
    expect(screen.getByText("장보기 내용")).toBeInTheDocument();
    // Tab root: no back button.
    expect(screen.queryByRole("button", { name: "뒤로 가기" })).not.toBeInTheDocument();
  });

  it("shows guests the gate instead of the screen", () => {
    signOutForTest();
    renderWithProviders(
      <MealsTab view="calendar">
        <p>캘린더 내용</p>
      </MealsTab>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "식단" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "로그인이 필요해요" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "로그인" })).toHaveAttribute("href", expect.stringContaining("reason=meals"));
    expect(screen.queryByText("캘린더 내용")).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "식단 보기" })).not.toBeInTheDocument();
  });
});
