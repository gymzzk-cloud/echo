import { describe, expect, it } from "vitest";
import { cleanOwnDomain, mergeOwnMentions, withOwnMentions } from "@/core/own-mentions";
import { perEngine, compareSameQuestions, type EngineRow } from "@/core/engine-view";

/** KNOWLEDGE B67 (ZoZo, 28.11.2026): shopexpert.ro e același magazin cu shopexpert.com (domeniul vechi, în migrare). */
const ME = "shopexpert.com";
const OWN = ["shopexpert.ro"];

describe("adresele aceluiași magazin contează ca „tu”", () => {
  it("o mențiune pe domeniul vechi devine a magazinului", () => {
    const ms = mergeOwnMentions([{ domain: "dedeman.ro", position: 1 }, { domain: "shopexpert.ro", position: 2, statedPrice: 269 }], ME, OWN);
    expect(ms).toEqual([{ domain: "dedeman.ro", position: 1 }, { domain: ME, position: 2, statedPrice: 269 }]);
  });

  it("ambele adrese în același răspuns: o singură mențiune, la cel mai bun loc", () => {
    const ms = mergeOwnMentions([{ domain: ME, position: 3 }, { domain: "www.shopexpert.ro", position: 1, statedPrice: 269 }, { domain: "emag.ro", position: 2 }], ME, OWN);
    expect(ms.filter((m) => m.domain === ME)).toEqual([{ domain: ME, position: 1, statedPrice: 269 }]);
    expect(ms).toHaveLength(2);
  });

  it("fără adrese declarate nu se schimbă nimic (alt magazin al proprietarului rămâne distinct)", () => {
    const ms = [{ domain: "shopexpert.ro", position: 1 }, { domain: "hardlineconstruct.ro", position: 2 }];
    expect(mergeOwnMentions(ms, ME, [])).toBe(ms);
    expect(mergeOwnMentions(ms, ME, OWN).map((m) => m.domain)).toEqual([ME, "hardlineconstruct.ro"]);
  });

  it("ChatGPT cu shopexpert.ro în 3 din 28 răspunsuri: 3 din 28, nu 0", () => {
    const rows: EngineRow[] = Array.from({ length: 28 }, (_, i) => ({
      promptId: `p${i}`, intent: "produs",
      run: { provider: "chatgpt", runDate: "2026-11-28", mentions: i < 3 ? [{ domain: "shopexpert.ro", position: 1 }] : [{ domain: "dedeman.ro", position: 1 }] },
    }));
    const [before] = perEngine(rows, [], ME);
    expect(before.hits).toBe(0);
    const [after] = perEngine(withOwnMentions(rows, ME, OWN), [], ME);
    expect(after.hits).toBe(3);
    expect(after.sister).toBeNull();
  });

  it("curăță adresa scrisă de client", () => {
    expect(cleanOwnDomain("https://www.ShopExpert.ro/shop")).toBe("shopexpert.ro");
    expect(cleanOwnDomain("nu e adresă")).toBeNull();
  });
});

describe("variația nu compară răspunsuri cu căutare cu răspunsuri fără (KNOWLEDGE A57)", () => {
  it("Gemini cu căutare pe 24.11, fără căutare pe 28.11: fără variație", () => {
    const rows: EngineRow[] = ["p1", "p2", "p3"].flatMap((p) => [
      { promptId: p, intent: "produs", run: { provider: "gemini", runDate: "2026-11-24", model: "gemini-3-flash-preview", mentions: [{ domain: ME, position: 1 }] } },
      { promptId: p, intent: "produs", run: { provider: "gemini", runDate: "2026-11-28", model: "gemini-3.5-flash-lite (fără căutare)", mentions: [] } },
    ]);
    expect(compareSameQuestions(rows, ME)).toBeNull();
  });

  it("Gemini fără căutare în ambele zile, dar alt model: tot fără variație", () => {
    const rows: EngineRow[] = ["p1", "p2", "p3"].flatMap((p) => [
      { promptId: p, intent: "produs", run: { provider: "gemini", runDate: "2026-11-24", model: "gemini-3-flash-preview (fără căutare)", mentions: [{ domain: ME, position: 1 }] } },
      { promptId: p, intent: "produs", run: { provider: "gemini", runDate: "2026-11-28", model: "gemini-3.5-flash-lite (fără căutare)", mentions: [] } },
    ]);
    expect(compareSameQuestions(rows, ME)).toBeNull();
  });

  it("același model în ambele zile: variația rămâne", () => {
    const rows: EngineRow[] = ["p1", "p2"].flatMap((p) => [
      { promptId: p, intent: "produs", run: { provider: "claude", runDate: "2026-11-24", model: "claude-haiku-5-5", mentions: [] } },
      { promptId: p, intent: "produs", run: { provider: "claude", runDate: "2026-11-28", model: "claude-haiku-5-5", mentions: [{ domain: ME, position: 1 }] } },
    ]);
    expect(compareSameQuestions(rows, ME)?.delta).toBe(100);
  });
});
