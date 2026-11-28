import { describe, expect, it } from "vitest";
import { isSisterSite, storeLabel } from "@/core/ai/lookalike";
import { notRivals } from "@/core/source-kind";
import { perEngine, type EngineRow } from "@/core/engine-view";
import { sisterSites } from "@/core/rivals";
import { perPrompt } from "@/core/insights";

/** B65: la ShopExpert (shopexpert.com) Claude arăta „În locul tău: ShopExpert (5×)” — de fapt shopexpert.ro. */
const ME = "shopexpert.com";
const row = (promptId: string, provider: string, mentions: { domain: string; position: number; name?: string }[]): EngineRow =>
  ({ promptId, run: { provider, runDate: "2026-11-24", mentions } });

describe("site-soră (aceeași marcă, alt domeniu)", () => {
  it("shopexpert.ro e site-soră; shop-expert.ro, hardlineconstruct.ro și magazinul însuși nu", () => {
    expect(isSisterSite("shopexpert.ro", [ME])).toBe(true);
    expect(isSisterSite("www.shopexpert.hu", [ME])).toBe(true);
    expect(isSisterSite("shopexpert.com", [ME])).toBe(false);
    expect(isSisterSite("www.shopexpert.com", [ME])).toBe(false);
    expect(isSisterSite("shop-expert.ro", [ME])).toBe(false);
    expect(isSisterSite("hardlineconstruct.ro", [ME])).toBe(false);
  });

  it("nu e concurent", () => {
    expect(notRivals(["shopexpert.ro", "dedeman.ro"], { ownDomains: [ME], brands: [] })).toEqual(["shopexpert.ro"]);
  });

  it("nu apare „în locul tău” sau „cel mai vizibil magazin” pe cardul AI-ului", () => {
    const rows = [
      row("p1", "claude", [{ domain: "shopexpert.ro", position: 1, name: "ShopExpert" }, { domain: ME, position: 2, name: "ShopExpert" }]),
      row("p2", "claude", [{ domain: "shopexpert.ro", position: 1, name: "ShopExpert" }, { domain: "dedeman.ro", position: 2, name: "Dedeman" }]),
    ];
    const excluded = notRivals(rows.flatMap((r) => (r.run.mentions as { domain: string }[]).map((m) => m.domain)), { ownDomains: [ME], brands: [] });
    const [claude] = perEngine(rows, [], ME, [], excluded);
    expect(claude.instead?.name).toBe("Dedeman");
    expect(claude.leader?.domain).toBe("dedeman.ro");
    // Măsurătoarea rămâne doar pentru magazinul analizat (A21): 1 din 2.
    expect(claude.hits).toBe(1);
    expect(sisterSites(rows, [ME])).toEqual([{ domain: "shopexpert.ro", answers: 2 }]);
  });

  it("în dovezi se numește după domeniu, nu cu numele magazinului", () => {
    expect(storeLabel({ domain: "shopexpert.ro", name: "ShopExpert" }, [ME])).toBe("shopexpert.ro");
    expect(storeLabel({ domain: "dedeman.ro", name: "Dedeman" }, [ME])).toBe("Dedeman");
    const [p] = perPrompt([{ promptId: "p1", prompt: "x", category: null, intent: "buy", run: { id: "r1", provider: "claude", runDate: "2026-11-24", model: "m", answer: "a", mentions: [{ domain: "shopexpert.ro", position: 1, name: "ShopExpert" }] } }] as never, ME);
    expect(p.byProvider.claude.top).toEqual(["shopexpert.ro"]);
  });
});
