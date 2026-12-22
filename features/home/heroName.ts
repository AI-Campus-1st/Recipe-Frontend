/**
 * Type size and clamp for the dish name in the home hero (UI-003). Short names get the display size; longer ones step
 * down the scale so a long title (a YouTube-style title can run past 40 characters) stays in 2 lines with an ellipsis;
 * the full name remains in the link's accessible name.
 */
export function heroNameClass(name: string): string {
  const length = [...name.trim()].length;
  const size = length <= 8 ? "text-display" : length <= 16 ? "text-heading-lg" : "text-heading-md";
  return `${size} line-clamp-2 break-keep [overflow-wrap:anywhere] text-white`;
}
