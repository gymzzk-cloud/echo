import type { Mention } from "@/db/schema";
import { domainOf } from "@/lib/util";
import { PROVIDERS, answeredWithoutSearch } from "./ai/types";
import { citedSources } from "./ai/extract";
import type { RunSource } from "./ai/types";
import { isStoreLike } from "./ai/domains";
import { isSisterSite } from "./ai/lookalike";
import { countsAsRecommendation, latestAnswers, type EngineRow } from "./engine-view";
import { baseDomain, isComparatorDomain, isOwnDomain } from "./source-kind";
import { rankRivals } from "./rivals";

/**
 * „Unde pierzi și ce poți face, punctual”, pe fiecare AI și față de fiecare concurent, doar din răspunsurile salvate
 * (ultimul răspuns al fiecărui AI la fiecare întrebare de produs; fără apeluri AI, fără presupuneri, KNOWLEDGE A0).
 *
 * Pentru fiecare răspuns în care lipsești, motivul se citește din ce a folosit AI-ul (sursele lui):
 * - `own-uncited`: pagina ta era în rezultatele căutării, dar AI-ul a recomandat alt magazin;
 * - `comparator`: AI-ul s-a bazat pe un comparator de prețuri (discount.ro, compari.ro …);
 * - `rival-page`: AI-ul a citat direct pagina unui alt magazin;
 * - `not-found`: AI-ul a recomandat magazine, dar nicio pagină de-a ta nu era printre sursele lui.
 * Un răspuns fără surse salvate sau fără căutare pe web nu are motiv („nu am putut verifica”) și nu creează nimic de făcut.
 * Un răspuns care nu numește niciun magazin nu e o pierdere față de cineva și nu se socotește.
 * Funcții pure, testate în tests/ai-gaps.test.ts.
 */

export type GapRow = EngineRow & { prompt: string; productId: string | null; run: EngineRow["run"] & { sources?: unknown } };
export type MissCause = "own-uncited" | "comparator" | "rival-page" | "not-found";

export type Miss = {
  promptId: string;
  prompt: string;
  productId: string | null;
  provider: string;
  runDate: string;
  cause: MissCause;
  /** Magazinele numite în locul tău, în ordinea din răspuns (cel mult 3). */
  rivals: { domain: string; name: string }[];
  /** Pagina ta găsită de AI, dar nefolosită (doar la `own-uncited`). */
  ownUrl: string | null;
  /** Comparatoarele citate (domeniul de bază) și pagina citată. */
  comparators: { domain: string; url: string }[];
  /** Paginile magazinelor citate de AI (domeniu și adresă). */
  rivalPages: { domain: string; url: string }[];
};

export type GapCtx = {
  domain: string;
  /** Adresele aceluiași magazin (domeniul vechi etc., B67): o pagină de pe ele e tot pagina ta. */
  ownDomains: string[];
  /** Domenii care nu sunt concurenți (producători, site-urile care nu vând, aceeași marcă): notRivals(). */
  excluded: string[];
};

const sourcesOf = (r: GapRow): RunSource[] => ((r.run.sources as RunSource[] | undefined) ?? []).filter((s) => s && typeof s.url === "string");

/** Răspunsurile de pe care judecăm: cel mai recent la fiecare întrebare de produs, pe fiecare AI. */
export function currentAnswers<T extends GapRow>(rows: T[]): T[] {
  return latestAnswers(rows.filter(countsAsRecommendation));
}

/** Pentru fiecare răspuns curent în care lipsești, ce a folosit AI-ul în locul tău. */
export function missedAnswers(rows: GapRow[], ctx: GapCtx): { misses: Miss[]; unverifiable: number } {
  const own = [ctx.domain, ...ctx.ownDomains];
  const skip = new Set(ctx.excluded);
  const misses: Miss[] = [];
  let unverifiable = 0;
  for (const r of currentAnswers(rows)) {
    const ms = ((r.run.mentions as Mention[]) ?? []).slice().sort((a, b) => a.position - b.position);
    if (ms.some((m) => m.domain === ctx.domain)) continue;
    const stores = ms.filter((m) => !skip.has(m.domain) && !isOwnDomain(m.domain, own) && !isSisterSite(m.domain, own) && isStoreLike(m.domain) && !isComparatorDomain(m.domain));
    const all = sourcesOf(r);
    const comparatorsNamed = ms.filter((m) => isComparatorDomain(m.domain));
    if (!stores.length && !comparatorsNamed.length) continue;
    if (!all.length || answeredWithoutSearch(r.run.model)) { unverifiable++; continue; }
    const cited = citedSources(all, r.run.provider).filter((s) => s.cited !== false);
    const ownSrc = all.find((s) => { const d = domainOf(s.url); return !!d && isOwnDomain(d, own); });
    const comparators = new Map<string, string>();
    const rivalPages = new Map<string, string>();
    const storeSet = new Set(stores.map((m) => m.domain));
    for (const s of cited) {
      const d = domainOf(s.url);
      if (!d) continue;
      if (isComparatorDomain(d)) { if (!comparators.has(baseDomain(d))) comparators.set(baseDomain(d), s.url); continue; }
      if (storeSet.has(d) && !rivalPages.has(d)) rivalPages.set(d, s.url);
    }
    const cause: MissCause = ownSrc ? "own-uncited" : comparators.size ? "comparator" : rivalPages.size ? "rival-page" : "not-found";
    misses.push({
      promptId: r.promptId, prompt: r.prompt, productId: r.productId, provider: r.run.provider, runDate: r.run.runDate, cause,
      rivals: stores.slice(0, 3).map((m) => ({ domain: m.domain, name: m.name ?? m.domain })),
      ownUrl: ownSrc?.url ?? null,
      comparators: [...comparators].map(([domain, url]) => ({ domain, url })),
      rivalPages: [...rivalPages].map(([domain, url]) => ({ domain, url })),
    });
  }
  return { misses, unverifiable };
}

/** Un lucru de făcut: un motiv (și, la comparatoare și concurenți, un site), cu toate răspunsurile care îl dovedesc. */
export type FixItem = {
  kind: MissCause;
  /** Domeniul comparatorului sau al concurentului; null la motivele care țin doar de site-ul tău. */
  domain: string | null;
  answers: number;
  providers: string[];
  /**
   * Întrebările-dovadă, câte o dată chiar dacă le-au pierdut mai multe AI-uri (`providers`), cele cu mai multe AI-uri întâi;
   * `url` = pagina citată de AI (a concurentului, a comparatorului sau a ta).
   */
  questions: { promptId: string; prompt: string; productId: string | null; providers: string[]; runDate: string; url: string | null }[];
};

/**
 * Lista „Ce poți face, punctual”: răspunsurile pierdute grupate după motiv, cele cu cele mai multe răspunsuri întâi.
 * Un răspuns intră o singură dată, la motivul lui principal (ordinea din `missedAnswers`), ca totalurile să nu se dubleze.
 * La comparatoare și la concurenți, gruparea e pe site (primul comparator sau concurent citat).
 */
export function fixList(misses: Miss[]): FixItem[] {
  const acc = new Map<string, FixItem & { _p: Set<string> }>();
  for (const m of misses) {
    const site = m.cause === "comparator" ? m.comparators[0] : m.cause === "rival-page" ? m.rivalPages[0] : null;
    const key = `${m.cause}|${site?.domain ?? ""}`;
    const item = acc.get(key) ?? { kind: m.cause, domain: site?.domain ?? null, answers: 0, providers: [], questions: [], _p: new Set<string>() };
    item.answers++;
    item._p.add(m.provider);
    const q = item.questions.find((x) => x.promptId === m.promptId);
    if (q) { q.providers.push(m.provider); if (m.runDate > q.runDate) q.runDate = m.runDate; q.url ??= site?.url ?? m.ownUrl; }
    else item.questions.push({ promptId: m.promptId, prompt: m.prompt, productId: m.productId, providers: [m.provider], runDate: m.runDate, url: site?.url ?? m.ownUrl });
    acc.set(key, item);
  }
  const order = new Map<string, number>(PROVIDERS.map((p, i) => [p.id, i]));
  const byOrder = (a: string, b: string) => (order.get(a) ?? 99) - (order.get(b) ?? 99);
  return [...acc.values()].map(({ _p, ...x }) => ({
    ...x,
    providers: [..._p].sort(byOrder),
    questions: x.questions.map((q) => ({ ...q, providers: q.providers.sort(byOrder) }))
      .sort((a, b) => b.providers.length - a.providers.length || b.runDate.localeCompare(a.runDate) || a.prompt.localeCompare(b.prompt)),
  })).sort((a, b) => b.answers - a.answers || a.kind.localeCompare(b.kind) || (a.domain ?? "").localeCompare(b.domain ?? ""));
}

/** % din răspunsurile curente ale fiecărui AI în care apare fiecare domeniu (tu și concurenții aleși). Pentru grafic. */
export function shareByEngine(rows: GapRow[], domains: string[]): { provider: string; answers: number; share: Record<string, number> }[] {
  const by = new Map<string, GapRow[]>();
  for (const r of currentAnswers(rows)) by.set(r.run.provider, [...(by.get(r.run.provider) ?? []), r]);
  return PROVIDERS.filter((p) => by.has(p.id)).map((p) => {
    const rs = by.get(p.id)!;
    const share: Record<string, number> = {};
    for (const d of domains) share[d] = Math.round((rs.filter((r) => ((r.run.mentions as Mention[]) ?? []).some((m) => m.domain === d)).length * 100) / rs.length);
    return { provider: p.id, answers: rs.length, share };
  });
}

/** Unde te întrece un concurent: întrebarea, AI-ul, pagina lui citată și dacă tu lipseai sau erai doar mai jos. */
export type RivalWin = { promptId: string; prompt: string; productId: string | null; provider: string; runDate: string; url: string | null; youMissing: boolean; rivalPos: number; yourPos: number | null };

export function rivalWins(rows: GapRow[], domain: string, rival: string): RivalWin[] {
  const out: RivalWin[] = [];
  for (const r of currentAnswers(rows)) {
    const ms = (r.run.mentions as Mention[]) ?? [];
    const them = ms.find((m) => m.domain === rival);
    if (!them) continue;
    const me = ms.find((m) => m.domain === domain);
    if (me && me.position < them.position) continue;
    const page = citedSources(sourcesOf(r), r.run.provider).find((s) => s.cited !== false && domainOf(s.url) === rival);
    out.push({ promptId: r.promptId, prompt: r.prompt, productId: r.productId, provider: r.run.provider, runDate: r.run.runDate, url: page?.url ?? null, youMissing: !me, rivalPos: them.position, yourPos: me?.position ?? null });
  }
  return out.sort((a, b) => Number(b.youMissing) - Number(a.youMissing) || b.runDate.localeCompare(a.runDate) || a.prompt.localeCompare(b.prompt));
}

/**
 * Tot ce arată fila „Concurenți”, pe aceleași răspunsuri ca și cardurile AI (cele curente, fără întrebările despre magazin),
 * ca cifrele să fie aceleași peste tot (KNOWLEDGE B61).
 */
export function competitionView(rows: GapRow[], domain: string, excluded: string[], top = 5) {
  const now = currentAnswers(rows);
  const report = rankRivals(now, domain, excluded);
  const leaders = report.rivals.filter((r) => r.beats > 0).slice(0, top);
  return {
    report,
    chart: shareByEngine(rows, [domain, ...leaders.slice(0, 3).map((r) => r.domain)]),
    wins: leaders.map((r) => ({ domain: r.domain, all: rivalWins(rows, domain, r.domain) })).map((w) => ({ domain: w.domain, total: w.all.length, list: w.all.slice(0, 10) })),
  };
}
