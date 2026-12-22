import { useEffect, useState } from "react";

/** Becomes `true` once the browser is idle after the first paint (or after `timeoutMs` at the latest). */
export function useAfterFirstPaint(timeoutMs = 1500): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    return runWhenIdle(() => setReady(true), timeoutMs);
  }, [timeoutMs]);
  return ready;
}

/** `requestIdleCallback` with a timer fallback (Safari). Returns the cancel function. */
export function runWhenIdle(task: () => void, timeoutMs: number): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(task, { timeout: timeoutMs });
    return () => window.cancelIdleCallback(handle);
  }
  const timer = window.setTimeout(task, Math.min(timeoutMs, 300));
  return () => window.clearTimeout(timer);
}
