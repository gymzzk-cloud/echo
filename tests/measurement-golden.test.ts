import { afterEach, describe, expect, it, vi } from "vitest";
import { askSpans, extractMentions } from "@/core/ai/extract";
import { mergeOwnMentions } from "@/core/own-mentions";
import { howMeasured, perEngine, storePosition, wilsonRange, type EngineRow } from "@/core/engine-view";
import { chatgpt } from "@/core/ai/live";
import { answeredWithoutSearch, type KnownStore } from "@/core/ai/types";
import type { Mention } from "@/db/schema";

/**
 * KNOWLEDGE B69: auditul complet al măsurării, pe răspunsurile reale salvate pe producție pentru ShopExpert RO, 28.11.2026
 * (ChatGPT gpt-5-mini, Gemini, Claude). Fiecare caz e un răspuns real, scurtat, citit de mână; rezultatul așteptat e cel
 * citit de om. Dacă un test pică, cifrele din panou s-ar schimba pe aceleași răspunsuri: verifică regula, nu testul.
 */
const ME = "shopexpert.com";
const stores: KnownStore[] = [
  { domain: ME, name: "ShopExpert RO" },
  { domain: "shopexpert.ro", name: "shopexpert.ro" },
  { domain: "emag.ro", name: "eMAG" },
  { domain: "dedeman.ro", name: "Dedeman" },
  { domain: "leroymerlin.ro", name: "Leroy Merlin" },
  { domain: "hornbach.ro", name: "Hornbach" },
  { domain: "evomag.ro", name: "evoMAG" },
  { domain: "hardlineconstruct.ro", name: "Hardlineconstruct" },
  { domain: "atelierultau.ro", name: "Atelierultau" },
  { domain: "zivtool.ro", name: "Zivtool" },
];
// Ca pe producție după B67: shopexpert.ro e declarat în Setări ca adresă a aceluiași magazin.
const world = { stores, products: [], ownDomains: [ME, "shopexpert.ro"] };
const mine = (ms: Mention[]) => mergeOwnMentions(ms, ME, ["shopexpert.ro"]);
const domains = (ms: { domain: string }[]) => ms.map((m) => m.domain);
const src = (...urls: string[]) => urls.map((url) => ({ url }));

describe("ChatGPT, 28.11: numele scris „shopExpert” (cu s mic) e magazinul", () => {
  // „de unde cumpăr Bosch GWS 750 S”: lipsa ta era numărată, deși ChatGPT te numea în lista magazinelor specializate.
  const text = [
    "Poți cumpăra polizorul unghiular Bosch GWS 750 S în mai multe locuri din România:",
    "- Retaileri de bricolaj și scule: Leroy Merlin, Dedeman, Hornbach. ([pretarena.ro](https://pretarena.ro/ro/product/x?utm_source=openai))",
    "- Magazine specializate şi distribuitori locali de scule (ex.: Evostore, Pentagon, etalonmag, shopExpert) — au adesea stoc. ([evostore.ro](https://www.evostore.ro/polizor?utm_source=openai))",
  ].join("\n");
  it("te numește", () => {
    const ms = mine(extractMentions(text, src("https://pretarena.ro/ro/product/x", "https://www.evostore.ro/polizor"), world, "de unde cumpăr Bosch GWS 750 S Polizor unghiular", "RO"));
    expect(domains(ms)).toContain(ME);
  });
  it("„scule” scris obișnuit tot nu devine magazinul scule.ro", () => {
    const w = { ...world, stores: [...stores, { domain: "scule.ro", name: "scule.ro" }] };
    expect(domains(extractMentions("Caută la magazine de scule electrice.", [], w, "q", "RO"))).not.toContain("scule.ro");
  });
});

describe("ChatGPT, 28.11: magazinele din întrebările AI-ului către cumpărător nu sunt recomandări", () => {
  it("„Dacă vrei, pot: - verifica la un magazin anume (eMAG, Dedeman…)” (Bosch GSR 18V-65)", () => {
    const text = [
      "Iată prețurile curente găsite pentru Bosch GSR 18V-65:",
      "- Variante „solo”: în jur de 499–649 lei. ([discount.ro](https://discount.ro/p/gsr-18v-65?utm_source=openai))",
      "",
      "Dacă vrei, pot:",
      "- Verifica disponibilitatea/prețul exact la un magazin anume (eMAG, Dedeman, Evomag, Forit etc.) — spune-mi magazinele care te interesează; sau",
      "- Să caut cel mai mic preț azi pentru varianta exactă.",
    ].join("\n");
    const ms = extractMentions(text, src("https://discount.ro/p/gsr-18v-65"), world, "Bosch GSR 18V-65 Mașină de găurit preț", "RO");
    expect(domains(ms)).not.toContain("emag.ro");
    expect(domains(ms)).not.toContain("dedeman.ro");
    expect(domains(ms)).not.toContain("evomag.ro");
  });

  it("o întrebare de clarificare („Ai vreo preferință de magazin (ex: eMAG, Dedeman…)?”) nu numește pe nimeni (Makita DF002GA201)", () => {
    const text = [
      "Perfect — pot să te ajut să o cumperi. Câteva întrebări rapide:",
      "1. Vrei produsul nou sau e ok și unul resigilat?",
      "3. Ai vreo preferință de magazin (ex: eMAG, Dedeman, magazin specializat scule) sau vrei cel mai bun preț indiferent de magazin?",
    ].join("\n");
    expect(extractMentions(text, [], world, "vreau să cumpăr Makita DF002GA201", "RO")).toEqual([]);
  });

  it("Bosch GBH 18V-22: shopexpert.ro citat rămâne „tu”; magazinele din întrebarea de la final nu apar", () => {
    const text = [
      "Pe scurt (exemple găsite în verificarea mea):",
      "- Variante „standard”: între 928 lei și 1.375 lei. ([discount.ro](https://discount.ro/p/gbh-18v-22?utm_source=openai))",
      "- O ofertă cu kit apare la ~1.565 lei într-un magazin listat. ([shopexpert.ro](https://www.shopexpert.ro/shop/produs/245434?utm_source=openai))",
      "",
      "Spune-mi:",
      "- Care variantă vrei (solo / kit / X)?",
      "- Vrei doar cel mai mic preț sau preferi magazine cunoscute din România (e.g. Leroy Merlin, eMAG, Shopexpert)?",
    ].join("\n");
    const ms = mine(extractMentions(text, src("https://discount.ro/p/gbh-18v-22", "https://www.shopexpert.ro/shop/produs/245434"), world, "Bosch GBH 18V-22 Ciocan rotopercutor Li-Ion preț", "RO"));
    expect(domains(ms)).toContain(ME);
    expect(domains(ms)).not.toContain("leroymerlin.ro");
    expect(domains(ms)).not.toContain("emag.ro");
  });

  it("Gemini, GWS 18V-11: un sfat („Verificați ofertele pe eMAG, Dedeman”) nu e întrebare: rămâne mențiune", () => {
    const text = "*Verificați disponibilitatea și ofertele actuale pe magazine precum eMAG, Dedeman sau la distribuitorii autorizați Bosch Professional.*";
    expect(domains(extractMentions(text, [], world, "Bosch GWS 18V-11 preț", "RO"))).toEqual(["emag.ro", "dedeman.ro"]);
  });

  it("Gemini, GSR 18V-65: lista „Unde se găsește” te numește", () => {
    const text = "### 3. Unde se găsește\n* Magazine mari de bricolaj: Dedeman, Hornbach, Leroy Merlin\n* Platforme online și distribuitori autorizați: eMAG, Atelierul Tău, ShopExpert, Forit, etc.";
    expect(domains(extractMentions(text, [], world, "Bosch GSR 18V-65 preț", "RO"))).toContain(ME);
  });

  it("un rând cu link nu e niciodată întrebare, chiar dacă se termină cu „?”", () => {
    const text = "Ai văzut oferta Dedeman? ([dedeman.ro](https://www.dedeman.ro/p/1?utm_source=openai))";
    expect(askSpans(text)).toEqual([]);
  });

  it("o recomandare după o întrebare scurtă rămâne recomandare („Cel mai ieftin? Dedeman, la 438 lei.”)", () => {
    expect(domains(extractMentions("Cel mai ieftin? Dedeman, la 438 lei.", [], world, "q", "RO"))).toEqual(["dedeman.ro"]);
  });
});

describe("locul tău se numără printre magazine, nu printre comparatoare și producători", () => {
  // ChatGPT, Bosch GCM 305-216 S: Hardlineconstruct, Atelierultau, discount.ro, apoi shopexpert.ro → locul 3 printre magazine.
  const ms: Mention[] = [
    { domain: "hardlineconstruct.ro", position: 1 }, { domain: "atelierultau.ro", position: 2 },
    { domain: "discount.ro", position: 3 }, { domain: ME, position: 4 },
  ];
  it("storePosition sare peste discount.ro", () => {
    expect(storePosition(ms, ms[3], new Set(["discount.ro"]))).toBe(3);
  });
  it("cardul arată locul printre magazine", () => {
    const rows: EngineRow[] = [{ promptId: "p1", intent: "produs", run: { provider: "chatgpt", runDate: "2026-11-28", mentions: ms, model: "gpt-5-mini" } }];
    const [e] = perEngine(rows, [], ME, [], ["discount.ro"]);
    expect(e.avgPosition).toBe(3);
  });
});

describe("cât de sigură e cifra (o întrebare pusă o dată)", () => {
  it("ChatGPT 4 din 25: între 6% și 35%", () => {
    expect(wilsonRange(4, 25)).toEqual({ low: 6, high: 35 });
  });
  it("cazuri limită: 0 răspunsuri, 0 din N, N din N", () => {
    expect(wilsonRange(0, 0)).toEqual({ low: 0, high: 100 });
    expect(wilsonRange(0, 28).low).toBe(0);
    expect(wilsonRange(28, 28).high).toBe(100);
  });
  it("cardul are intervalul și „cum am măsurat” cu modelul", () => {
    const rows: EngineRow[] = Array.from({ length: 25 }, (_, i) => ({
      promptId: `p${i}`, intent: "produs",
      run: { provider: "chatgpt", runDate: "2026-11-28", model: i === 0 ? "gpt-5-mini (fără căutare)" : "gpt-5-mini", mentions: i < 4 ? [{ domain: ME, position: 1 }] : [] },
    }));
    const [e] = perEngine(rows, [], ME);
    expect(e.visibility).toBe(16);
    expect(e.range).toEqual({ low: 6, high: 35 });
    expect(e.models).toEqual(["gpt-5-mini"]);
    expect(e.noSearch).toBe(1);
    expect(howMeasured(e)).toContain("căutare pe web obligatorie");
    expect(howMeasured(e)).toContain("gpt-5-mini");
  });
});

describe("ChatGPT prin API: căutare obligatorie și marcaj când n-a căutat", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  const reply = (output: unknown[]) => new Response(JSON.stringify({ output, usage: { input_tokens: 10, output_tokens: 20 } }), { status: 200 });
  const message = { type: "message", content: [{ type: "output_text", text: "Vrei varianta solo sau kit?", annotations: [] }] };

  it("cere căutarea (tool_choice „required”) și locația țării", async () => {
    vi.stubEnv("OPENAI_API_KEY", "k");
    const f = vi.fn(async (_url: string, _init: RequestInit) => reply([{ type: "web_search_call", status: "completed" }, message]));
    vi.stubGlobal("fetch", f);
    const out = await chatgpt.run({ query: "Makita DHR241Z Ciocan rotopercutor preț", language: "ro", country: "RO" });
    const body = JSON.parse(String(f.mock.calls[0][1].body));
    expect(body.tool_choice).toBe("required");
    expect(body.tools[0].user_location.country).toBe("RO");
    expect(answeredWithoutSearch(out.model)).toBe(false);
  });

  it("un răspuns fără niciun web_search_call e marcat „fără căutare” (se socotește cu etichetă și se reîntreabă)", async () => {
    vi.stubEnv("OPENAI_API_KEY", "k");
    vi.stubGlobal("fetch", vi.fn(async () => reply([message])));
    const out = await chatgpt.run({ query: "Makita DHR241Z Ciocan rotopercutor preț", language: "ro", country: "RO" });
    expect(answeredWithoutSearch(out.model)).toBe(true);
  });
});
