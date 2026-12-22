import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { ShoppingScreen, sortByName } from "@/features/shopping/ShoppingScreen";
import { rangeQuery } from "@/features/shopping/range";
import { API_BASE_URL } from "@/lib/api/client";
import type { ShoppingItem } from "@/lib/api/contracts";
import { addDays, todayISO } from "@/lib/date";
import { createSeed, resetDb } from "@/mocks/db";
import { server } from "@/mocks/server";
import { addMeals } from "@/mocks/service";
import { renderWithProviders } from "../test-utils";

const row = async (name: string) => {
  const label = await screen.findByText(name, { selector: "span" });
  return label.closest("li") as HTMLElement;
};

describe("ShoppingScreen (UI-010)", () => {
  it("defaults to the next 7 days with the summary numbers and a range switch", async () => {
    renderWithProviders(<ShoppingScreen />);
    const switcher = screen.getByRole("group", { name: "장보기 범위" });
    expect(within(switcher).getByRole("button", { name: "다음 7일" })).toHaveAttribute("aria-pressed", "true");
    const summary = await screen.findByRole("region", { name: "요약" });
    expect(within(summary).getByText("살 재료")).toBeInTheDocument();
    expect(within(summary).getByText("이미 있어요")).toBeInTheDocument();
    expect(within(summary).getByText(/^\d일$/)).toBeInTheDocument();
  });

  it("asks the server for the chosen range", async () => {
    const user = userEvent.setup();
    const urls: string[] = [];
    server.events.on("request:start", ({ request }) => {
      if (request.url.includes("/shopping-lists")) urls.push(new URL(request.url).search);
    });
    renderWithProviders(<ShoppingScreen />);
    await screen.findByRole("region", { name: "요약" });
    await user.click(screen.getByRole("button", { name: "다음 14일" }));
    await waitFor(() => expect(urls).toContain(`?from=${todayISO()}&to=${addDays(todayISO(), 13)}`));
    await user.click(screen.getByRole("button", { name: "다음 식단까지" }));
    await waitFor(() => expect(urls).toContain("?to=next-meal"));
    server.events.removeAllListeners();
  });

  it("shows one line per ingredient with one Coupang link, none once it is checked", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ShoppingScreen />);
    const butter = await row("버터");
    const coupang = within(butter).getByRole("link", { name: /쿠팡/ });
    expect(within(butter).getAllByRole("link")).toHaveLength(1);
    expect(coupang).toHaveAttribute("href", "https://www.coupang.com/np/search?q=%EB%B2%84%ED%84%B0");
    expect(coupang).toHaveAttribute("target", "_blank");

    const needed = within(await screen.findByRole("region", { name: "살 재료" })).getByRole("heading").textContent;
    await user.click(within(butter).getByRole("checkbox"));
    await waitFor(() => expect(screen.getByRole("region", { name: "이미 있어요" })).toBeInTheDocument());
    const have = within(screen.getByRole("region", { name: "이미 있어요" }));
    expect(have.getByText("버터")).toBeInTheDocument();
    expect(within(have.getByText("버터").closest("li") as HTMLElement).queryByRole("link")).not.toBeInTheDocument();
    const after = within(screen.getByRole("region", { name: "살 재료" })).getByRole("heading").textContent;
    expect(Number(after!.replace(/\D/g, ""))).toBe(Number(needed!.replace(/\D/g, "")) - 1);
  });

  it("orders both sections by Korean collation, as the 가나다순 label says", async () => {
    renderWithProviders(<ShoppingScreen />);
    const section = await screen.findByRole("region", { name: "살 재료" });
    await within(section).findAllByRole("listitem");
    const names = within(section).getAllByRole("listitem").map((li) => li.querySelector("span")!.textContent!);
    expect(names).toEqual([...names].sort(new Intl.Collator("ko").compare));
    const items = [{ name: "파" }, { name: "가지" }, { name: "다시마" }, { name: "나물" }] as ShoppingItem[];
    expect(sortByName(items).map((i) => i.name)).toEqual(["가지", "나물", "다시마", "파"]);
  });

  it("shows a returned item with only the shortfall, what is covered and why, plus the banner", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ShoppingScreen />);
    await user.click(within(await row("양파")).getByRole("checkbox"));
    await screen.findByRole("region", { name: "이미 있어요" });
    addMeals(addDays(todayISO(), 2), { meals: [{ recipeId: "r-bulgogi-set", servings: 2 }] });
    // A meal change elsewhere refreshes the list when the screen refetches.
    await user.click(screen.getByRole("button", { name: "다음 14일" }));
    await user.click(screen.getByRole("button", { name: "다음 7일" }));
    const onion = await row("양파");
    await waitFor(() => expect(within(onion).getByText("추가 필요")).toBeInTheDocument());
    expect(within(onion).getByText(/추가로 1개/)).toBeInTheDocument();
    expect(within(onion).getByText(/준비됨/)).toBeInTheDocument();
    expect(within(onion).getByText(/불고기/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/레시피 1개가 추가돼 재료 1개가 다시 살 재료로 돌아왔어요/);
    expect(within(onion).getByRole("link", { name: /쿠팡/ })).toBeInTheDocument();
  });

  it("applies a substitute and searches with the substitute name", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ShoppingScreen />);
    await user.click(within(await row("버터")).getByRole("button", { name: "버터 대체 재료 보기" }));
    const dialog = screen.getByRole("dialog", { name: "대체 관리" });
    await user.click(await within(dialog).findByRole("radio", { name: /식용유/ }));
    await user.click(within(dialog).getByRole("button", { name: "이 메뉴에 적용" }));
    const oil = await row("식용유");
    expect(within(oil).getByRole("link", { name: /쿠팡/ })).toHaveAttribute("href", "https://www.coupang.com/np/search?q=%EC%8B%9D%EC%9A%A9%EC%9C%A0");
  });

  it("requires confirmation before applying an uncertain substitute", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ShoppingScreen />);
    await user.click(within(await row("생크림")).getByRole("button", { name: "생크림 대체 재료 보기" }));
    const dialog = screen.getByRole("dialog", { name: "대체 관리" });
    await user.click(await within(dialog).findByRole("radio", { name: /무가당 두유/ }));
    const apply = within(dialog).getByRole("button", { name: "이 메뉴에 적용" });
    expect(apply).toBeDisabled();
    await user.click(within(dialog).getByRole("checkbox", { name: /직접 확인하고 준비할게요/ }));
    expect(apply).toBeEnabled();
  });

  it("shows the empty state with the calendar link and a wider range", async () => {
    resetDb(createSeed({ empty: true }));
    const user = userEvent.setup();
    renderWithProviders(<ShoppingScreen />);
    expect(await screen.findByText("다가오는 식단이 없어요")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "캘린더에서 레시피 추가" })).toHaveAttribute("href", "/meals");
    await user.click(screen.getByRole("button", { name: "다음 14일로 넓혀 보기" }));
    expect(screen.getByRole("button", { name: "다음 14일" })).toHaveAttribute("aria-pressed", "true");
  });

  it("rolls back a check that failed to save", async () => {
    const user = userEvent.setup();
    server.use(
      http.patch(`${API_BASE_URL}/shopping-lists/items/:id`, () => HttpResponse.json({ code: "server_error", message: "저장 실패" }, { status: 500 })),
    );
    renderWithProviders(<ShoppingScreen />);
    const checkbox = within(await row("버터")).getByRole("checkbox");
    await user.click(checkbox);
    expect(await screen.findByRole("alert")).toHaveTextContent("체크를 저장하지 못했어요");
    expect(checkbox).not.toBeChecked();
  });
});

describe("rangeQuery", () => {
  it("sends nothing for 7 days, to=next-meal, and today…+13 for 14 days", () => {
    expect(rangeQuery("7d")).toEqual({});
    expect(rangeQuery("next-meal")).toEqual({ to: "next-meal" });
    expect(rangeQuery("14d", "2026-12-22")).toEqual({ from: "2026-12-22", to: "2027-01-04" });
  });
});
