import { describe, expect, it } from "vitest";
import { perEngine, staleProviders } from "@/core/engine-view";
import { failureReason } from "@/core/ai/errors";

const ME = "shopexpert.com";
const ok = (p: string, provider: string, day: string, me = true) => ({ promptId: p, intent: "produs", run: { provider, runDate: day, mentions: me ? [{ domain: ME, position: 1 }] : [], model: "m" } });
const fail = (provider: string, day: string) => ({ provider, runDate: day, reason: "furnizorul a retras modelul" });

describe("B72: ultima rulare eșuată → problema întâi, fără cifrele vechi", () => {
  const rows = [ok("a", "chatgpt", "2026-12-05"), ok("b", "chatgpt", "2026-12-05"), ok("a", "claude", "2026-12-12"), ok("b", "claude", "2026-12-12", false)];
  const failed = [fail("chatgpt", "2026-12-12"), fail("chatgpt", "2026-12-12")];

  it("staleProviders: ChatGPT a eșuat la toate întrebările din 12.12", () => {
    expect(staleProviders(rows, failed).get("chatgpt")).toEqual({ provider: "chatgpt", day: "2026-12-12", failed: 2, asked: 2, reason: "furnizorul a retras modelul" });
    expect(staleProviders(rows, failed).has("claude")).toBe(false);
  });

  it("perEngine: cardul ChatGPT nu mai are cifrele din 5.12 și vine primul", () => {
    const list = perEngine(rows, failed, ME);
    expect(list[0]).toMatchObject({ provider: "chatgpt", answers: 0, hits: 0, stale: { day: "2026-12-12" } });
    expect(list[1]).toMatchObject({ provider: "claude", answers: 2, hits: 1, stale: null });
  });

  it("un eșec la puține întrebări din multe nu ascunde cifrele", () => {
    const many = ["a", "b", "c"].map((p) => ok(p, "chatgpt", "2026-12-12"));
    expect(staleProviders(many, [fail("chatgpt", "2026-12-12")]).size).toBe(0);
  });

  it("o rulare reușită după eșec readuce cifrele", () => {
    expect(staleProviders([...rows, ok("a", "chatgpt", "2026-12-15")], failed).size).toBe(0);
  });

  it("modelul retras are un motiv pe înțeles", () => {
    expect(failureReason("HTTP 404: The model `gpt-5-mini` has been deprecated")).toContain("retras");
  });
});
