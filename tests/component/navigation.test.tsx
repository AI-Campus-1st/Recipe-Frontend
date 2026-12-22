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
    expect(links.map((l) => l.textContent)).toEqual(["홈", "탐색", "등록", "내 레시피", "MY"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/", "/explore", "/recipes/new", "/recipes", "/my"]);
    expect(screen.getByRole("link", { name: "홈" })).toHaveAttribute("aria-current", "page");
  });

  it("highlights MY on the screens it leads to (/weekly, /shopping)", () => {
    locationMock.pathname = "/shopping";
    renderWithProviders(<BottomNavigation />);
    expect(screen.getByRole("link", { name: "MY" })).toHaveAttribute("aria-current", "page");
  });

  it("hides on recipe detail, add, cooking, login and sign-up, and shows elsewhere", () => {
    for (const path of ["/recipes/r-jeyuk", "/recipes/new", "/cook/e1", "/login", "/signup"]) expect(isBottomNavHidden(path)).toBe(true);
    for (const path of ["/", "/explore", "/recipes", "/my", "/weekly", "/shopping"]) expect(isBottomNavHidden(path)).toBe(false);
    locationMock.pathname = "/recipes/r-jeyuk";
    renderWithProviders(<AppShell>내용</AppShell>);
    expect(screen.queryByRole("navigation", { name: "주요 화면" })).not.toBeInTheDocument();
  });
});
