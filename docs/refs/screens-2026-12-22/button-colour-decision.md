# 버튼 색상 결정 — 옵션 A (UI-004, #19)

owner 선택(2026-12-22, #19 코멘트 "1. A, 2. ok"): **딥 그린 채움 + 라임은 작은 포인트로만**.

| 토큰 | 값 | 용도 |
|---|---|---|
| `--color-primary` | `#2f6b2a` | 큰 CTA·중앙 ＋ 탭 원·체크된 컨트롤 채움 (흰 글자 6.45:1, 흰 배경 위 경계 6.45:1) |
| `--color-primary-hover` / `-active` | `#285b24` / `#204b1d` | 눌림 상태 (흰 글자 8.04:1 / 10.07:1) |
| `--color-primary-disabled` | `#c9d6c6` | 비활성 채움 (글자는 `muted`, 비활성은 대비 기준 제외) |
| `--color-on-primary` | `#ffffff` | primary 위 글자 |
| `--color-accent` / `--color-on-accent` | `#7ff518` / `#19210f` | 소형 포인트: ＋ 글리프(primary 위 4.60:1), 활성 탭 바, 등급 A 칩(검정 글자 11.83:1) |

- 등급 A 칩은 라임 + 검정 글자 유지, 등급 S(`--color-secondary #385634`)와 구분된다.
- 라임은 흰 배경 위 1.40:1 이라 단독으로 의미를 전달하지 않는다(활성 탭은 아이콘·글자 굵기·`aria-current` 가 함께 표시).
- 오류색 `#b42318` 과 겹치지 않는다(옵션 C 를 고르지 않은 이유 중 하나).
- 구현: `app/globals.css`, `components/BottomNavigation.tsx`, `features/recipes/constants.ts`(`RECIPE_GRADE_STYLES`). 스크린샷: `impl-13-15-19/`.
