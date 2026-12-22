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

/** Why login is asked for. `banner` tops the login/signup screens; `sheet` is the line in the login sheet. */
export const AUTH_REASONS = {
  default: { banner: "로그인이 필요한 기능이에요.", sheet: "이 기능은 로그인 후 사용할 수 있어요." },
  "add-recipe": {
    banner: "🔗 레시피를 등록하려면 로그인이 필요해요.\n로그인하면 방금 하던 화면으로 돌아가요.",
    sheet: "레시피 등록은 로그인 후 사용할 수 있어요. 로그인하면 바로 이어서 할 수 있어요.",
  },
  like: {
    banner: "👍 추천하려면 로그인이 필요해요.\n로그인하면 방금 보던 레시피로 돌아가요.",
    sheet: "추천은 로그인 후 사용할 수 있어요. 로그인하면 바로 추천이 반영돼요.",
  },
  cook: {
    banner: "🍳 요리 기록을 남기려면 로그인이 필요해요.\n로그인하면 방금 보던 레시피로 돌아가요.",
    sheet: "요리 기록은 로그인 후 남길 수 있어요. 로그인하면 바로 기록돼요.",
  },
  "delete-recipe": { banner: "레시피를 삭제하려면 로그인이 필요해요.", sheet: "레시피 삭제는 로그인 후 사용할 수 있어요." },
  "my-recipes": { banner: "내 레시피를 보려면 로그인이 필요해요.", sheet: "내 레시피는 로그인 후 볼 수 있어요." },
  my: { banner: "내 정보를 보려면 로그인이 필요해요.", sheet: "내 정보는 로그인 후 볼 수 있어요." },
  meals: { banner: "식단을 쓰려면 로그인이 필요해요.", sheet: "식단 캘린더와 장보기는 로그인 후 쓸 수 있어요." },
  expired: { banner: "로그인이 만료됐어요. 보안을 위해 다시 로그인해 주세요.", sheet: "보안을 위해 다시 로그인해 주세요." },
} as const;

export type AuthReason = keyof typeof AUTH_REASONS;

/** Only known reasons are shown, so `?reason=` can never inject text. */
export function parseAuthReason(value: string | null | undefined): AuthReason | null {
  return value && Object.prototype.hasOwnProperty.call(AUTH_REASONS, value) ? (value as AuthReason) : null;
}

/** Gate screens (guest opens a login-only tab or route). */
export const GATE_MESSAGES = {
  recipes: { title: "내 레시피", headline: "로그인하고\n나만의 레시피북을 만드세요", reason: "my-recipes" },
  my: { title: "MY", headline: "로그인하고\n내 활동을 확인하세요", reason: "my" },
  meals: {
    title: "식단",
    subtitle: "캘린더로 식단을 정하고 필요한 재료를 모아요",
    headline: "로그인이 필요해요",
    description: "로그인하면 식단 캘린더와 장보기 목록을 쓸 수 있어요.\n레시피 탐색은 로그인 없이 볼 수 있어요",
    reason: "meals",
  },
  default: { title: "로그인 필요", headline: "로그인이 필요해요", reason: "default" },
} as const satisfies Record<string, { title: string; subtitle?: string; headline: string; description?: string; reason: AuthReason }>;
export type GateKind = keyof typeof GATE_MESSAGES;

export const SESSION_EXPIRED_MESSAGES = {
  title: "로그인이 만료됐어요",
  description: "보안을 위해 다시 로그인해 주세요. 작성 중이던 내용은 유지돼요.",
  relogin: "다시 로그인",
  later: "나중에",
} as const;
