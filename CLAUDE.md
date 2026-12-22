---
# Repository Instructions

## Product
Next.js application for meal planning based on saved recipes: importing recipes from external URLs, planning several recipes per day on a month calendar, building a consolidated shopping list with ingredient substitutes, and recording cooking history. All application data is accessed through the FastAPI backend.

## Stack
- Next.js App Router + React
- TypeScript (`strict: true`)
- Tailwind CSS
- Vitest + React Testing Library
- Playwright
- pnpm

## Structure
- `app/`: Routes and layouts
- `components/`: Shared UI components
- `features/`: Feature-specific UI, hooks, and logic
- `services/`: Application services and use cases
- `lib/`: API clients and shared utilities
- `mocks/`: Mock API handlers and fixtures
- `tests/`: Integration and E2E tests

Follow existing repository conventions.

## Architecture
- Separate UI, application logic, and infrastructure concerns.
- Keep components focused on rendering and interactions.
- Centralize API communication in shared clients or feature-specific adapters.
- Keep API and business logic out of UI components.
- Use existing components and design patterns; avoid unnecessary abstractions.
- Route all data access and mutations through FastAPI. Never connect directly to a database or introduce Prisma.
- Keep server-only credentials out of client code.

## API & Mocking
- Define TypeScript API contracts based on the FastAPI specification.
- Centralize request handling, authentication, response parsing, and error handling.
- Use mock API handlers, preferably MSW if compatible with the existing setup, before backend endpoints are available.
- Keep mocks separate from production code and aligned with expected API contracts.
- Mock success, empty, loading, validation, authorization, and server-error scenarios.
- Enable mocks explicitly in development and tests; never use them in production or silently fall back to them.
- Account for Next.js server/client boundaries; browser-level mocks do not automatically intercept server-side requests.
- Auth (AUTH-002): accounts are username + password via `/auth/*` (`lib/api/endpoints.ts` `authApi`). The session lives only in `lib/auth/session.ts` (localStorage); `lib/api/client.ts` adds the Bearer header and refreshes once on expiry/401. Constants: `lib/auth/constants.ts`, copy: `lib/auth/messages.ts`, rules: `services/auth.ts`, UI/hooks: `features/auth/`. Guests may read `/explore` (public list) and `/recipes/[id]`; other screens use `AuthGuard`, which shows a gate (reason + login/sign-up/browse) instead of redirecting. Protected actions go through `useRequireAuth` (login sheet) and survive login via `usePendingAction` (`lib/auth/prompts.ts`). Bottom tabs (UI-008): 홈·식단·＋등록·내 레시피·MY (`components/BottomNavigation.tsx`). 탐색 is part of 홈: home search and quick chips open the full list at `/explore` (홈 tab stays lit, back button → `/`, filters stay in the URL). 식단 = `features/meals/MealsTab.tsx` (green field + segmented switch [캘린더 | 장보기 N], guest gate `gate="meals"`) at `/meals` (calendar side) and `/meals/shopping`; `/weekly`, `/cook/*` and `/shopping` redirect there (the weekly and cook-mode screens are gone). Calendar (#29, `features/meal-plans/`): `MealsCalendarScreen` (month grid, dots done/partial/planned/missed, the day's recipes one row each, past days read-only), `AddMealsModal` (multi-select + linked-side suggestions via `useSideDishes`, servings per recipe, one request `POST /meal-plans/days/{date}/meals`), `MealEditSheet` (servings, remove, `MoveDateModal` = `PATCH /meal-plans/entries/{id}` with `date`), `MealRecordSheet` (`기록하기` = `POST .../complete`, then `PUT /cooking-logs/{id}/review` only when rated: one log per meal, also from home; the meal-less record stays `CookingLogSheet` on the recipe page). Shopping (#30, `features/shopping/`): `ShoppingScreen` with the range chips 다음 식단까지 / 다음 7일 (default) / 다음 14일 (`range.ts` maps them to `?from=&to=`), one Coupang link per ingredient, `status` todo/checked/returned (returned shows only `shortfall`, `covered` and the causing meal), sections sorted client-side by Korean collation. The tab badge and home cart always use the 7-day `GET /shopping-lists/summary` (`useShoppingSummary`); every meal or check mutation invalidates `mealPlansAll`, `shoppingAll`, `today`, so they follow. The add-meal confirm step has no "장보기에 이렇게 반영돼요" preview: coverage depends on server-side check records, so the client cannot state it correctly. Contract: Recipe-Backend PR #29 (`API_SPEC.md` §4, §6); the mock (`mocks/service.ts`) keeps one row per date and recipe and the check records, so its 409/422 rules match. `/recipes/new` (＋ tab) is the AI register screen and is open to guests: they type the link, the login sheet asks on submit and the link survives via `saveDraft`. `/explore` and `/recipes` (mine) share `RecipesScreen`; search/sort/category/status live in the URL (`features/recipes/filters.ts`). MY (`features/my/MyScreen.tsx`) shows `GET /me/summary`, the 내 주방 link (요리 기록 = `/recipes?view=logs`; 식단·장보기 moved to the 식단 tab) and logs out behind a confirm sheet (the header only links the username to MY). 내 레시피 has the segments 레시피 | 요리 기록 (`?view=logs`, `GET /cooking-logs` via `useMyCookingLogs`, rows link to the recipe detail). Terms: 등록 = creating a recipe, 요리 = cooking. Sign-up ends on a `첫 레시피 등록하기` card; no password reset/change. Recipe detail records cooking with `POST /recipes/{id}/cooking-logs` (no meal, no photo); `me.cooked`/`stats.cookCount` are read-only. Button colours: deep green `primary` + lime `accent` for small marks only (`docs/refs/screens-2026-12-22/button-colour-decision.md`). Visual system (UI-007, unslop direction; tokens in `app/globals.css`): paper `canvas` page + white `surface` cards + hairlines, type scale 12/13/15/17/22/28 (weights 400/500/700), radii 16/12/10/6, one shadow (`shadow-fab`, the ＋ tab), lucide icons only (1.5 stroke, 20px), grade pill `components/GradePill.tsx` (one pill "등급 S"; S lime-on-green, A soft green, B–D neutral outline; owner decision, Muzli home), lime only on a deep-green fill, amber/red only for status. Home (`features/home/`, UI-003, UI-008 layout H2): `GreenField` (curved edge) with 요리담, search, cart + to-buy badge (hidden at 0, signed-in only) and the quick chips (`HomeHeader`); the link card to `/recipes/new` overlapping the edge; then on white, in this order of precedence, today's meals as rows (one per recipe: category, servings, `기록하기` opens `MealRecordSheet`, or `완료`), else the latest cooking log (`useLatestCookingLog`), else the no-log invitation, guests the intro (`HomeLead`); then 오늘의 추천 (`sort=grade`) and 인기 랭킹 (`sort=cooks`). Recipe images and buttons are r12 rounded rectangles. The mock backend (`mocks/auth.ts`) has the account `demo_cook` / `password123`.
- Replace mocks with real API calls without unnecessary UI changes, then verify integration against the actual backend.

## UI
- Implement appropriate loading, empty, success, disabled, and error states.
- Follow existing responsive design and component conventions.
- Preserve semantic HTML, keyboard accessibility, and focus behavior.
- Keep UI state separate from server state.
- Treat client-side validation as supplementary; backend validation remains authoritative.

## Testing
- Use Vitest and React Testing Library for unit and component tests.
- Use deterministic fixtures and mock API handlers.
- Test user interactions, API states, validation, and error handling.
- Use Playwright for critical end-to-end flows.
- Screenshots are saved under `docs/refs/screens-<date>/` but never committed (no `git add -f`).
- Do not weaken assertions to pass tests.

## Commands
- Install: `pnpm install`
- Development: `pnpm dev`
- Tests: `pnpm test`
- Type check: `pnpm typecheck`
- Lint: `pnpm lint`
- E2E: `pnpm test:e2e`
- Build: `pnpm build`

Use commands defined in `package.json`. Run relevant checks for each change.
---