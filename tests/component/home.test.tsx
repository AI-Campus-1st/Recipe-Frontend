import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { HomeScreen } from "@/features/home/HomeScreen";
import { API_BASE_URL } from "@/lib/api/client";
import { createSeed, DEMO_ACCOUNT, resetDb } from "@/mocks/db";
import { server } from "@/mocks/server";
import { createCookingLog } from "@/mocks/service";
import { renderWithProviders } from "../test-utils";
import { signOutForTest } from "../auth-helpers";

describe("HomeScreen (UI-003)", () => {
  it("shows the latest cooking log in the hero and the overlapping link card to the AI register screen", async () => {
    createCookingLog("r-doenjang", DEMO_ACCOUNT.id, { rating: 4, memo: "두부 더 넣기" });
    renderWithProviders(<HomeScreen />);
    const hero = await screen.findByRole("region", { name: "요리 기록" });
    expect(await within(hero).findByRole("link", { name: "된장찌개 상세 보기" })).toHaveAttribute("href", "/recipes/r-doenjang");
    expect(within(hero).getByText("“두부 더 넣기”")).toBeInTheDocument();
    expect(within(hero).getByRole("img", { name: "별점 4점" })).toBeInTheDocument();
    expect(within(hero).getByRole("link", { name: /전체/ })).toHaveAttribute("href", "/recipes?view=logs");
    const card = screen.getByRole("region", { name: "링크로 레시피 만들기" });
    expect(within(card).getByRole("link", { name: "AI 등록" })).toHaveAttribute("href", "/recipes/new");
  });

  it("invites the first record when a signed-in user has none", async () => {
    resetDb({ ...createSeed(), logs: [] });
    renderWithProviders(<HomeScreen />);
    const hero = await screen.findByRole("region", { name: "요리 기록" });
    expect(await within(hero).findByText("아직 요리 기록이 없어요")).toBeInTheDocument();
    expect(within(hero).getByRole("link", { name: "레시피 고르고 첫 기록 남기기" })).toHaveAttribute("href", "/explore");
    expect(screen.getByRole("link", { name: "AI 등록" })).toHaveAttribute("href", "/recipes/new");
  });

  it("keeps a very long dish name in the hero (clamped, full name in the link name)", async () => {
    const title = "백종원의 초간단 김치볶음밥 황금 레시피 모음 영상 풀버전 이렇게 만들면 실패 없어요";
    server.use(
      http.get(`${API_BASE_URL}/cooking-logs`, () =>
        HttpResponse.json([
          {
            id: "log-long",
            mealDate: "2026-12-20",
            completedAt: "2026-12-20T10:00:00.000Z",
            rating: null,
            memo: null,
            recipe: { id: "r-kimchi-rice", title, imageUrl: null, cookMinutes: 20, grade: "S" },
          },
        ]),
      ),
    );
    renderWithProviders(<HomeScreen />);
    const link = await screen.findByRole("link", { name: `${title} 상세 보기` });
    expect(link.querySelector("p")).toHaveClass("line-clamp-2");
  });

  it("shows guests a non-personal hero and the public sections without private calls", async () => {
    signOutForTest();
    renderWithProviders(<HomeScreen />);
    const hero = await screen.findByRole("region", { name: "요리 기록" });
    expect(within(hero).getByRole("link", { name: "로그인" })).toBeInTheDocument();
    expect(within(hero).getByRole("link", { name: "레시피 둘러보기" })).toHaveAttribute("href", "/explore");
    expect(within(hero).queryByText("최근 요리 기록")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "AI 등록" })).toHaveAttribute("href", "/recipes/new");
    expect(await screen.findByRole("region", { name: "오늘의 추천" })).toBeInTheDocument();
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
