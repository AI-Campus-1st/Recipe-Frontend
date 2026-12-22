import { describe, expect, it } from "vitest";
import { parseStartTime, sourceLink } from "@/lib/sourceLink";

describe("sourceLink (RECIPE-007)", () => {
  it("labels YouTube links as video and reads the start time from t or start", () => {
    expect(sourceLink("https://www.youtube.com/watch?v=abc&t=80")).toMatchObject({ label: "원본 영상 보기", startSeconds: 80 });
    expect(sourceLink("https://www.youtube.com/watch?v=abc&t=1m20s")).toMatchObject({ startSeconds: 80 });
    expect(sourceLink("https://www.youtube.com/watch?v=abc&start=95")).toMatchObject({ startSeconds: 95 });
    expect(sourceLink("https://youtu.be/abc?t=30")).toMatchObject({ label: "원본 영상 보기", startSeconds: 30 });
    expect(sourceLink("https://www.youtube.com/watch?v=abc")).toMatchObject({ startSeconds: null });
  });

  it("keeps the saved URL as the link target so playback starts where the user saved it", () => {
    const url = "https://www.youtube.com/watch?v=abc&t=80";
    expect(sourceLink(url)?.href).toBe(url);
  });

  it("writes a start offset as t so watch pages honour it", () => {
    expect(sourceLink("https://www.youtube.com/watch?v=abc&start=95")?.href).toBe("https://www.youtube.com/watch?v=abc&start=95&t=95");
  });

  it("has no start time for shorts", () => {
    expect(sourceLink("https://www.youtube.com/shorts/abc?t=10")).toMatchObject({ label: "원본 영상 보기", startSeconds: null });
  });

  it("uses 원본 보기 for recipe pages and Instagram posts, 영상 for reels", () => {
    expect(sourceLink("https://www.10000recipe.com/recipe/6900000")).toMatchObject({ label: "원본 보기" });
    expect(sourceLink("https://www.instagram.com/p/DeoNEDwBZsZ/")).toMatchObject({ label: "원본 보기" });
    expect(sourceLink("https://www.instagram.com/cook.daily/reel/DeoNEDwBZsZ/")).toMatchObject({ label: "원본 영상 보기" });
  });

  it("returns null without a usable http(s) URL", () => {
    expect(sourceLink(null)).toBeNull();
    expect(sourceLink("")).toBeNull();
    expect(sourceLink("not a url")).toBeNull();
    expect(sourceLink("javascript:alert(1)")).toBeNull();
  });

  it("parses and formats start offsets", () => {
    expect(parseStartTime("1h2m3s")).toBe(3723);
    expect(parseStartTime("90s")).toBe(90);
    expect(parseStartTime("abc")).toBeNull();
  });
});
