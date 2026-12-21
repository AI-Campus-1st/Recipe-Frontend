import { AUTH_RULES } from "./constants";

/** Korean UI copy for the auth screens and validation (AUTH-002). */
export const AUTH_MESSAGES = {
  usernameRequired: "아이디를 입력해 주세요.",
  usernameLength: `아이디는 ${AUTH_RULES.username.minLength}~${AUTH_RULES.username.maxLength}자로 입력해 주세요.`,
  usernameFormat: "아이디는 영문 소문자, 숫자, _ 만 쓸 수 있어요.",
  passwordRequired: "비밀번호를 입력해 주세요.",
  passwordLength: `비밀번호는 ${AUTH_RULES.password.minLength}자 이상 ${AUTH_RULES.password.maxLength}자 이하로 입력해 주세요.`,
  passwordMismatch: "비밀번호가 서로 달라요.",
  usernameHint: `영문 소문자·숫자·_ ${AUTH_RULES.username.minLength}~${AUTH_RULES.username.maxLength}자`,
  passwordHint: `${AUTH_RULES.password.minLength}자 이상`,
  invalidCredentials: "아이디 또는 비밀번호가 올바르지 않아요.",
  usernameTaken: "이미 사용 중인 아이디예요.",
  signupFailed: "가입하지 못했어요. 잠시 후 다시 시도해 주세요.",
  loginFailed: "로그인하지 못했어요. 잠시 후 다시 시도해 주세요.",
  logoutFailed: "서버에서 로그아웃하지 못했지만 이 기기에서는 로그아웃했어요.",
  loginRequired: "로그인이 필요해요.",
  checkingSession: "로그인 확인 중",
} as const;
