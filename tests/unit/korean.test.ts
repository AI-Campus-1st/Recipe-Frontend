import { describe, expect, it } from "vitest";
import { withEulReul, withIGa, withRo } from "@/lib/korean";

describe("Korean particles", () => {
  it("picks 을/를 and 이/가 by the final consonant", () => {
    expect(withEulReul("크림 파스타")).toBe("크림 파스타를");
    expect(withEulReul("제육볶음")).toBe("제육볶음을");
    expect(withIGa("크림 파스타")).toBe("크림 파스타가");
    expect(withIGa("된장찌개")).toBe("된장찌개가");
    expect(withIGa("오이무침")).toBe("오이무침이");
  });

  it("picks 로/으로: ㄹ takes 로", () => {
    expect(withRo("식용유")).toBe("식용유로");
    expect(withRo("우유 + 버터")).toBe("우유 + 버터로");
    expect(withRo("쪽파")).toBe("쪽파로");
    expect(withRo("두유")).toBe("두유로");
    expect(withRo("들기름")).toBe("들기름으로");
    expect(withRo("12월 28일")).toBe("12월 28일로");
  });

  it("falls back to the both-forms spelling for non-Hangul endings", () => {
    expect(withEulReul("BLT")).toBe("BLT을(를)");
    expect(withIGa("BLT")).toBe("BLT이(가)");
    expect(withRo("BLT")).toBe("BLT(으)로");
  });
});
