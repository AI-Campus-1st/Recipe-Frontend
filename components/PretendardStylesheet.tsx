"use client";

import { useEffect } from "react";

export const PRETENDARD_CSS_URL =
  "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";

/**
 * Loads the Pretendard stylesheet after hydration instead of as a render-blocking `<link>` in `<head>`.
 * The stylesheet declares `font-display: swap`, and `--font-sans` falls back to system fonts, so text shows
 * immediately and switches to Pretendard when it arrives. `app/layout.tsx` preconnects to the CDN so the
 * connection is already open by then.
 */
export function PretendardStylesheet() {
  useEffect(() => {
    if (document.querySelector(`link[href="${PRETENDARD_CSS_URL}"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = PRETENDARD_CSS_URL;
    document.head.appendChild(link);
  }, []);
  return null;
}
