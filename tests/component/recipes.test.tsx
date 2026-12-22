import { QueryClientProvider } from "@tanstack/react-query";
import { AuthPrompts } from "@/features/auth/AuthPrompts";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { RecipePickerModal } from "@/features/meal-plans/RecipePickerModal";
import { NewRecipeScreen } from "@/features/recipes/NewRecipeScreen";
import { RecipeDetailScreen } from "@/features/recipes/RecipeDetailScreen";
import { RecipesScreen } from "@/features/recipes/RecipesScreen";
import { followNavigation, notifyLocation, routerMock } from "../router-mock";
import { API_BASE_URL } from "@/lib/api/client";
import { server } from "@/mocks/server";
import { DEMO_ACCOUNT } from "@/mocks/db";
import { createRecipe, getRecipe, getTodayMeal } from "@/mocks/service";
import { ToastProvider } from "@/components/Toast";
import { createQueryClient } from "@/app/providers";
import { queryKeys } from "@/lib/api/queryKeys";
import { renderWithProviders } from "../test-utils";
import { signInAsDemo, signOutForTest } from "../auth-helpers";
import { locationMock } from "../router-mock";

describe("NewRecipeScreen (RECIPE-009)", () => {
  const urlInput = () => screen.getByLabelText(/레시피 링크/);

  it("validates the URL on submit", async () => {
    const user = userEvent.setup();
    renderWithProviders(<NewRecipeScreen />);
    await user.type(urlInput(), "ftp://example.com");
    await user.click(screen.getByRole("button", { name: "AI로 등록하기" }));
    expect(screen.getByText("http 또는 https로 시작하는 URL을 입력해 주세요.")).toBeInTheDocument();
  });

  it("registers the link and moves on to 내 레시피 with the new recipe highlighted", async () => {
    const user = userEvent.setup();
    renderWithProviders(<NewRecipeScreen />);
    await user.type(urlInput(), "https://www.10000recipe.com/recipe/7000001");
    await user.click(screen.getByRole("button", { name: "AI로 등록하기" }));
    await waitFor(() => expect(routerMock.push).toHaveBeenCalledWith(expect.stringMatching(/^\/recipes\?highlight=r-\d+$/)));
    expect(await screen.findByText(/AI가 레시피를 분석하고 있어요/)).toBeInTheDocument();
  });

  it("points to the existing recipe for duplicate sources, without saving a copy", async () => {
    const user = userEvent.setup();
    renderWithProviders(<NewRecipeScreen />);
    await user.type(urlInput(), "https://youtu.be/jeyuk001?si=share");
    await user.click(screen.getByRole("button", { name: "AI로 등록하기" }));
    expect(await screen.findByText(/이미 저장된 레시피예요:/)).toHaveTextContent("제육볶음");
    expect(screen.getByRole("button", { name: "기존 레시피 보기" })).toBeInTheDocument();
    expect(routerMock.push).not.toHaveBeenCalled();
  });

  it("keeps the input when the request fails", async () => {
    const user = userEvent.setup();
    server.use(http.post(`${API_BASE_URL}/recipes/import`, () => HttpResponse.json({ code: "server_error", message: "서버 오류" }, { status: 500 })));
    renderWithProviders(<NewRecipeScreen />);
    await user.type(urlInput(), "https://blog.naver.com/a/1");
    await user.click(screen.getByRole("button", { name: "AI로 등록하기" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("레시피를 등록하지 못했어요.");
    expect(urlInput()).toHaveValue("https://blog.naver.com/a/1");
  });

  it("names the supported sources and offers manual input as the second path", () => {
    renderWithProviders(<NewRecipeScreen />);
    expect(screen.getByText("유튜브 · 만개의 레시피 · 인스타그램 지원")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "직접 입력하기" })).toBeInTheDocument();
  });

  it("pastes the link from the clipboard when the browser allows reading it", async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { readText: () => Promise.resolve("  https://youtu.be/abc123  ") },
    });
    renderWithProviders(<NewRecipeScreen />);
    await user.click(await screen.findByRole("button", { name: "클립보드에서 붙여넣기" }));
    expect(urlInput()).toHaveValue("https://youtu.be/abc123");
  });

  it("lets a guest type the link first, asks for login on submit and still has the link afterwards", async () => {
    const user = userEvent.setup();
    signOutForTest();
    window.history.pushState({}, "", "/recipes/new");
    locationMock.pathname = "/recipes/new";
    const first = renderWithProviders(
      <>
        <NewRecipeScreen />
        <AuthPrompts />
      </>,
    );
    await user.type(urlInput(), "https://www.10000recipe.com/recipe/7000002");
    await user.click(screen.getByRole("button", { name: "AI로 등록하기" }));
    const sheet = await screen.findByRole("dialog", { name: "로그인이 필요해요" });
    expect(within(sheet).getByRole("link", { name: "로그인" })).toHaveAttribute("href", "/login?next=%2Frecipes%2Fnew&reason=add-recipe");
    expect(routerMock.push).not.toHaveBeenCalled();

    first.unmount();
    signInAsDemo();
    renderWithProviders(<NewRecipeScreen />);
    await waitFor(() => expect(urlInput()).toHaveValue("https://www.10000recipe.com/recipe/7000002"));
  });
});

describe("RecipeDetailScreen", () => {
  it("shows the saved recipe with base servings and the viewer's own records", async () => {
    renderWithProviders(<RecipeDetailScreen recipeId="r-jeyuk" />);
    expect(await screen.findByRole("heading", { level: 2, name: "제육볶음" })).toBeInTheDocument();
    expect(screen.getByText("기준 2인분")).toBeInTheDocument();
    expect(screen.getByText("돼지고기에 양념을 넣고 10분간 재운다.")).toBeInTheDocument();
    expect(screen.getByText("고추장을 조금 줄이면 더 좋을 듯")).toBeInTheDocument();
    expect(screen.getByText("400g")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "내 요리 기록" })).toBeInTheDocument();
    expect(screen.getByText("(요약·참고용)")).toBeInTheDocument();
  });

  it("offers 요리 완료 · 기록하기 and the original video in the bottom bar", async () => {
    renderWithProviders(<RecipeDetailScreen recipeId="r-jeyuk" />);
    await screen.findByRole("heading", { level: 2, name: "제육볶음" });
    expect(screen.getByRole("button", { name: "요리 완료 · 기록하기" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /원본 영상 보기/ })).toHaveAttribute("href", "https://www.youtube.com/watch?v=jeyuk001");
    expect(screen.queryByRole("button", { name: "조리했어요" })).not.toBeInTheDocument();
  });

  it("labels a recipe page 원본 보기 and hides the button when there is no source URL", async () => {
    const page = createRecipe({ title: "블로그 레시피", sourceUrl: "https://blog.naver.com/a/1", ingredients: [{ name: "물" }] }, DEMO_ACCOUNT.id);
    const own = createRecipe({ title: "내 손맛", ingredients: [{ name: "물" }] }, DEMO_ACCOUNT.id);
    const view = renderWithProviders(<RecipeDetailScreen recipeId={page.id} />);
    expect(await screen.findByRole("link", { name: /원본 보기/ })).toHaveAttribute("href", "https://blog.naver.com/a/1");
    view.unmount();
    renderWithProviders(<RecipeDetailScreen recipeId={own.id} />);
    await screen.findByRole("heading", { level: 2, name: "내 손맛" });
    expect(screen.queryByRole("link", { name: /원본/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "요리 완료 · 기록하기" })).toBeInTheDocument();
  });

  it("saves a cooking record with day, rating and memo and lists it on someone else's recipe", async () => {
    const user = userEvent.setup();
    renderWithProviders(<RecipeDetailScreen recipeId="r-c-japchae" />);
    await screen.findByRole("heading", { level: 2, name: "잡채" });
    expect(screen.queryByRole("heading", { name: "내 요리 기록" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "요리 완료 · 기록하기" }));
    const sheet = await screen.findByRole("dialog", { name: "요리 기록 남기기" });
    await user.click(within(sheet).getByRole("radio", { name: "4점" }));
    await user.type(within(sheet).getByLabelText(/메모/), "당면을 조금 덜 삶기");
    await user.click(within(sheet).getByRole("button", { name: "기록 저장" }));
    expect(await screen.findByText("요리 기록을 남겼어요.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const logs = await screen.findByRole("region", { name: "내 요리 기록" });
    expect(within(logs).getByText("당면을 조금 덜 삶기")).toBeInTheDocument();
    expect(screen.getByText("요리해 봤어요")).toBeInTheDocument();
  });

  it("saves just 요리 완료 without rating or memo, and the same day can be recorded twice", async () => {
    const user = userEvent.setup();
    renderWithProviders(<RecipeDetailScreen recipeId="r-c-japchae" />);
    await screen.findByRole("heading", { level: 2, name: "잡채" });
    for (let i = 0; i < 2; i++) {
      await user.click(screen.getByRole("button", { name: "요리 완료 · 기록하기" }));
      const sheet = await screen.findByRole("dialog", { name: "요리 기록 남기기" });
      await user.click(within(sheet).getByRole("button", { name: "기록 저장" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    }
    const logs = await screen.findByRole("region", { name: "내 요리 기록" });
    await waitFor(() => expect(within(logs).getAllByText("요리 완료")).toHaveLength(2));
  });

  it("shows the server's field errors in the sheet and keeps it open", async () => {
    const user = userEvent.setup();
    renderWithProviders(<RecipeDetailScreen recipeId="r-c-japchae" />);
    await screen.findByRole("heading", { level: 2, name: "잡채" });
    await user.click(screen.getByRole("button", { name: "요리 완료 · 기록하기" }));
    const sheet = await screen.findByRole("dialog", { name: "요리 기록 남기기" });
    await user.type(within(sheet).getByLabelText(/메모/), "별점 없이 메모만");
    await user.click(within(sheet).getByRole("button", { name: "기록 저장" }));
    expect(await within(sheet).findByText("메모는 별점과 함께 남길 수 있어요.", { selector: "[role=alert]" })).toBeInTheDocument();
    expect(within(sheet).getByLabelText(/메모/)).toHaveAttribute("aria-invalid", "true");

    // A future day is refused by the server too (the date input's max only guides).
    const day = within(sheet).getByLabelText(/요리한 날/);
    fireEvent.change(day, { target: { value: "2999-01-01" } });
    await user.click(within(sheet).getByRole("radio", { name: "3점" }));
    await user.click(within(sheet).getByRole("button", { name: "기록 저장" }));
    expect(await within(sheet).findByText("오늘 이후 날짜는 선택할 수 없어요.")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "요리 기록 남기기" })).toBeInTheDocument();
  });

  it("sends a guest to the login sheet for 기록하기 but lets them open the original", async () => {
    const user = userEvent.setup();
    signOutForTest();
    locationMock.pathname = "/recipes/r-c-japchae";
    window.history.pushState({}, "", "/recipes/r-c-japchae");
    renderWithProviders(
      <>
        <RecipeDetailScreen recipeId="r-c-japchae" />
        <AuthPrompts />
      </>,
    );
    await screen.findByRole("heading", { level: 2, name: "잡채" });
    expect(screen.getByRole("link", { name: /원본/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "요리 완료 · 기록하기" }));
    expect(await screen.findByRole("link", { name: "로그인" })).toHaveAttribute("href", "/login?next=%2Frecipes%2Fr-c-japchae&reason=cook");
  });

  it("shows an error for an unknown recipe", async () => {
    renderWithProviders(<RecipeDetailScreen recipeId="nope" />);
    expect(await screen.findByText("레시피을(를) 찾을 수 없습니다.")).toBeInTheDocument();
  });

  it("requests the side dishes together with the detail, not after it", async () => {
    const order: string[] = [];
    let releaseDetail: () => void = () => {};
    const detailGate = new Promise<void>((resolve) => (releaseDetail = resolve));
    server.use(
      http.get(`${API_BASE_URL}/recipes/r-jeyuk`, async () => {
        order.push("detail");
        await detailGate; // still pending while side-dishes is requested
        return HttpResponse.json(getRecipe("r-jeyuk", DEMO_ACCOUNT.id));
      }),
      http.get(`${API_BASE_URL}/recipes/r-jeyuk/side-dishes`, () => {
        order.push("side-dishes");
        return HttpResponse.json([]);
      }),
    );
    renderWithProviders(<RecipeDetailScreen recipeId="r-jeyuk" />);
    expect(screen.getByRole("status", { name: "레시피를 불러오는 중" })).toBeInTheDocument();
    await waitFor(() => expect(order).toEqual(["detail", "side-dishes"]));
    releaseDetail();
    expect(await screen.findByRole("heading", { level: 2, name: "제육볶음" })).toBeInTheDocument();
  });

  it("fills the skeleton with the list's summary while the detail loads", async () => {
    const queryClient = createQueryClient();
    const listed = { ...getRecipe("r-jeyuk", DEMO_ACCOUNT.id), title: "목록의 제육볶음" };
    queryClient.setQueryData(queryKeys.recipes({ limit: 20 }), { pages: [[listed]], pageParams: [0] });
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.get(`${API_BASE_URL}/recipes/r-jeyuk`, async () => {
        await gate;
        return HttpResponse.json(getRecipe("r-jeyuk", DEMO_ACCOUNT.id));
      }),
    );
    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <RecipeDetailScreen recipeId="r-jeyuk" />
        </ToastProvider>
      </QueryClientProvider>,
    );
    expect(screen.getByRole("heading", { level: 2, name: "목록의 제육볶음" })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "레시피를 불러오는 중" })).toBeInTheDocument();
    expect(screen.queryByText("조리 순서")).not.toBeInTheDocument();
    release();
    expect(await screen.findByRole("heading", { level: 2, name: "제육볶음" })).toBeInTheDocument();
    expect(screen.getByText("조리 순서")).toBeInTheDocument();
  });

  it("lists linked side dishes linking to their detail", async () => {
    renderWithProviders(<RecipeDetailScreen recipeId="r-jeyuk" />);
    const section = await screen.findByRole("region", { name: "곁들임 레시피" });
    expect(await within(section).findByRole("link", { name: /시금치나물/ })).toHaveAttribute("href", "/recipes/r-spinach");
    expect(within(section).getByRole("link", { name: /계란말이/ })).toHaveAttribute("href", "/recipes/r-egg-roll");
  });

  it("links and unlinks side dishes from the modal with search", async () => {
    const user = userEvent.setup();
    renderWithProviders(<RecipeDetailScreen recipeId="r-jeyuk" />);
    const section = await screen.findByRole("region", { name: "곁들임 레시피" });
    await within(section).findByRole("link", { name: /시금치나물/ });
    await user.click(within(section).getByRole("button", { name: "곁들임 레시피 연결" }));

    const dialog = await screen.findByRole("dialog", { name: "곁들임 레시피 연결" });
    expect(await within(dialog).findByRole("checkbox", { name: /시금치나물/ })).toBeChecked();
    expect(within(dialog).queryByRole("checkbox", { name: /제육볶음/ })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("checkbox", { name: /시금치나물/ }));
    await user.type(within(dialog).getByLabelText(/레시피 검색/), "오이");
    expect(within(dialog).queryByRole("checkbox", { name: /계란말이/ })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("checkbox", { name: /오이무침/ }));
    await user.click(within(dialog).getByRole("button", { name: "연결" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await within(section).findByRole("link", { name: /오이무침/ })).toBeInTheDocument();
    expect(within(section).queryByRole("link", { name: /시금치나물/ })).not.toBeInTheDocument();
    expect(within(section).getByRole("link", { name: /계란말이/ })).toBeInTheDocument();
  });

  it("selects an AI-recommended side dish", async () => {
    const user = userEvent.setup();
    renderWithProviders(<RecipeDetailScreen recipeId="r-cream-pasta" />);
    const section = await screen.findByRole("region", { name: "곁들임 레시피" });
    expect(await within(section).findByText("연결된 곁들임 레시피가 없어요.")).toBeInTheDocument();
    await user.click(within(section).getByRole("button", { name: "곁들임 레시피 연결" }));

    const dialog = await screen.findByRole("dialog", { name: "곁들임 레시피 연결" });
    await user.click(within(dialog).getByRole("button", { name: "추천받기" }));
    const ai = within(dialog).getByRole("region", { name: "AI 곁들임 추천" });
    const [first] = await within(ai).findAllByRole("checkbox");
    await user.click(first);
    expect(first).toBeChecked();
    await user.click(within(dialog).getByRole("button", { name: "연결" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await within(section).findAllByRole("link")).toHaveLength(1);
  });
});

describe("RecipeDetailScreen stats and reactions (RECIPE-005)", () => {
  const statsOf = () => within(screen.getByRole("list", { name: "레시피 집계" }));

  it("shows the grade and the three counts separately", async () => {
    renderWithProviders(<RecipeDetailScreen recipeId="r-c-bibimbap" />);
    expect(await screen.findByRole("heading", { level: 2, name: "비빔밥" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "등급 A (점수 72.2)" })).toHaveTextContent("등급 A");
    expect(statsOf().getByLabelText("추천 280개")).toBeInTheDocument();
    expect(statsOf().getByLabelText("요리 300회")).toBeInTheDocument();
    expect(screen.getByText("작성자 cook_kim")).toBeInTheDocument();
  });

  it("records one view for another user's recipe, and none for the owner's", async () => {
    renderWithProviders(<RecipeDetailScreen recipeId="r-c-bibimbap" />);
    await waitFor(() => expect(statsOf().getByLabelText("조회 501회")).toBeInTheDocument());
    renderWithProviders(<RecipeDetailScreen recipeId="r-jeyuk" />);
    await screen.findByRole("heading", { level: 2, name: "제육볶음" });
    expect(screen.getAllByLabelText("조회 410회")).toHaveLength(1);
  });

  it("toggles like with counts that follow and survive a refetch; cooked is read-only", async () => {
    const user = userEvent.setup();
    const { queryClient } = renderWithProviders(<RecipeDetailScreen recipeId="r-c-japchae" />);
    await screen.findByRole("heading", { level: 2, name: "잡채" });
    await user.click(screen.getByRole("button", { name: "추천하기" }));
    expect(await screen.findByRole("button", { name: "추천함" })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(statsOf().getByLabelText("추천 41개")).toBeInTheDocument());

    expect(screen.queryByRole("button", { name: /조리했어요|조리함/ })).not.toBeInTheDocument();
    expect(statsOf().getByLabelText("요리 60회")).toBeInTheDocument();

    await queryClient.invalidateQueries();
    await waitFor(() => expect(statsOf().getByLabelText("추천 41개")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "추천함" }));
    await waitFor(() => expect(statsOf().getByLabelText("추천 40개")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "추천하기" })).toHaveAttribute("aria-pressed", "false");
  });

  it("rolls the like back and says so when the request fails", async () => {
    const user = userEvent.setup();
    server.use(http.put(`${API_BASE_URL}/recipes/:id/like`, () => HttpResponse.json({ code: "server_error", message: "서버 오류" }, { status: 500 })));
    renderWithProviders(<RecipeDetailScreen recipeId="r-c-japchae" />);
    await screen.findByRole("heading", { level: 2, name: "잡채" });
    await user.click(screen.getByRole("button", { name: "추천하기" }));
    expect(await screen.findByText(/추천하지 못했어요/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "추천하기" })).toHaveAttribute("aria-pressed", "false");
    expect(statsOf().getByLabelText("추천 40개")).toBeInTheDocument();
  });

  it("disables recommending the owner's own recipe", async () => {
    renderWithProviders(<RecipeDetailScreen recipeId="r-jeyuk" />);
    await screen.findByRole("heading", { level: 2, name: "제육볶음" });
    expect(screen.getByRole("button", { name: "추천하기" })).toBeDisabled();
    expect(screen.getByText("내가 올린 레시피는 추천할 수 없어요.")).toBeInTheDocument();
  });

  it("sends a guest to the login sheet with next when they press like", async () => {
    const user = userEvent.setup();
    signOutForTest();
    locationMock.pathname = "/recipes/r-c-japchae";
    window.history.pushState({}, "", "/recipes/r-c-japchae");
    renderWithProviders(
      <>
        <RecipeDetailScreen recipeId="r-c-japchae" />
        <AuthPrompts />
      </>,
    );
    await screen.findByRole("heading", { level: 2, name: "잡채" });
    expect(statsOf().getByLabelText("추천 40개")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "추천하기" }));
    expect(await screen.findByRole("link", { name: "로그인" })).toHaveAttribute("href", "/login?next=%2Frecipes%2Fr-c-japchae&reason=like");
    expect(routerMock.push).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "곁들임 레시피 연결" })).not.toBeInTheDocument();
  });

  it("hides the side dish link button on another user's recipe", async () => {
    renderWithProviders(<RecipeDetailScreen recipeId="r-c-japchae" />);
    await screen.findByRole("region", { name: "곁들임 레시피" });
    expect(screen.queryByRole("button", { name: "곁들임 레시피 연결" })).not.toBeInTheDocument();
  });
});

describe("meal recipe picker (RECIPE-006)", () => {
  it("asks the server for the user's own recipes only", async () => {
    renderWithProviders(<RecipePickerModal open onClose={() => {}} title="주 레시피 선택" selectedIds={[]} onSelect={() => {}} />);
    expect(await screen.findByRole("button", { name: /제육볶음/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /잡채/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /비빔밥/ })).not.toBeInTheDocument();
  });
});

describe("RecipesScreen grade order, search and paging (RECIPE-006, RECIPE-008)", () => {
  // The filters live in the URL, so push and replace have to move the mocked location.
  beforeEach(followNavigation);
  // Recipe cards only: the count rows inside them are list items too.
  const cards = () => screen.getAllByRole("listitem").filter((li) => li.id.startsWith("recipe-"));
  const titles = () => cards().map((li) => li.getAttribute("aria-label"));

  it("orders by grade by default and switches with the quick chips and the filter sheet", async () => {
    const user = userEvent.setup();
    renderWithProviders(<RecipesScreen />);
    await screen.findByRole("listitem", { name: "김치볶음밥" });
    expect(titles().slice(0, 3)).toEqual(["김치볶음밥", "비빔밥", "제육볶음"]);
    expect(screen.getByRole("button", { name: "인기" })).toHaveAttribute("aria-pressed", "true");
    // 탐색 has no sort dropdown and no scope chips: the quick chips sort.
    expect(screen.queryByRole("combobox", { name: "정렬" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "내 레시피" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "많이 만든" }));
    expect(routerMock.push).toHaveBeenLastCalledWith("/?sort=cooks");
    await waitFor(() => expect(titles().slice(0, 3)).toEqual(["비빔밥", "제육볶음", "김치찌개"]));
    expect(screen.getByRole("button", { name: "많이 만든" })).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "필터, 1개 적용" }));
    const sheet = await screen.findByRole("dialog", { name: "필터" });
    await user.click(within(sheet).getByRole("button", { name: "조회순" }));
    await user.click(within(sheet).getByRole("button", { name: "레시피 보기" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "필터, 1개 적용" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "많이 만든" })).toHaveAttribute("aria-pressed", "false");

    await user.click(screen.getByRole("button", { name: "최신" }));
    // The two newest seeded recipes share a timestamp; the server breaks the tie by id.
    await waitFor(() => expect(["어묵볶음", "이름 미확인 레시피"]).toContain(titles()[0]));
  });

  it("has a back button to 홈 on 탐색 and none on 내 레시피 (a tab root)", async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithProviders(<RecipesScreen />);
    await screen.findByRole("listitem", { name: "김치볶음밥" });
    await user.click(screen.getByRole("button", { name: "뒤로 가기" }));
    expect(routerMock.push).toHaveBeenLastCalledWith("/");
    unmount();
    renderWithProviders(<RecipesScreen mine />);
    await screen.findByRole("banner");
    expect(screen.queryByRole("button", { name: "뒤로 가기" })).not.toBeInTheDocument();
  });

  it("keeps the choices in the URL, follows back and resets from the sheet", async () => {
    const user = userEvent.setup();
    locationMock.pathname = "/explore";
    locationMock.search = "?sort=likes&category=main";
    renderWithProviders(<RecipesScreen />);
    await screen.findByRole("listitem", { name: "비빔밥" });
    expect(screen.getByRole("button", { name: "메인" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "필터, 2개 적용" }));
    const sheet = await screen.findByRole("dialog", { name: "필터" });
    expect(within(sheet).getByRole("button", { name: "추천순" })).toHaveAttribute("aria-pressed", "true");
    await user.click(within(sheet).getByRole("button", { name: "초기화" }));
    await user.click(within(sheet).getByRole("button", { name: "레시피 보기" }));
    expect(routerMock.push).toHaveBeenLastCalledWith("/explore");
    await waitFor(() => expect(screen.getByRole("button", { name: "필터" })).toBeInTheDocument());

    // The browser's back button changes the URL under the screen: the chips follow.
    act(() => {
      locationMock.search = "?category=soup";
      notifyLocation();
    });
    expect(screen.getByRole("button", { name: "국" })).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByRole("listitem", { name: "된장찌개" })).toBeInTheDocument();
  });

  it("finds 김치 볶음밥 with 김치볶음밥 on the server and pages with 더 보기", async () => {
    const user = userEvent.setup();
    // 18 seeded + 5 more recipes: one full page (20) and a second one.
    for (let i = 1; i <= 5; i++) createRecipe({ title: `추가 레시피 ${i}`, ingredients: [{ name: "물" }] }, DEMO_ACCOUNT.id);
    renderWithProviders(<RecipesScreen />);
    await screen.findByRole("listitem", { name: "김치볶음밥" });
    expect(titles()).toHaveLength(20);
    await user.click(screen.getByRole("button", { name: "더 보기" }));
    await waitFor(() => expect(titles().length).toBeGreaterThan(20));
    expect(screen.queryByRole("button", { name: "더 보기" })).not.toBeInTheDocument();

    await user.type(screen.getByRole("searchbox", { name: "레시피 이름 검색" }), "김치 볶음밥");
    await waitFor(() => expect(titles()).toEqual(["김치볶음밥"]));
    expect(routerMock.replace).toHaveBeenLastCalledWith(expect.stringContaining("q="));
  });

  it("limits 내 레시피 to the user's own recipes, with a sort dropdown instead of chips", async () => {
    const user = userEvent.setup();
    renderWithProviders(<RecipesScreen mine />);
    await screen.findByRole("listitem", { name: "제육볶음" });
    expect(screen.queryByRole("listitem", { name: "잡채" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "빠른 선택" })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByRole("combobox", { name: "정렬" }), "최신순");
    expect(routerMock.push).toHaveBeenLastCalledWith("/?sort=newest");
    await waitFor(() => expect(["어묵볶음", "이름 미확인 레시피"]).toContain(titles()[0]));
  });

  it("pins what needs review or failed above the saved recipes", async () => {
    renderWithProviders(<RecipesScreen mine />);
    const heading = await screen.findByRole("heading", { name: "검토 필요 2건" });
    const attention = heading.closest("section")!;
    expect(within(attention).getByRole("listitem", { name: "어묵볶음" })).toBeInTheDocument();
    expect(within(attention).getByRole("button", { name: "검토하고 저장하기" })).toBeInTheDocument();
    expect(within(attention).getByRole("listitem", { name: "이름 미확인 레시피" })).toHaveTextContent("수집 실패");
    // Pinned items come before the saved ones in document order.
    expect(titles().indexOf("어묵볶음")).toBeLessThan(titles().indexOf("제육볶음"));
  });

  it("shows a progress card for a recipe the AI is still collecting", async () => {
    // The mock finishes imports at once in tests, so the collecting state is served directly.
    const collecting = { ...getRecipe("r-jeyuk", DEMO_ACCOUNT.id), id: "r-new", status: "importing", title: null, sourceUrl: "https://www.youtube.com/watch?v=abc" };
    server.use(http.get(`${API_BASE_URL}/recipes`, () => HttpResponse.json([collecting])));
    renderWithProviders(<RecipesScreen mine />);
    const list = await screen.findByRole("list", { name: "분석 중인 레시피" });
    expect(within(list).getByText(/AI가 분석 중이에요/)).toBeInTheDocument();
    expect(within(list).getByRole("progressbar")).toBeInTheDocument();
  });

  it("narrows 내 레시피 by status from the filter sheet", async () => {
    const user = userEvent.setup();
    renderWithProviders(<RecipesScreen mine />);
    await screen.findByRole("listitem", { name: "제육볶음" });
    await user.click(screen.getByRole("button", { name: "필터" }));
    const sheet = await screen.findByRole("dialog", { name: "필터" });
    await user.click(within(sheet).getByRole("button", { name: "수집 실패" }));
    await user.click(within(sheet).getByRole("button", { name: "레시피 보기" }));
    await waitFor(() => expect(screen.queryByRole("listitem", { name: "제육볶음" })).not.toBeInTheDocument());
    expect(screen.getByRole("listitem", { name: "이름 미확인 레시피" })).toBeInTheDocument();
    expect(screen.queryByRole("listitem", { name: "어묵볶음" })).not.toBeInTheDocument();
  });

  it("lets guests sort and filter the public list from the sheet", async () => {
    const user = userEvent.setup();
    signOutForTest();
    renderWithProviders(<RecipesScreen />);
    await screen.findByRole("listitem", { name: "김치볶음밥" });
    await user.click(screen.getByRole("button", { name: "필터" }));
    const sheet = await screen.findByRole("dialog", { name: "필터" });
    expect(within(sheet).queryByText("상태")).not.toBeInTheDocument();
    await user.click(within(sheet).getByRole("button", { name: "추천순" }));
    await user.click(within(sheet).getByRole("button", { name: "레시피 보기" }));
    await waitFor(() => expect(titles()[0]).toBe("비빔밥"));
  });
});

describe("RecipesScreen", () => {
  beforeEach(followNavigation);

  it("shows grade, counts and the owner on each saved recipe", async () => {
    renderWithProviders(<RecipesScreen />);
    const mine = await screen.findByRole("listitem", { name: "제육볶음" });
    expect(within(mine).getByRole("img", { name: "등급 A (점수 72.2)" })).toBeInTheDocument();
    expect(within(mine).getByLabelText("조회 410회")).toBeInTheDocument();
    expect(within(mine).getByLabelText("추천 220개")).toBeInTheDocument();
    expect(within(mine).getByLabelText("요리 200회")).toBeInTheDocument();
    const theirs = screen.getByRole("listitem", { name: "잡채" });
    expect(within(theirs).getByText("작성자 cook_kim")).toBeInTheDocument();
    expect(within(screen.getByRole("listitem", { name: "참치마요 덮밥" })).getByRole("img", { name: "등급 집계 중" })).toBeInTheDocument();
  });

  it("offers delete, retry and revision buttons on the user's own recipes only", async () => {
    renderWithProviders(<RecipesScreen />);
    expect(within(await screen.findByRole("listitem", { name: "제육볶음" })).getByRole("button", { name: "제육볶음 삭제" })).toBeInTheDocument();
    const theirs = screen.getByRole("listitem", { name: "잡채" });
    expect(within(theirs).queryByRole("button", { name: "잡채 삭제" })).not.toBeInTheDocument();
    expect(within(theirs).queryByRole("button", { name: /검토하고 저장하기|재시도|수정 요청/ })).not.toBeInTheDocument();
    expect(within(screen.getByRole("listitem", { name: "어묵볶음" })).getByRole("button", { name: "검토하고 저장하기" })).toBeInTheDocument();
  });

  it("shows guests the numbers but no change buttons", async () => {
    signOutForTest();
    renderWithProviders(<RecipesScreen />);
    const item = await screen.findByRole("listitem", { name: "제육볶음" });
    expect(within(item).getByLabelText("조회 410회")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /삭제$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("listitem", { name: "어묵볶음" })).not.toBeInTheDocument();
  });

  it("lists recipes with status badges and filters by category", async () => {
    const user = userEvent.setup();
    renderWithProviders(<RecipesScreen />);
    const review = await screen.findByRole("listitem", { name: "어묵볶음" });
    expect(within(review).getByText("확인 필요")).toBeInTheDocument();
    expect(screen.getByRole("listitem", { name: "이름 미확인 레시피" })).toHaveTextContent("수집 실패");

    await user.click(screen.getByRole("button", { name: "국" }));
    expect(await screen.findByRole("listitem", { name: "된장찌개" })).toBeInTheDocument();
    expect(screen.queryByRole("listitem", { name: "제육볶음" })).not.toBeInTheDocument();
  });

  it("filters the list by recipe name together with the category", async () => {
    const user = userEvent.setup();
    renderWithProviders(<RecipesScreen />);
    await screen.findByRole("listitem", { name: "된장찌개" });
    const search = screen.getByRole("searchbox", { name: "레시피 이름 검색" });

    await user.type(search, "볶음");
    // The search is debounced, so the old list stays until the server answers.
    await waitFor(() => expect(screen.queryByRole("listitem", { name: "된장찌개" })).not.toBeInTheDocument());
    expect(await screen.findByRole("listitem", { name: "제육볶음" })).toBeInTheDocument();
    expect(screen.getByRole("listitem", { name: "어묵볶음" })).toBeInTheDocument();

    // 반찬 is not a quick chip: it comes from the filter sheet.
    await user.click(screen.getByRole("button", { name: /^필터/ }));
    const sheet = await screen.findByRole("dialog", { name: "필터" });
    await user.click(within(sheet).getByRole("button", { name: "반찬" }));
    await user.click(within(sheet).getByRole("button", { name: "레시피 보기" }));
    expect(await screen.findByRole("listitem", { name: "어묵볶음" })).toBeInTheDocument();
    expect(screen.queryByRole("listitem", { name: "제육볶음" })).not.toBeInTheDocument();
    expect(search).toHaveValue("볶음");

    await user.clear(search);
    await user.type(search, "없는요리");
    expect(await screen.findByText("'없는요리' 이름의 레시피가 없어요")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "검색어 지우기" })[0]);
    expect(search).toHaveValue("");
    expect(await screen.findByRole("listitem", { name: "어묵볶음" })).toBeInTheDocument();
  });

  it("opens the detail screen only for saved recipes", async () => {
    const user = userEvent.setup();
    routerMock.push.mockClear();
    renderWithProviders(<RecipesScreen />);
    const saved = await screen.findByRole("listitem", { name: "제육볶음" });
    await user.click(within(saved).getByRole("button", { name: "제육볶음 상세 보기" }));
    expect(routerMock.push).toHaveBeenCalledWith("/recipes/r-jeyuk");

    const review = screen.getByRole("listitem", { name: "어묵볶음" });
    expect(within(review).queryByRole("button", { name: /상세 보기/ })).not.toBeInTheDocument();
  });

  it("confirms a reviewed recipe", async () => {
    const user = userEvent.setup();
    renderWithProviders(<RecipesScreen />);
    const review = await screen.findByRole("listitem", { name: "어묵볶음" });
    await user.click(within(review).getByRole("button", { name: "검토하고 저장하기" }));
    const dialog = screen.getByRole("dialog", { name: "레시피 확인" });
    expect(within(dialog).getByText(/확인 필요/)).toBeInTheDocument(); // cook time is uncertain
    await user.click(within(dialog).getByRole("button", { name: "확인 처리" }));
    expect(await screen.findByText("레시피를 저장했어요.")).toBeInTheDocument();
    expect(await within(await screen.findByRole("listitem", { name: "어묵볶음" })).findByText("저장 완료")).toBeInTheDocument();
  });

  it("shows the server error on the field when a revision is sent without a comment", async () => {
    const user = userEvent.setup();
    renderWithProviders(<RecipesScreen />);
    const review = await screen.findByRole("listitem", { name: "어묵볶음" });
    await user.click(within(review).getByRole("button", { name: "검토하고 저장하기" }));
    const dialog = screen.getByRole("dialog", { name: "레시피 확인" });
    await user.click(within(dialog).getByRole("button", { name: "수정사항 반영 요청" }));
    expect(await within(dialog).findByText("수정할 내용을 입력해 주세요.")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "레시피 확인" })).toBeInTheDocument();
    expect(screen.queryByText(/수정 요청을 보냈어요/)).not.toBeInTheDocument();

    await user.type(within(dialog).getByLabelText(/수정 요청사항/), "조리 시간은 15분이에요");
    expect(within(dialog).queryByText("수정할 내용을 입력해 주세요.")).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "수정사항 반영 요청" }));
    expect(await screen.findByText(/수정 요청을 보냈어요/)).toBeInTheDocument();
  });

  it("asks before deleting and removes the recipe", async () => {
    const user = userEvent.setup();
    renderWithProviders(<RecipesScreen />);
    // 소고기미역국 only appears in last week's history.
    const item = await screen.findByRole("listitem", { name: "소고기미역국" });
    await user.click(within(item).getByRole("button", { name: "소고기미역국 삭제" }));
    const dialog = screen.getByRole("dialog", { name: "레시피 삭제" });
    await user.click(within(dialog).getByRole("button", { name: "삭제" }));
    expect(await screen.findByText("레시피를 삭제했어요.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("listitem", { name: "소고기미역국" })).not.toBeInTheDocument());
  });

  it("refuses to delete a recipe used by an upcoming meal", async () => {
    const user = userEvent.setup();
    const todayTitle = getTodayMeal().meal!.main.recipe.title!;
    renderWithProviders(<RecipesScreen />);
    const item = await screen.findByRole("listitem", { name: todayTitle });
    await user.click(within(item).getByRole("button", { name: `${todayTitle} 삭제` }));
    await user.click(within(screen.getByRole("dialog", { name: "레시피 삭제" })).getByRole("button", { name: "삭제" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("예정된 식단에 사용 중인 레시피는 삭제할 수 없습니다.");
    expect(screen.getByRole("listitem", { name: todayTitle })).toBeInTheDocument();
  });

  it("shows an error state with retry when loading fails", async () => {
    server.use(http.get(`${API_BASE_URL}/recipes`, () => HttpResponse.json({ code: "server_error", message: "서버 오류" }, { status: 500 })));
    renderWithProviders(<RecipesScreen />);
    expect(await screen.findByText("서버 오류")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeInTheDocument();
  });
});
