import { describe, expect, it } from "vitest";
import { heroNameClass } from "@/features/home/heroName";

describe("heroNameClass", () => {
  it("steps the size down with the length and always clamps to 2 lines", () => {
    expect(heroNameClass("된장찌개")).toContain("text-display");
    expect(heroNameClass("소고기 미역국 끓이기 레시피")).toContain("text-heading-lg");
    expect(heroNameClass("백종원의 초간단 김치볶음밥 황금 레시피 모음 영상 풀버전")).toContain("text-heading-md");
    for (const name of ["된장찌개", "아주 아주 긴 요리 이름이 계속 이어지는 경우의 제목입니다 정말로"]) {
      expect(heroNameClass(name)).toContain("line-clamp-2");
    }
  });
});
