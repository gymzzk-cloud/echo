import { describe, expect, it } from "vitest";
import { citedSources, extractMentions, runMentions } from "@/core/ai/extract";
import { perEngine, recommendedNow, compareSameQuestions, type EngineRow } from "@/core/engine-view";
import type { KnownStore } from "@/core/ai/types";

/**
 * KNOWLEDGE B66: auditul de pe producție (ShopExpert RO, 28.11.2026) pe răspunsurile din 24.11.
 * Fiecare caz de mai jos e un răspuns real, scurtat, socotit greșit atunci.
 */
const ME = "shopexpert.com";
const stores: KnownStore[] = [
  { domain: ME, name: "ShopExpert RO" },
  { domain: "shopexpert.ro", name: "shopexpert.ro" },
  { domain: "dedeman.ro", name: "Dedeman" },
  { domain: "sculeprime.ro", name: "Sculeprime" },
];
const world = { stores, products: [], ownDomains: [ME] };
const domains = (ms: { domain: string }[]) => ms.map((m) => m.domain);

describe("Claude: rezultatele căutării necitate nu sunt recomandări", () => {
  it("un magazin doar găsit în căutare (necitat, nenumit) nu te recomandă", () => {
    const sources = [
      { url: "https://www.dedeman.ro/p/1", cited: true },
      { url: "https://www.shopexpert.com/ro/bosch/gws-12-125-s", cited: false },
    ];
    const ms = extractMentions("Dedeman are polizorul la 438,99 lei.", sources, world, "Bosch GWS 12-125 S preț", "RO");
    expect(domains(ms)).toEqual(["dedeman.ro"]);
  });

  it("aceeași sursă, citată, rămâne o recomandare", () => {
    const sources = [{ url: "https://www.shopexpert.com/ro/bosch/gws-12-125-s", cited: true }];
    expect(domains(extractMentions("Am găsit două prețuri.", sources, world, "q", "RO"))).toContain(ME);
  });

  it("rulările Claude vechi (fără marcaj) au ca surse doar rezultatele căutării: le socotim necitate", () => {
    const old = [{ url: "https://www.shopexpert.com/ro/x" }];
    expect(citedSources(old, "claude")).toEqual([{ url: "https://www.shopexpert.com/ro/x", cited: false }]);
    // ChatGPT dă doar citările (url_citation): rămân citate.
    expect(citedSources(old, "chatgpt")).toEqual(old);
    const run = { answer: "Prețuri între 307 și 410 lei.", sources: old, model: "claude-haiku-5-5", provider: "claude", query: "q", language: "ro" };
    expect(runMentions(run, world)).toEqual([]);
  });
});

describe("numele mărcii fără adresă merge la site-ul citit de AI", () => {
  // Claude, DTD157Z: „**Shopexpert:** o ofertă promoțională de 449 lei”, singura sursă ShopExpert fiind www.shopexpert.ro.
  const text = "- **Sculeprime:** 488 Lei.\n- **Shopexpert:** o ofertă promoțională de 449 lei.";
  it("doar shopexpert.ro în surse → e shopexpert.ro, nu magazinul analizat", () => {
    const ms = extractMentions(text, [{ url: "https://www.shopexpert.ro/shop/fisa_produs/1", cited: false }, { url: "https://www.sculeprime.ro/x", cited: true }], world, "Makita DTD157Z preț", "RO");
    expect(domains(ms)).toContain("shopexpert.ro");
    expect(domains(ms)).not.toContain(ME);
  });

  it("shopexpert.com în surse → e magazinul analizat, nu și shopexpert.ro", () => {
    const ms = extractMentions(text, [{ url: "https://www.shopexpert.com/ro/makita/dtd157z", cited: false }], world, "Makita DTD157Z preț", "RO");
    expect(domains(ms)).toContain(ME);
    expect(domains(ms)).not.toContain("shopexpert.ro");
  });

  it("fără nicio sursă → rămâne magazinul analizat (o singură dată, nu pe ambele site-uri)", () => {
    const ms = extractMentions(text, [], world, "Makita DTD157Z preț", "RO");
    expect(domains(ms).filter((d) => d.startsWith("shopexpert"))).toEqual([ME]);
  });
});

describe("întrebările despre magazin nu intră în „te recomandă”", () => {
  const row = (promptId: string, intent: string, mentions: { domain: string; position: number }[], runDate = "2026-11-24"): EngineRow =>
    ({ promptId, intent, run: { provider: "chatgpt", runDate, mentions } });
  // ChatGPT, 24.11: singura „apariție” era la „ShopExpert păreri clienți”, unde răspunsul doar întreba ce vrei.
  const rows = [
    row("brand", "brand", [{ domain: ME, position: 1 }]),
    row("p1", "produs", [{ domain: "dedeman.ro", position: 1 }]),
    row("p2", "produs", [{ domain: "shopexpert.ro", position: 1 }]),
  ];

  it("ChatGPT: 0 din 2 întrebări de produs, nu 1 din 3", () => {
    const [chatgpt] = perEngine(rows, [], ME);
    expect(chatgpt.hits).toBe(0);
    expect(chatgpt.answers).toBe(2);
    expect(recommendedNow(rows, ME)).toEqual({ hits: 0, total: 2, pct: 0 });
  });

  it("arată separat când marca apare pe alt site al ei", () => {
    const [chatgpt] = perEngine(rows, [], ME);
    expect(chatgpt.sister).toEqual({ domain: "shopexpert.ro", answers: 1 });
  });

  it("variația pe aceleași întrebări nu folosește întrebările despre magazin", () => {
    const two = [...rows, row("brand", "brand", [], "2026-11-23"), row("p1", "produs", [], "2026-11-23"), row("p2", "produs", [], "2026-11-23")];
    expect(compareSameQuestions(two, ME)?.prompts).toBe(2);
  });
});

describe("Gemini fără căutare: se socotește, cu etichetă (KNOWLEDGE A57)", () => {
  it("cardul numără răspunsurile date fără căutare, dar le păstrează în procente", () => {
    const rows: EngineRow[] = [
      { promptId: "p1", intent: "produs", run: { provider: "gemini", runDate: "2026-11-28", model: "gemini-3-flash-preview (fără căutare)", mentions: [{ domain: ME, position: 1 }] } },
      { promptId: "p2", intent: "produs", run: { provider: "gemini", runDate: "2026-11-28", model: "gemini-3-flash-preview", mentions: [] } },
    ];
    const [gemini] = perEngine(rows, [], ME);
    expect(gemini.noSearch).toBe(1);
    expect(gemini.hits).toBe(1);
    expect(gemini.answers).toBe(2);
  });
});
