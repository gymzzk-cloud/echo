import { describe, expect, it } from "vitest";
import { competitionView, fixList, missedAnswers, rivalWins, shareByEngine, type GapRow } from "@/core/ai-gaps";

const ME = "shopexpert.com";
const row = (o: { p: string; provider?: string; day?: string; intent?: string; mentions?: { domain: string; position: number; name?: string }[]; sources?: { url: string; cited?: boolean }[]; model?: string; productId?: string | null }): GapRow => ({
  promptId: o.p, intent: o.intent ?? "produs", prompt: `întrebare ${o.p}`, productId: o.productId ?? null,
  run: { provider: o.provider ?? "chatgpt", runDate: o.day ?? "2026-12-10", mentions: o.mentions ?? [], sources: o.sources ?? [], model: o.model ?? "gpt-5-mini" },
});
const ctx = { domain: ME, ownDomains: ["shopexpert.ro"], excluded: ["bosch-professional.com"] };

describe("missedAnswers: motivul vine din sursele AI-ului", () => {
  it("pagina ta găsită, dar alt magazin recomandat → own-uncited (și adresa veche contează ca a ta)", () => {
    const r = row({ p: "a", provider: "claude", model: "claude-haiku-5-5", mentions: [{ domain: "emag.ro", position: 1 }], sources: [{ url: "https://www.shopexpert.ro/ro/x", cited: false }, { url: "https://emag.ro/p", cited: true }] });
    const { misses } = missedAnswers([r], ctx);
    expect(misses).toHaveLength(1);
    expect(misses[0].cause).toBe("own-uncited");
    expect(misses[0].ownUrl).toBe("https://www.shopexpert.ro/ro/x");
  });

  it("comparator citat → comparator, grupat pe domeniul de bază", () => {
    const r = row({ p: "b", mentions: [{ domain: "dedeman.ro", position: 1 }], sources: [{ url: "https://polizor.compari.ro/x" }, { url: "https://dedeman.ro/p" }] });
    const { misses } = missedAnswers([r], ctx);
    expect(misses[0].cause).toBe("comparator");
    expect(misses[0].comparators[0]).toEqual({ domain: "compari.ro", url: "https://polizor.compari.ro/x" });
  });

  it("pagina concurentului citată → rival-page; fără nicio pagină a ta → not-found", () => {
    const a = row({ p: "c", mentions: [{ domain: "dedeman.ro", position: 1 }], sources: [{ url: "https://dedeman.ro/p" }] });
    const b = row({ p: "d", mentions: [{ domain: "dedeman.ro", position: 1 }], sources: [{ url: "https://wikipedia.org/x" }] });
    const { misses } = missedAnswers([a, b], ctx);
    expect(misses.map((m) => m.cause)).toEqual(["rival-page", "not-found"]);
  });

  it("nu socotește: unde apari, întrebările despre magazin, răspunsurile fără niciun magazin, producătorii", () => {
    const rows = [
      row({ p: "e", mentions: [{ domain: ME, position: 2 }, { domain: "emag.ro", position: 1 }], sources: [{ url: "https://emag.ro/p" }] }),
      row({ p: "f", intent: "brand", mentions: [{ domain: "emag.ro", position: 1 }], sources: [{ url: "https://emag.ro/p" }] }),
      row({ p: "g", mentions: [], sources: [{ url: "https://wikipedia.org/x" }] }),
      row({ p: "h", mentions: [{ domain: "bosch-professional.com", position: 1 }], sources: [{ url: "https://bosch-professional.com/x" }] }),
    ];
    expect(missedAnswers(rows, ctx)).toEqual({ misses: [], unverifiable: 0 });
  });

  it("fără surse salvate sau fără căutare pe web → nu am putut verifica, fără motiv inventat", () => {
    const rows = [
      row({ p: "i", mentions: [{ domain: "emag.ro", position: 1 }], sources: [] }),
      row({ p: "j", model: "gpt-5-mini (fără căutare)", mentions: [{ domain: "emag.ro", position: 1 }], sources: [{ url: "https://emag.ro/p" }] }),
    ];
    expect(missedAnswers(rows, ctx)).toEqual({ misses: [], unverifiable: 2 });
  });

  it("doar ultimul răspuns la fiecare întrebare: un răspuns vechi pierdut nu mai contează dacă azi apari", () => {
    const rows = [
      row({ p: "k", day: "2026-12-01", mentions: [{ domain: "emag.ro", position: 1 }], sources: [{ url: "https://emag.ro/p" }] }),
      row({ p: "k", day: "2026-12-08", mentions: [{ domain: ME, position: 1 }], sources: [{ url: "https://shopexpert.com/p" }] }),
    ];
    expect(missedAnswers(rows, ctx).misses).toHaveLength(0);
  });
});

describe("fixList", () => {
  it("grupează pe motiv și site, cele mai multe răspunsuri întâi, fiecare răspuns o singură dată", () => {
    const rows = [
      row({ p: "1", mentions: [{ domain: "dedeman.ro", position: 1 }], sources: [{ url: "https://dedeman.ro/1" }] }),
      row({ p: "2", provider: "gemini", mentions: [{ domain: "dedeman.ro", position: 1 }], sources: [{ url: "https://dedeman.ro/2" }] }),
      row({ p: "3", mentions: [{ domain: "emag.ro", position: 1 }], sources: [{ url: "https://discount.ro/x" }, { url: "https://emag.ro/3" }] }),
    ];
    const list = fixList(missedAnswers(rows, ctx).misses);
    expect(list.map((f) => [f.kind, f.domain, f.answers])).toEqual([["rival-page", "dedeman.ro", 2], ["comparator", "discount.ro", 1]]);
    expect(list[0].providers).toEqual(["chatgpt", "gemini"]);
    expect(list[1].questions[0].url).toBe("https://discount.ro/x");
  });
  it("aceeași întrebare pierdută la mai multe AI-uri apare o dată, cu toate AI-urile", () => {
    const rows = ["chatgpt", "claude"].map((provider) => row({ p: "9", provider, mentions: [{ domain: "dedeman.ro", position: 1 }], sources: [{ url: "https://dedeman.ro/9", cited: true }] }));
    const [f] = fixList(missedAnswers(rows, ctx).misses);
    expect(f.answers).toBe(2);
    expect(f.questions).toHaveLength(1);
    expect(f.questions[0].providers).toEqual(["chatgpt", "claude"]);
  });
  it("fără răspunsuri pierdute → listă goală", () => expect(fixList([])).toEqual([]));
});

describe("concurenți pe aceleași răspunsuri ca și cardurile", () => {
  const rows = [
    row({ p: "1", mentions: [{ domain: "emag.ro", position: 1, name: "eMAG" }], sources: [{ url: "https://emag.ro/1" }] }),
    row({ p: "2", mentions: [{ domain: "emag.ro", position: 1 }, { domain: ME, position: 2 }], sources: [] }),
    row({ p: "3", mentions: [{ domain: ME, position: 1 }, { domain: "emag.ro", position: 2 }] }),
    row({ p: "1", provider: "claude", mentions: [{ domain: ME, position: 1 }] }),
  ];
  it("shareByEngine: % pe ultimul răspuns al fiecărui AI", () => {
    expect(shareByEngine(rows, [ME, "emag.ro"])).toEqual([
      { provider: "chatgpt", answers: 3, share: { [ME]: 67, "emag.ro": 100 } },
      { provider: "claude", answers: 1, share: { [ME]: 100, "emag.ro": 0 } },
    ]);
  });
  it("rivalWins: întâi unde lipsești, cu pagina lui citată; nu și unde ești înaintea lui", () => {
    const w = rivalWins(rows, ME, "emag.ro");
    expect(w.map((x) => [x.promptId, x.youMissing, x.url])).toEqual([["1", true, "https://emag.ro/1"], ["2", false, null]]);
  });
  it("competitionView: clasament, grafic și dovezi pentru cei care te întrec", () => {
    const c = competitionView(rows, ME, []);
    expect(c.report.rivals[0]).toMatchObject({ domain: "emag.ro", beats: 2 });
    expect(c.wins[0]).toMatchObject({ domain: "emag.ro", total: 2 });
    expect(c.chart[0].share).toHaveProperty("emag.ro");
  });
  it("niciun răspuns → nimic", () => {
    const c = competitionView([], ME, []);
    expect(c.chart).toEqual([]);
    expect(c.wins).toEqual([]);
  });
});
