import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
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
  it("sends guests to the login screen with the current path", async () => {
    window.history.pushState({}, "", "/weekly?week=2026-12-14");
    renderWithProviders(
      <AuthGuard>
        <p>비밀 화면</p>
      </AuthGuard>,
    );
    await waitFor(() => expect(routerMock.replace).toHaveBeenCalledWith("/login?next=%2Fweekly%3Fweek%3D2026-12-14"));
    expect(screen.queryByText("비밀 화면")).not.toBeInTheDocument();
  });

  it("can send guests elsewhere (home → recipes)", async () => {
    renderWithProviders(
      <AuthGuard guestRedirectTo="/recipes">
        <p>홈</p>
      </AuthGuard>,
    );
    await waitFor(() => expect(routerMock.replace).toHaveBeenCalledWith("/recipes"));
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
  it("see public recipes but are sent to login to add one", async () => {
    const user = userEvent.setup();
    renderWithProviders(<RecipesScreen />);
    expect(await screen.findByText("제육볶음")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "레시피 추가" }));
    expect(routerMock.push).toHaveBeenCalledWith("/login?next=%2Fweekly");
  });
});
