import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppShell } from "@/app/AppShell";
import { BottomNavigation, isBottomNavHidden } from "@/components/BottomNavigation";
import { locationMock } from "../router-mock";
import { renderWithProviders } from "../test-utils";

describe("BottomNavigation (UI-001)", () => {
  it("shows five tabs in order with ＋ 등록 in the middle", () => {
    renderWithProviders(<BottomNavigation />);
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["홈", "식단", "등록", "내 레시피", "MY"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/", "/meals", "/recipes/new", "/recipes", "/my"]);
    expect(screen.getByRole("link", { name: "홈" })).toHaveAttribute("aria-current", "page");
  });

  it("keeps 홈 lit on the explore list and 식단 lit on both of its sides", () => {
    for (const [path, tab] of [
      ["/explore", "홈"],
      ["/meals", "식단"],
      ["/meals/shopping", "식단"],
    ] as const) {
      locationMock.pathname = path;
      const { unmount } = renderWithProviders(<BottomNavigation />);
      expect(screen.getByRole("link", { name: tab })).toHaveAttribute("aria-current", "page");
      expect(screen.getAllByRole("link").filter((l) => l.getAttribute("aria-current") === "page")).toHaveLength(1);
      unmount();
    }
  });

  it("hides on recipe detail, add, cooking, login and sign-up, and shows elsewhere", () => {
    for (const path of ["/recipes/r-jeyuk", "/recipes/new", "/cook/e1", "/login", "/signup"]) expect(isBottomNavHidden(path)).toBe(true);
    for (const path of ["/", "/explore", "/meals", "/meals/shopping", "/recipes", "/my"]) expect(isBottomNavHidden(path)).toBe(false);
    locationMock.pathname = "/recipes/r-jeyuk";
    renderWithProviders(<AppShell>내용</AppShell>);
    expect(screen.queryByRole("navigation", { name: "주요 화면" })).not.toBeInTheDocument();
  });
});
