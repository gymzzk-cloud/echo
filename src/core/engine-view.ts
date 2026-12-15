import type { Mention } from "@/db/schema";
import { PROVIDERS } from "./ai/types";
import { rankRivals } from "./rivals";
import { sentimentBoard } from "./ai/sentiment";
import { isSisterSite } from "./ai/lookalike";
import { answeredWithoutSearch, NO_SEARCH_SUFFIX } from "./ai/types";

/**
 * „Pe fiecare AI”: cum te prezintă fiecare AI, unul lângă altul, din răspunsurile deja salvate (fără apeluri AI).
 * Funcții pure, testate în tests/engine-view.test.ts. Citirile din bază sunt în engine-view-read.ts.
 */

export type EngineRow = { promptId: string; intent?: string | null; run: { provider: string; runDate: string; mentions: unknown; model?: string | null } };

/**
 * Întrebările despre magazin („ShopExpert păreri clienți”) au numele magazinului în întrebare: AI-ul îl repetă,
 * deci nu e o recomandare. Ele contează la ton și reputație, nu la „te recomandă în X din N” (KNOWLEDGE B66).
 */
export const countsAsRecommendation = (r: { intent?: string | null }) => r.intent !== "brand";
export type EngineFailure = { provider: string; runDate: string; reason: string };
/** Cifrele de produs salvate de worker (`product_ai_stats`), pe fiecare AI. */
export type EngineProducts = { provider: string; named: number; wrongPrice: number };

export type EngineView = {
  provider: string;
  /** Răspunsuri primite în perioadă (fără cele eșuate). */
  answers: number;
  /** Răspunsuri care te numesc. */
  hits: number;
  /** % din răspunsuri care te numesc. */
  visibility: number;
  avgPosition: number | null;
  /**
   * Variația (puncte procentuale) pe ACELEAȘI întrebări: ultima zi față de cea mai recentă zi dinainte care are întrebări comune.
   * null dacă nu există o zi comparabilă (o singură zi sau alte întrebări în fiecare zi): altfel am compara mere cu pere.
   */
  delta: number | null;
  /** Pe ce se bazează variația: ziua de comparație și câte întrebări comune. */
  deltaBase: SameQuestions | null;
  /** Au fost mai multe zile, dar fără întrebări comune: variația nu se poate calcula. */
  deltaUnavailable: boolean;
  lastDay: string | null;
  /** Magazinul care apare cel mai des la acest AI, altul decât tine, și cât de des. */
  leader: { domain: string; name: string; visibility: number } | null;
  /** Magazinul care te întrece cel mai des (apare când lipsești sau înaintea ta). */
  instead: { name: string; times: number } | null;
  /** Tonul față de tine: −100…+100, null = prea puține păreri. */
  tone: number | null;
  named: number;
  wrongPrice: number;
  /** Ultima încercare a eșuat: motivul (nu înseamnă „nu te recomandă”). */
  failure: string | null;
  /** Ultima rulare a eșuat la majoritatea întrebărilor: cifrele vechi nu se arată (B72). */
  stale: StaleRun | null;
  /**
   * Alt site cu aceeași marcă (shopexpert.ro pentru shopexpert.com) și în câte răspunsuri apare el, dar nu tu:
   * marca e recomandată, însă cumpărătorul e trimis pe celălalt site (KNOWLEDGE B66). null dacă nu apare.
   */
  sister: { domain: string; answers: number } | null;
  /** Câte din răspunsurile de pe card au venit fără căutare pe web (din memoria modelului). Se socotesc, cu etichetă. */
  noSearch: number;
  /**
   * Cât de sigură e cifra: intervalul în care e, foarte probabil, procentul real (Wilson, 95%), pentru că fiecare întrebare
   * e pusă o dată și un AI cu căutare pe web răspunde puțin altfel de la o zi la alta (KNOWLEDGE B69).
   * Ex. ChatGPT 4 din 25: între 6% și 35%. Un salt de câteva procente între rulări intră de obicei în acest interval.
   */
  range: { low: number; high: number };
  /** Modelele care au dat răspunsurile de pe card (ex. „gpt-5-mini”), pentru rândul „Cum am măsurat”. */
  models: string[];
};

/**
 * Intervalul Wilson (95%) pentru `hits` din `n`, în procente rotunjite. n = 0 → 0–100.
 * Funcție pură, testată în tests/measurement-golden.test.ts.
 */
export function wilsonRange(hits: number, n: number): { low: number; high: number } {
  if (!n) return { low: 0, high: 100 };
  const z = 1.96, p = hits / n, z2 = z * z;
  const mid = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { low: Math.max(0, Math.round((mid - half) * 100)), high: Math.min(100, Math.round((mid + half) * 100)) };
}

/**
 * Locul magazinului printre MAGAZINE: comparatoarele (discount.ro), producătorii (Bosch Professional) și site-urile care nu vând,
 * numite înaintea lui, nu-l împing mai jos (KNOWLEDGE B69). `excluded` = notRivals() de pe pagină.
 */
export function storePosition(mentions: Mention[], me: Mention, excluded: ReadonlySet<string>) {
  return 1 + mentions.filter((m) => m.position < me.position && m.domain !== me.domain && !excluded.has(m.domain)).length;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const pct = (a: number, b: number) => (b ? Math.round((a * 100) / b) : 0);

/**
 * Starea de acum, aceeași definiție pe toate paginile (KNOWLEDGE B61): cel mai recent răspuns al fiecărui AI
 * la fiecare întrebare din lista curentă. „Te recomandă în X din N” = X răspunsuri care te numesc din aceste N.
 */
export function latestAnswers<T extends { promptId: string; run: { provider: string; runDate: string } }>(rows: T[]): T[] {
  const latest = new Map<string, T>();
  for (const r of rows) {
    const k = `${r.run.provider}|${r.promptId}`;
    const prev = latest.get(k);
    if (!prev || prev.run.runDate <= r.run.runDate) latest.set(k, r);
  }
  return [...latest.values()];
}

/** X din N răspunsuri (cele mai recente pe fiecare întrebare și AI) care numesc magazinul. */
export function recommendedNow(rows: { promptId: string; intent?: string | null; run: { provider: string; runDate: string; mentions: unknown } }[], domain: string) {
  const now = latestAnswers(rows.filter(countsAsRecommendation));
  const hits = now.filter((r) => ((r.run.mentions as Mention[]) ?? []).some((m) => m.domain === domain)).length;
  return { hits, total: now.length, pct: pct(hits, now.length) };
}

/** Comparația a două zile pe aceleași întrebări. */
export type SameQuestions = { from: string; to: string; prompts: number; fromVis: number; toVis: number; delta: number };

/** Cel puțin atâtea întrebări comune ca două zile să se poată compara. */
export const MIN_COMMON_PROMPTS = 2;

/**
 * Compară două zile doar pe întrebările puse în ambele (KNOWLEDGE B58): lista de întrebări se schimbă (intenție de cumpărare,
 * produse focus noi), iar o zi cu alte întrebări nu spune dacă AI-ul te arată mai rar. Cheia unei întrebări e AI + întrebare.
 * `mode` „last”: ultima zi față de cea mai recentă zi dinainte comparabilă (variația de pe card);
 * „first”: prima zi comparabilă cu ultima (ce s-a schimbat de la început).
 */
export function compareSameQuestions(rows: EngineRow[], domain: string, mode: "last" | "first" = "last"): SameQuestions | null {
  const byDay = new Map<string, Map<string, boolean>>();
  // Se compară doar răspunsuri de la același model, cu sau fără căutare la fel: altfel diferența ar veni din model,
  // nu din magazin (ex. Gemini trecut singur pe Flash-Lite fără căutare, KNOWLEDGE B68).
  const models = new Map<string, Map<string, string>>();
  for (const r of rows.filter(countsAsRecommendation)) {
    const key = `${r.run.provider}|${r.promptId}`;
    const hit = ((r.run.mentions as Mention[]) ?? []).some((m) => m.domain === domain);
    const day = byDay.get(r.run.runDate) ?? new Map<string, boolean>();
    day.set(key, (day.get(key) ?? false) || hit);
    byDay.set(r.run.runDate, day);
    const dm = models.get(r.run.runDate) ?? new Map<string, string>();
    dm.set(key, r.run.model ?? "");
    models.set(r.run.runDate, dm);
  }
  const modelOf = (day: string, key: string) => models.get(day)?.get(key) ?? "";
  const days = [...byDay.keys()].sort();
  if (days.length < 2) return null;
  const to = days.at(-1)!;
  const last = byDay.get(to)!;
  const candidates = mode === "last" ? days.slice(0, -1).reverse() : days.slice(0, -1);
  for (const from of candidates) {
    const prev = byDay.get(from)!;
    const common = [...last.keys()].filter((k) => prev.has(k) && modelOf(from, k) === modelOf(to, k));
    if (common.length < MIN_COMMON_PROMPTS) continue;
    const fromVis = pct(common.filter((k) => prev.get(k)).length, common.length);
    const toVis = pct(common.filter((k) => last.get(k)).length, common.length);
    return { from, to, prompts: common.length, fromVis, toVis, delta: toVis - fromVis };
  }
  return null;
}

/** Ultima rulare a unui AI a eșuat (la cel puțin jumătate din întrebări): ziua, câte au eșuat din câte și motivul. */
export type StaleRun = { provider: string; day: string; failed: number; asked: number; reason: string };

/**
 * AI-urile a căror ultimă rulare a eșuat (ZoZo, 15.12.2026, B72: „dacă a oprit și nu a mers, nu trebuia să afișeze rezultatele
 * acelea, ci să spună problema mai întâi”). Rezultatele lor mai vechi nu se mai arată ca actuale nicăieri (carduri, grafic,
 * „ce poți face”, concurenți, Acasă) până la o rulare reușită. Un eșec la câteva întrebări din multe nu blochează AI-ul.
 */
export function staleProviders(rows: { promptId: string; run: { provider: string; runDate: string } }[], failed: EngineFailure[]): Map<string, StaleRun> {
  const lastOk = new Map<string, string>();
  for (const r of rows) if ((lastOk.get(r.run.provider) ?? "") < r.run.runDate) lastOk.set(r.run.provider, r.run.runDate);
  const lastFail = new Map<string, EngineFailure>();
  for (const f of failed) if ((lastFail.get(f.provider)?.runDate ?? "") < f.runDate) lastFail.set(f.provider, f);
  const out = new Map<string, StaleRun>();
  for (const [provider, f] of lastFail) {
    if (f.runDate < (lastOk.get(provider) ?? "")) continue;
    const bad = failed.filter((x) => x.provider === provider && x.runDate === f.runDate).length;
    const ok = rows.filter((r) => r.run.provider === provider && r.run.runDate === f.runDate).length;
    if (bad >= ok) out.set(provider, { provider, day: f.runDate, failed: bad, asked: bad + ok, reason: f.reason });
  }
  return out;
}

/** Cifrele pe fiecare AI. Ordinea: AI-urile care au răspuns, cele mai vizibile întâi; apoi cele care n-au putut fi întrebate. */
export function perEngine(allRows: EngineRow[], failed: EngineFailure[], domain: string, products: EngineProducts[] = [], excluded: string[] = []): EngineView[] {
  // Un AI a cărui ultimă rulare a eșuat nu-și mai arată cifrele vechi ca actuale (B72): cardul lui spune întâi problema.
  const staleMap = staleProviders(allRows, failed);
  const rows = allRows.filter((r) => !staleMap.has(r.run.provider));
  const byProvider = new Map<string, EngineRow[]>();
  for (const r of rows) {
    const list = byProvider.get(r.run.provider) ?? [];
    list.push(r);
    byProvider.set(r.run.provider, list);
  }
  const lastFailure = new Map<string, EngineFailure>();
  for (const f of failed) {
    const prev = lastFailure.get(f.provider);
    if (!prev || prev.runDate < f.runDate) lastFailure.set(f.provider, f);
  }
  const prod = new Map(products.map((p) => [p.provider, p]));
  const notStores = new Set(excluded);

  const out: EngineView[] = [];
  for (const { id } of PROVIDERS) {
    const every = byProvider.get(id) ?? [];
    // Cifrele de pe card: răspunsul cel mai recent la fiecare întrebare de produs (aceeași definiție ca pe Acasă).
    const all = every.filter(countsAsRecommendation);
    const rs = latestAnswers(all);
    const withBrand = latestAnswers(every);
    const fail = lastFailure.get(id);
    if (!rs.length && !fail) continue;
    let hits = 0, posSum = 0;
    const byDay = new Map<string, [number, number]>();
    for (const r of rs) {
      const ms = (r.run.mentions as Mention[]) ?? [];
      const me = ms.find((m) => m.domain === domain);
      const d = byDay.get(r.run.runDate) ?? [0, 0];
      d[1]++;
      if (me) { hits++; posSum += storePosition(ms, me, notStores); d[0]++; }
      byDay.set(r.run.runDate, d);
    }
    const days = [...new Set(all.map((r) => r.run.runDate))].sort();
    const lastDay = days.at(-1) ?? null;
    const deltaBase = compareSameQuestions(all, domain);
    const rivals = rs.length ? rankRivals(rs, domain, excluded) : null;
    const lead = rivals?.rivals.slice().sort((a, b) => b.appearances - a.appearances)[0];
    const beat = rivals?.rivals.find((r) => r.beats > 0);
    const sisterCount = new Map<string, number>();
    for (const r of rs) {
      const ds = ((r.run.mentions as Mention[]) ?? []).map((m) => m.domain);
      if (ds.includes(domain)) continue;
      for (const d of new Set(ds.filter((x) => isSisterSite(x, [domain])))) sisterCount.set(d, (sisterCount.get(d) ?? 0) + 1);
    }
    const sister = [...sisterCount].sort((a, b) => b[1] - a[1])[0];
    // Tonul vine și din întrebările despre magazin: acolo AI-ul spune cel mai des ce crede despre el.
    const tone = withBrand.length ? sentimentBoard(withBrand, [domain])[0].overall.score : null;
    // Eșecul contează doar dacă e mai nou decât ultimul răspuns bun (altfel AI-ul a răspuns între timp).
    const failure = fail && (!lastDay || fail.runDate >= lastDay) ? fail.reason : null;
    out.push({
      provider: id, answers: rs.length, hits, visibility: pct(hits, rs.length), avgPosition: hits ? round1(posSum / hits) : null,
      delta: deltaBase?.delta ?? null, deltaBase, deltaUnavailable: days.length > 1 && !deltaBase, lastDay,
      leader: lead && lead.appearances > 0 ? { domain: lead.domain, name: lead.name, visibility: pct(lead.appearances, rs.length) } : null,
      instead: beat ? { name: beat.name, times: beat.beats } : null,
      tone, named: prod.get(id)?.named ?? 0, wrongPrice: prod.get(id)?.wrongPrice ?? 0, failure, stale: staleMap.get(id) ?? null,
      sister: sister ? { domain: sister[0], answers: sister[1] } : null,
      noSearch: rs.filter((r) => answeredWithoutSearch(r.run.model)).length,
      range: wilsonRange(hits, rs.length),
      models: [...new Set(rs.map((r) => (r.run.model ?? "").replace(NO_SEARCH_SUFFIX, "")).filter(Boolean))].sort(),
    });
  }
  // Întâi AI-urile cu o problemă de rezolvat (ultima rulare eșuată), apoi cele care au răspuns, cele mai vizibile întâi.
  return out.sort((a, b) => Number(!!b.stale) - Number(!!a.stale) || Number(!!b.answers) - Number(!!a.answers) || b.visibility - a.visibility || b.answers - a.answers);
}

/** Verdictul de sus, într-o propoziție: câte AI-uri te recomandă, unde stai cel mai bine și unde lipsești. */
export function engineVerdict(list: EngineView[], label: (p: string) => string) {
  const asked = list.filter((e) => e.answers > 0);
  const yes = asked.filter((e) => e.hits > 0);
  const missing = asked.filter((e) => e.hits === 0).map((e) => label(e.provider));
  const best = [...yes].sort((a, b) => b.visibility - a.visibility)[0];
  if (!asked.length) return { headline: "Încă nu avem răspunsuri de la AI-uri în perioada aleasă.", best: null, missing };
  const hits = asked.reduce((n, e) => n + e.hits, 0);
  const total = asked.reduce((n, e) => n + e.answers, 0);
  const headline = yes.length
    ? `Te recomandă în ${hits} din ${total} răspunsuri (${pct(hits, total)}%), la ultima întrebare pusă fiecărui AI.`
    : asked.length === 1 ? `${label(asked[0].provider)} nu te recomandă încă.` : `Niciun AI dintre cele ${asked.length} întrebate nu te recomandă încă.`;
  return { headline, best: best ? { name: label(best.provider), visibility: best.visibility } : null, missing };
}

/** O măsurătoare zilnică salvată (`daily_stats`). */
export type DayStat = { day: string; provider: string; visibility: number; score: number };

/**
 * „Ce s-a schimbat de când folosești Echo”: prima măsurătoare față de ultima, total și pe fiecare AI.
 * Nu spunem că Echo a produs schimbarea; arătăm doar cifrele, ca să le poți verifica.
 */
export function progressSince(stats: DayStat[]) {
  const all = stats.filter((s) => s.provider === "all").sort((a, b) => a.day.localeCompare(b.day));
  const first = all[0] ?? null;
  const last = all.at(-1) ?? null;
  const perProvider: { provider: string; from: number; to: number; fromDay: string; toDay: string }[] = [];
  for (const { id } of PROVIDERS) {
    const ps = stats.filter((s) => s.provider === id).sort((a, b) => a.day.localeCompare(b.day));
    if (ps.length < 2) continue;
    perProvider.push({ provider: id, from: ps[0].visibility, to: ps.at(-1)!.visibility, fromDay: ps[0].day, toDay: ps.at(-1)!.day });
  }
  return {
    first, last,
    measurements: all.length,
    visibilityDelta: first && last && first.day !== last.day ? last.visibility - first.visibility : null,
    scoreDelta: first && last && first.day !== last.day ? last.score - first.score : null,
    perProvider: perProvider.sort((a, b) => (b.to - b.from) - (a.to - a.from)),
  };
}

/**
 * „Cum am măsurat”, pe scurt, pe fiecare AI: prin ce cale întrebăm și ce nu vede această cale față de aplicația pe care o
 * folosește cumpărătorul (KNOWLEDGE B69). Doar fapte despre setările din `src/core/ai/`, fără presupuneri despre aplicație.
 */
const HOW: Record<string, string> = {
  chatgpt: "prin API-ul OpenAI, cu căutare pe web obligatorie și locația România. Aplicația ChatGPT poate arăta în plus carduri de produs (din feed-urile magazinelor), pe care API-ul nu le întoarce, iar modelul din aplicație poate fi altul",
  claude: "prin API-ul Anthropic, cu căutare pe web; fără locație, pentru că API-ul nu acceptă România, deci întrebarea în română ține locul ei",
  gemini: "prin API-ul Google (Gemini Flash), cu căutare Google",
  perplexity: "prin API-ul Perplexity (Sonar), cu căutare pe web și locația România",
  grok: "prin API-ul xAI, cu căutare pe web",
  meta: "prin API-ul Meta, fără căutare pe web",
  aioverview: "din pagina de rezultate Google (google.ro, în română)",
  aimode: "din Google AI Mode (google.ro, în română)",
  copilot: "din Bing Copilot",
};
/**
 * Ce NU e cifra de pe card, spus vizibil acolo unde clientul o compară cu altceva (ZoZo, 15.12.2026, B71: „ne arată foarte puțin …
 * deși avem trafic mai mult din ChatGPT decât din Google”). Doar pentru AI-urile unde aplicația diferă știut de API.
 */
export function measuredCaveat(e: Pick<EngineView, "provider" | "answers">): string | null {
  if (e.provider !== "chatgpt") return null;
  return `Cifra vine din ${e.answers} întrebări de preț despre produsele tale, puse prin API. Nu e traficul tău din ChatGPT: acela vine din toate conversațiile oamenilor și din cardurile de produs ale aplicației, pe care API-ul nu le vede.`;
}

export function howMeasured(e: Pick<EngineView, "provider" | "models" | "answers">) {
  const how = HOW[e.provider] ?? "prin API";
  const models = e.models.length ? ` (${e.models.join(", ")})` : "";
  return `Întrebăm ${how}${models}. Fiecare din cele ${e.answers} întrebări e pusă o dată pe rulare, exact cum o scrie un cumpărător.`;
}
