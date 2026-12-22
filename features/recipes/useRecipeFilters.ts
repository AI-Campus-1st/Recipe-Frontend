"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { RECIPE_SEARCH_DEBOUNCE_MS } from "./constants";
import { parseRecipeFilters, recipeFiltersQuery, type RecipeFilters } from "./filters";
import { useDebouncedValue } from "./hooks";

/**
 * Filters of the recipe list, kept in the URL. Chips and the sheet add a history entry (back restores the previous
 * choice); typing in the search box only replaces the current one. `nameQuery` is what the box shows, `filters.q`
 * follows it after the debounce. Leaving the list (another tab, a link, `navigate`) drops a still-pending debounced
 * replace: it would otherwise pull the user back to this screen.
 */
export function useRecipeFilters() {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const searchParams = useSearchParams();
  const filters = parseRecipeFilters(searchParams);
  const [nameQuery, setNameQueryState] = useState(filters.q);
  // Set when the user leaves this screen before the typed text settled; typing again clears it.
  const leaving = useRef(false);
  const setNameQuery = (value: string) => {
    leaving.current = false;
    setNameQueryState(value);
  };
  const typed = useDebouncedValue(nameQuery.trim(), RECIPE_SEARCH_DEBOUNCE_MS);
  // Clearing the box applies at once: waiting would let the late replace() override a tab tapped right after.
  const debounced = nameQuery.trim() === "" ? "" : typed;

  const update = (patch: Partial<RecipeFilters>, { replace = false }: { replace?: boolean } = {}) => {
    const query = recipeFiltersQuery({ ...filters, ...patch }, searchParams);
    const href = query ? `${pathname}?${query}` : pathname;
    if (replace) router.replace(href);
    else router.push(href);
  };

  /** Push `query` (no leading `?`) for this screen, e.g. the segment switch; the pending search text is dropped. */
  const navigate = (query: string) => {
    leaving.current = true;
    router.push(query ? `${pathname}?${query}` : pathname);
  };

  // A tap on a link to another screen (the tab bar) must not be undone by a debounced replace() that lands first.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!anchor) return;
      const target = new URL((anchor as HTMLAnchorElement).href, window.location.href);
      if (target.origin === window.location.origin && target.pathname !== window.location.pathname) leaving.current = true;
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  const latest = useRef({ urlQ: filters.q, update });
  useEffect(() => {
    latest.current = { urlQ: filters.q, update };
  });

  // The typed text becomes `q` once it settles ...
  useEffect(() => {
    if (!leaving.current && debounced !== latest.current.urlQ) latest.current.update({ q: debounced }, { replace: true });
  }, [debounced]);
  // ... and a `q` changed from outside (back, a link) fills the box again. Our own replace() above lands here
  // with `q` equal to the settled text, so typing is never overwritten.
  const [seenQ, setSeenQ] = useState(filters.q);
  if (seenQ !== filters.q) {
    setSeenQ(filters.q);
    if (filters.q !== debounced) setNameQueryState(filters.q);
  }

  return { filters, nameQuery, setNameQuery, update, navigate };
}
