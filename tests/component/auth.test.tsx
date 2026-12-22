import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { AddRecipeModal } from "@/features/recipes/AddRecipeModal";
import { AuthPrompts } from "@/features/auth/AuthPrompts";
import { RecipeDetailScreen } from "@/features/recipes/RecipeDetailScreen";
import { RecipeReactionButtons } from "@/features/recipes/RecipeReactionButtons";
import { recipesApi } from "@/lib/api/endpoints";
import { markSessionExpired, savePendingAction, takePendingAction } from "@/lib/auth/prompts";
import { AuthGuard } from "@/features/auth/AuthGuard";
import { AuthStatus } from "@/features/auth/AuthStatus";
import { LoginScreen } from "@/features/auth/LoginScreen";
import { SignupScreen } from "@/features/auth/SignupScreen";
import { RecipesScreen } from "@/features/recipes/RecipesScreen";
import { getAuthSession } from "@/lib/auth/session";
import { AUTH_MESSAGES } from "@/lib/auth/messages";
import { DEMO_ACCOUNT } from "@/mocks/db";
import { locationMock, routerMock } from "../router-mock";
import { signInAsDemo, signOutForTest } from "../auth-helpers";
import { renderWithProviders } from "../test-utils";

beforeEach(() => {
  locationMock.pathname = "/weekly";
  signOutForTest();
  Object.values(routerMock).forEach((fn) => fn.mockClear());
});

describe("LoginScreen", () => {
  it("shows required-field errors without calling the API", async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginScreen />);
    await user.click(screen.getByRole("button", { name: "로그인" }));
    expect(screen.getByText(AUTH_MESSAGES.usernameRequired)).toBeInTheDocument();
    expect(screen.getByText(AUTH_MESSAGES.passwordRequired)).toBeInTheDocument();
    expect(getAuthSession()).toBeNull();
  });

  it("shows one message for a wrong password or unknown account", async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginScreen />);
    await user.type(screen.getByLabelText(/아이디/), DEMO_ACCOUNT.username);
    await user.type(screen.getByLabelText(/비밀번호/), "wrong-password");
    await user.click(screen.getByRole("button", { name: "로그인" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.invalidCredentials);
    expect(getAuthSession()).toBeNull();
  });

  it("stores the session and returns to `next` on success", async () => {
    locationMock.search = "next=%2Fshopping";
    const user = userEvent.setup();
    renderWithProviders(<LoginScreen />);
    await user.type(screen.getByLabelText(/아이디/), "Demo_Cook");
    await user.type(screen.getByLabelText(/비밀번호/), DEMO_ACCOUNT.password);
    await user.click(screen.getByRole("button", { name: "로그인" }));
    await waitFor(() => expect(routerMock.replace).toHaveBeenCalledWith("/shopping"));
    expect(getAuthSession()?.user.username).toBe(DEMO_ACCOUNT.username);
  });

  it("ignores an unsafe `next`", async () => {
    locationMock.search = "next=%2F%2Fevil.example";
    const user = userEvent.setup();
    renderWithProviders(<LoginScreen />);
    await user.type(screen.getByLabelText(/아이디/), DEMO_ACCOUNT.username);
    await user.type(screen.getByLabelText(/비밀번호/), DEMO_ACCOUNT.password);
    await user.click(screen.getByRole("button", { name: "로그인" }));
    await waitFor(() => expect(routerMock.replace).toHaveBeenCalledWith("/"));
  });
});

describe("SignupScreen", () => {
  it("validates the rules and the password confirmation on the client", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignupScreen />);
    await user.type(screen.getByLabelText(/^아이디/), "ab");
    await user.type(screen.getByLabelText(/^비밀번호(?! 확인)/), "short");
    await user.click(screen.getByRole("button", { name: "가입하기" }));
    expect(screen.getByText(AUTH_MESSAGES.usernameLength)).toBeInTheDocument();
    expect(screen.getByText(AUTH_MESSAGES.passwordLength)).toBeInTheDocument();
  });

  it("flags a taken username (409) on the username field", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignupScreen />);
    await user.type(screen.getByLabelText(/^아이디/), DEMO_ACCOUNT.username.toUpperCase());
    await user.type(screen.getByLabelText(/^비밀번호(?! 확인)/), "password123");
    await user.type(screen.getByLabelText(/^비밀번호 확인/), "password123");
    await user.click(screen.getByRole("button", { name: "가입하기" }));
    expect(await screen.findByText(AUTH_MESSAGES.usernameTaken)).toBeInTheDocument();
    expect(getAuthSession()).toBeNull();
  });

  it("creates the account and signs in", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignupScreen />);
    await user.type(screen.getByLabelText(/^아이디/), "new_cook");
    await user.type(screen.getByLabelText(/^비밀번호(?! 확인)/), "password123");
    await user.type(screen.getByLabelText(/^비밀번호 확인/), "password123");
    await user.click(screen.getByRole("button", { name: "가입하기" }));
    await waitFor(() => expect(getAuthSession()?.user.username).toBe("new_cook"));
    await waitFor(() => expect(routerMock.replace).toHaveBeenCalledWith("/"));
  });
});

describe("AuthGuard", () => {
  it("shows guests the gate (reason, login, sign-up, browse) instead of redirecting", async () => {
    window.history.pushState({}, "", "/weekly?week=2026-12-14");
    renderWithProviders(
      <AuthGuard gate="recipes">
        <p>비밀 화면</p>
      </AuthGuard>,
    );
    expect(screen.getByRole("heading", { level: 2, name: /나만의 레시피북/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "로그인" })).toHaveAttribute("href", "/login?next=%2Fweekly%3Fweek%3D2026-12-14&reason=my-recipes");
    expect(screen.getByRole("link", { name: "회원가입" })).toHaveAttribute("href", "/signup?next=%2Fweekly%3Fweek%3D2026-12-14&reason=my-recipes");
    expect(screen.getByRole("link", { name: /둘러보기/ })).toHaveAttribute("href", "/explore");
    expect(screen.queryByText("비밀 화면")).not.toBeInTheDocument();
    expect(routerMock.replace).not.toHaveBeenCalled();
  });

  it("renders children for a signed-in user", async () => {
    signInAsDemo();
    renderWithProviders(
      <AuthGuard>
        <p>비밀 화면</p>
      </AuthGuard>,
    );
    expect(screen.getByText("비밀 화면")).toBeInTheDocument();
    expect(routerMock.replace).not.toHaveBeenCalled();
  });
});

describe("AuthStatus", () => {
  it("offers 로그인 to guests, and 로그아웃 with the username when signed in", async () => {
    const user = userEvent.setup();
    const view = renderWithProviders(<AuthStatus />);
    expect(screen.getByRole("link", { name: "로그인" })).toHaveAttribute("href", "/login?next=%2Fweekly");
    view.unmount();

    signInAsDemo();
    renderWithProviders(<AuthStatus />);
    expect(screen.getByText(DEMO_ACCOUNT.username)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "로그아웃" }));
    await waitFor(() => expect(getAuthSession()).toBeNull());
  });
});

describe("guests on the recipe list", () => {
  it("see public recipes; adding opens the login sheet that continues the action after login", async () => {
    const user = userEvent.setup();
    window.history.pushState({}, "", "/explore");
    renderWithProviders(
      <>
        <RecipesScreen />
        <AuthPrompts />
      </>,
    );
    expect(await screen.findByText("제육볶음")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "레시피 추가" }));
    const sheet = await screen.findByRole("dialog", { name: "로그인이 필요해요" });
    expect(within(sheet).getByRole("link", { name: "로그인" })).toHaveAttribute("href", "/login?next=%2Fexplore&reason=add-recipe");
    expect(within(sheet).getByRole("link", { name: "회원가입" })).toHaveAttribute("href", "/signup?next=%2Fexplore&reason=add-recipe");
    expect(routerMock.push).not.toHaveBeenCalled();
  });

  it("restores the add-recipe form once they are back signed in", async () => {
    window.history.pushState({}, "", "/explore");
    savePendingAction({ key: "add-recipe", path: "/explore" });
    signInAsDemo();
    renderWithProviders(<RecipesScreen />);
    expect(await screen.findByRole("dialog", { name: "레시피 추가" })).toBeInTheDocument();
    expect(takePendingAction("add-recipe", "/explore")).toBeNull();
  });

  it("closing the login sheet drops the pending action", async () => {
    const user = userEvent.setup();
    window.history.pushState({}, "", "/recipes/r-jeyuk");
    const recipe = await recipesApi.detail("r-jeyuk");
    renderWithProviders(
      <>
        <RecipeReactionButtons recipe={recipe} />
        <AuthPrompts />
      </>,
    );
    await user.click(screen.getByRole("button", { name: "추천하기" }));
    const sheet = await screen.findByRole("dialog", { name: "로그인이 필요해요" });
    expect(within(sheet).getByText(/추천은 로그인 후/)).toBeInTheDocument();
    await user.click(within(sheet).getByRole("button", { name: "닫기" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(takePendingAction("like", "/recipes/r-jeyuk")).toBeNull();
  });
});

describe("pending action after login", () => {
  it("applies a guest's recommendation on the recipe once signed in", async () => {
    window.history.pushState({}, "", "/recipes/r-c-japchae");
    savePendingAction({ key: "like", path: "/recipes/r-c-japchae" });
    signInAsDemo();
    renderWithProviders(<RecipeDetailScreen recipeId="r-c-japchae" />);
    expect(await screen.findByRole("button", { name: "추천함" })).toHaveAttribute("aria-pressed", "true");
  });

  it("ignores a pending action that belongs to another screen", async () => {
    window.history.pushState({}, "", "/recipes/r-c-japchae");
    savePendingAction({ key: "like", path: "/recipes/r-other" });
    signInAsDemo();
    renderWithProviders(<RecipeDetailScreen recipeId="r-c-japchae" />);
    await screen.findByRole("heading", { level: 2, name: "잡채" });
    expect(screen.getByRole("button", { name: "추천하기" })).toHaveAttribute("aria-pressed", "false");
  });
});

describe("session expiry", () => {
  it("shows the sheet when the session ended; 나중에 keeps browsing as a guest", async () => {
    const user = userEvent.setup();
    window.history.pushState({}, "", "/explore");
    renderWithProviders(<AuthPrompts />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    act(() => markSessionExpired());
    const sheet = await screen.findByRole("dialog", { name: "로그인이 만료됐어요" });
    expect(within(sheet).getByRole("link", { name: "다시 로그인" })).toHaveAttribute("href", "/login?next=%2Fexplore&reason=expired");
    await user.click(within(sheet).getByRole("button", { name: "나중에" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("keeps the add-recipe values typed before the session ended", async () => {
    const user = userEvent.setup();
    signInAsDemo();
    const first = renderWithProviders(<AddRecipeModal open onClose={() => {}} />);
    await user.type(screen.getByLabelText(/레시피 URL/), "https://www.10000recipe.com/recipe/7000001");
    first.unmount();
    const second = renderWithProviders(<AddRecipeModal open onClose={() => {}} />);
    expect(screen.getByLabelText(/레시피 URL/)).toHaveValue("https://www.10000recipe.com/recipe/7000001");
    await user.click(screen.getByRole("button", { name: "취소" }));
    second.unmount();
    renderWithProviders(<AddRecipeModal open onClose={() => {}} />);
    expect(screen.getByLabelText(/레시피 URL/)).toHaveValue("");
  });
});

describe("login screen reason", () => {
  it("shows the banner for a known reason and ignores unknown ones", () => {
    locationMock.search = "?next=%2Frecipes%2Fr-jeyuk&reason=like";
    const view = renderWithProviders(<LoginScreen />);
    expect(screen.getByRole("note")).toHaveTextContent("추천하려면 로그인이 필요해요");
    view.unmount();
    locationMock.search = "?reason=%3Cb%3Ehack";
    renderWithProviders(<LoginScreen />);
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });
});
