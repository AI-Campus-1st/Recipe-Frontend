/** Link to the original recipe page or video (RECIPE-007): which label to show and where playback starts. */

export interface SourceLink {
  href: string;
  /** "원본 영상 보기" for video sources, "원본 보기" for pages. */
  label: string;
  /** Start offset of a YouTube watch link (`t` or `start`), in seconds. */
  startSeconds: number | null;
}

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"]);
const INSTAGRAM_HOSTS = new Set(["instagram.com", "www.instagram.com"]);

/** `90`, `90s`, `1m30s`, `1h2m3s` → seconds; anything else → `null`. */
export function parseStartTime(value: string | null): number | null {
  if (!value) return null;
  if (/^\d+$/.test(value)) return Number(value);
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  if (!match || !match[0]) return null;
  return Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
}

/**
 * The reference link of a recipe. Only http(s) URLs qualify (never `javascript:` and the like); `null` hides the button.
 * The URL is opened as saved; a YouTube `start` (embed-style) is also written as `t`, which watch pages understand.
 */
export function sourceLink(sourceUrl: string | null | undefined): SourceLink | null {
  const text = sourceUrl?.trim();
  if (!text) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  const host = url.hostname.toLowerCase();
  const isShort = url.pathname.startsWith("/shorts/");
  if (YOUTUBE_HOSTS.has(host)) {
    // Shorts have no start offset.
    const startSeconds = isShort ? null : (parseStartTime(url.searchParams.get("t")) ?? parseStartTime(url.searchParams.get("start")));
    if (startSeconds && !isShort && !url.searchParams.has("t")) url.searchParams.set("t", String(startSeconds));
    return { href: url.toString(), label: "원본 영상 보기", startSeconds: startSeconds || null };
  }
  if (INSTAGRAM_HOSTS.has(host)) {
    const isReel = /\/(reel|reels)\//.test(url.pathname);
    return { href: url.toString(), label: isReel ? "원본 영상 보기" : "원본 보기", startSeconds: null };
  }
  return { href: url.toString(), label: "원본 보기", startSeconds: null };
}
