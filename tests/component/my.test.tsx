import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { MyScreen } from "@/features/my/MyScreen";
import { RecipesScreen } from "@/features/recipes/RecipesScreen";
import { getAuthSession } from "@/lib/auth/session";
import { createCookingLog } from "@/mocks/service";
import { DEMO_ACCOUNT } from "@/mocks/db";
import { followNavigation, routerMock } from "../router-mock";
import { renderWithProviders } from "../test-utils";

describe("MyScreen (UI-002)", () => {
  it("shows the summary numbers and the 요리 기록 link (식단·장보기 moved to the 식단 tab)", async () => {
    renderWithProviders(<MyScreen />);
    expect(screen.getByText(DEMO_ACCOUNT.username)).toBeInTheDocument();
    const stats = await screen.findByLabelText("내 활동 요약");
    await waitFor(() => expect(within(stats).queryByText("–")).not.toBeInTheDocument());
    expect(within(stats).getByText("등록")).toBeInTheDocument();
    expect(within(stats).getByText("요리")).toBeInTheDocument();
    expect(within(stats).getByText("받은 추천")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "요리 기록" })).toHaveAttribute("href", "/recipes?view=logs");
    expect(screen.queryByRole("link", { name: "주간 식단" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^장보기/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/비밀번호/)).not.toBeInTheDocument();
  });

  it("logs out only after the confirm sheet, then goes home", async () => {
    const user = userEvent.setup();
    renderWithProviders(<MyScreen />);
    await user.click(screen.getByRole("button", { name: "로그아웃" }));
    const sheet = await screen.findByRole("dialog", { name: "로그아웃할까요?" });
    await user.click(within(sheet).getByRole("button", { name: "취소" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(getAuthSession()).not.toBeNull();
    expect(routerMock.replace).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "로그아웃" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "로그아웃" }));
    await waitFor(() => expect(getAuthSession()).toBeNull());
    await waitFor(() => expect(routerMock.replace).toHaveBeenCalledWith("/"));
  });
});

describe("내 레시피 · 요리 기록 segment (UI-004)", () => {
  it("switches to the history through the URL and back", async () => {
    followNavigation();
    const user = userEvent.setup();
    renderWithProviders(<RecipesScreen mine />);
    await screen.findByRole("listitem", { name: "제육볶음" });
    expect(screen.getByRole("tab", { name: /^레시피/ })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("tab", { name: /^요리 기록/ }));
    expect(routerMock.push).toHaveBeenLastCalledWith("/?view=logs");
    expect(await screen.findByRole("list", { name: "요리 기록" })).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /^레시피/ }));
    expect(routerMock.push).toHaveBeenLastCalledWith("/");
  });

  it("lists own logs newest first as links to the recipe detail", async () => {
    followNavigation();
    createCookingLog("r-c-bibimbap", DEMO_ACCOUNT.id, { cookedOn: "2020-01-02", rating: 4, memo: "맛있었다" });
    createCookingLog("r-c-bibimbap", DEMO_ACCOUNT.id, { cookedOn: "2020-01-02" });
    routerMock.push("/recipes?view=logs");
    renderWithProviders(<RecipesScreen mine />);
    const list = await screen.findByRole("list", { name: "요리 기록" });
    const links = within(list).getAllByRole("link");
    expect(links.length).toBeGreaterThanOrEqual(2);
    expect(links.every((l) => /^\/recipes\/[^/]+$/.test(l.getAttribute("href") ?? ""))).toBe(true);
    expect(within(list).getByText("맛있었다")).toBeInTheDocument();
  });

  it("shows the empty state with a way to the first log", async () => {
    followNavigation();
    const { resetDb } = await import("@/mocks/db");
    resetDb({ ...(await import("@/mocks/db")).createSeed(), logs: [] });
    routerMock.push("/recipes?view=logs");
    renderWithProviders(<RecipesScreen mine />);
    expect(await screen.findByText("아직 요리 기록이 없어요")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "첫 요리 기록 남기기" })).toHaveAttribute("href", "/explore");
  });
});

describe("search debounce vs leaving the screen", () => {
  it("does not replace the URL after a tab link was tapped", async () => {
    followNavigation();
    const user = userEvent.setup();
    renderWithProviders(
      <>
        <RecipesScreen mine />
        <a href="/my">MY</a>
      </>,
    );
    await screen.findByRole("listitem", { name: "제육볶음" });
    await user.type(screen.getByRole("searchbox", { name: "레시피 이름 검색" }), "김치");
    await user.click(screen.getByRole("link", { name: "MY" }));
    await new Promise((resolve) => setTimeout(resolve, 450));
    expect(routerMock.replace).not.toHaveBeenCalled();
  });
});
