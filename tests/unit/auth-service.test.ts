import { describe, expect, it } from "vitest";
import { AUTH_MESSAGES } from "@/lib/auth/messages";
import { authHref, normalizeUsername, safeNextPath, validateLogin, validateSignup, validateUsername } from "@/services/auth";

describe("validateUsername", () => {
  it("accepts 4~20 lowercase letters, digits and underscores, ignoring case", () => {
    expect(validateUsername("cook_kim")).toBeNull();
    expect(validateUsername("Cook_Kim")).toBeNull();
    expect(validateUsername("a".repeat(20))).toBeNull();
  });

  it("rejects empty, too short, too long and invalid characters", () => {
    expect(validateUsername("  ")).toBe(AUTH_MESSAGES.usernameRequired);
    expect(validateUsername("abc")).toBe(AUTH_MESSAGES.usernameLength);
    expect(validateUsername("a".repeat(21))).toBe(AUTH_MESSAGES.usernameLength);
    expect(validateUsername("cook-kim")).toBe(AUTH_MESSAGES.usernameFormat);
    expect(validateUsername("요리사요리사")).toBe(AUTH_MESSAGES.usernameFormat);
  });

  it("normalizes to trimmed lowercase", () => {
    expect(normalizeUsername("  Cook_KIM ")).toBe("cook_kim");
  });
});

describe("validateSignup", () => {
  it("passes valid input", () => {
    expect(validateSignup("cook_kim", "password1", "password1")).toEqual({});
  });

  it("checks the password length bounds (8~72) and the confirmation", () => {
    expect(validateSignup("cook_kim", "short", "short").password).toBe(AUTH_MESSAGES.passwordLength);
    expect(validateSignup("cook_kim", "p".repeat(73), "p".repeat(73)).password).toBe(AUTH_MESSAGES.passwordLength);
    expect(validateSignup("cook_kim", "p".repeat(72), "p".repeat(72))).toEqual({});
    expect(validateSignup("cook_kim", "password1", "password2").passwordConfirm).toBe(AUTH_MESSAGES.passwordMismatch);
  });

  it("reports every invalid field at once", () => {
    expect(Object.keys(validateSignup("", "", ""))).toEqual(["username", "password"]);
  });
});

describe("validateLogin", () => {
  it("only requires both fields, so rule changes never lock out old accounts", () => {
    expect(validateLogin("ab", "x")).toEqual({});
    expect(validateLogin("", "")).toEqual({ username: AUTH_MESSAGES.usernameRequired, password: AUTH_MESSAGES.passwordRequired });
  });
});

describe("safeNextPath / authHref", () => {
  it("keeps in-app paths and drops anything that could leave the origin or loop", () => {
    expect(safeNextPath("/weekly?week=2026-12-14")).toBe("/weekly?week=2026-12-14");
    expect(safeNextPath("//evil.example")).toBeNull();
    expect(safeNextPath("https://evil.example")).toBeNull();
    expect(safeNextPath("/\\evil.example")).toBeNull();
    expect(safeNextPath("/login")).toBeNull();
    expect(safeNextPath(null)).toBeNull();
  });

  it("builds login/signup links carrying next", () => {
    expect(authHref("/login", "/shopping")).toBe("/login?next=%2Fshopping");
    expect(authHref("/signup", "https://evil.example")).toBe("/signup");
  });
});
