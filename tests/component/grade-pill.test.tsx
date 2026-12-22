import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GradePill } from "@/components/GradePill";
import { RecipeGradeBadge } from "@/features/recipes/RecipeGradeBadge";

describe("GradePill", () => {
  it("is one pill with the full label; S is lime on deep green, A deep green on soft green, B–D an outline", () => {
    const { rerender } = render(<GradePill grade="S" />);
    expect(screen.getByText("등급 S")).toHaveClass("bg-primary", "text-accent", "rounded-full");
    rerender(<GradePill grade="A" />);
    expect(screen.getByText("등급 A")).toHaveClass("bg-primary-soft", "text-primary", "rounded-full");
    for (const grade of ["B", "C", "D"] as const) {
      rerender(<GradePill grade={grade} />);
      expect(screen.getByText(`등급 ${grade}`)).toHaveClass("border", "rounded-full");
      expect(screen.getByText(`등급 ${grade}`)).not.toHaveClass("bg-primary", "bg-primary-soft");
    }
  });

  it("keeps the score in the accessible name and shows 집계 중 without a grade", () => {
    const { rerender } = render(<RecipeGradeBadge recipeGrade={{ grade: "A", score: 72.2 }} />);
    expect(screen.getByRole("img", { name: "등급 A (점수 72.2)" })).toHaveTextContent("등급 A");
    rerender(<RecipeGradeBadge recipeGrade={{ grade: null, score: 0 }} />);
    expect(screen.getByRole("img", { name: "등급 집계 중" })).toHaveTextContent("집계 중");
  });
});
