import { beforeEach, describe, expect, it } from "vitest";
import { COMMUNITY_ACCOUNT, createSeed, DEMO_ACCOUNT, resetDb } from "@/mocks/db";
import * as api from "@/mocks/service";

/** Mock of `GET /cooking-logs` and `GET /me/summary` (devsosin/Recipe-Backend#26). */

const DEMO = DEMO_ACCOUNT.id;

beforeEach(() => resetDb(createSeed()));

describe("listMyCookingLogs", () => {
  it("sorts by meal date then completion time, newest first, and keeps same-day logs of one recipe as separate rows", () => {
    api.createCookingLog("r-c-bibimbap", DEMO, { cookedOn: "2020-01-02" });
    const a = api.createCookingLog("r-c-bibimbap", DEMO, {});
    const b = api.createCookingLog("r-c-bibimbap", DEMO, { rating: 5 });
    const logs = api.listMyCookingLogs(DEMO, { limit: 100 });
    const dates = logs.map((l) => l.mealDate);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(logs.filter((l) => [a.id, b.id].includes(l.id))).toHaveLength(2);
    expect(logs.at(-1)!.mealDate <= "2020-01-02").toBe(true);
    expect(logs[0].recipe).toEqual(expect.objectContaining({ id: expect.any(String), grade: expect.anything() }));
  });

  it("excludes logs of deleted recipes, other accounts' logs, and pages with limit/offset until empty", () => {
    const before = api.listMyCookingLogs(DEMO, { limit: 100 });
    const own = api.createRecipe({ title: "내 새 레시피", ingredients: [{ name: "물" }] }, DEMO);
    api.createCookingLog(own.id, DEMO, {});
    api.createCookingLog("r-c-bibimbap", COMMUNITY_ACCOUNT.id, {});
    expect(api.listMyCookingLogs(DEMO, { limit: 100 })).toHaveLength(before.length + 1);
    api.deleteRecipe(own.id, DEMO);
    expect(api.listMyCookingLogs(DEMO, { limit: 100 })).toHaveLength(before.length);
    expect(api.listMyCookingLogs(DEMO, { limit: 2, offset: 0 })).toHaveLength(2);
    expect(api.listMyCookingLogs(DEMO, { limit: 2, offset: before.length })).toEqual([]);
  });
});

describe("getMySummary", () => {
  it("counts own recipes, own cooking logs and received likes", () => {
    const summary = api.getMySummary(DEMO);
    expect(summary.recipeCount).toBeGreaterThan(0);
    expect(summary.cookingLogCount).toBe(api.listMyCookingLogs(DEMO, { limit: 1000 }).length);
    api.createCookingLog("r-c-bibimbap", DEMO, {});
    expect(api.getMySummary(DEMO).cookingLogCount).toBe(summary.cookingLogCount + 1);
    expect(summary.receivedLikeCount).toBeGreaterThanOrEqual(0);
  });
});
