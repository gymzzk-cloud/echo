import type { Mention } from "@/db/schema";
import { domainOf, keywords } from "@/lib/util";
import { inMarket, isStoreLike } from "./domains";
import { fold, storeOpinions } from "./sentiment";
import { ERROR_MODEL, type KnownProduct, type KnownStore, type RunSource } from "./types";

/**
 * Extrage din răspunsul unui AI ce magazine și produse a menționat, în ce ordine și la ce preț.
 * Combină: domenii scrise explicit, nume de magazine cunoscute și surse citate.
 */
const DOMAIN_RE = /\b((?:[a-z0-9-]+\.)+(?:ro|hu|com|eu|net|shop|store))\b/gi;
/** Orice domeniu (și din alte țări: .dk, .de, .pl), doar ca să știm de ce piață vorbește textul. */
const ANY_DOMAIN_RE = /\b((?:[a-z0-9-]+\.)+(?:[a-z]{2}|com|net|org|eu|shop|store))\b/gi;
const PRICE_RE = /(\d{1,3}(?:[.\s]\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(lei|ron|ft|huf|€|eur)/i;
const IGNORE = new Set(["youtube.com", "facebook.com", "reddit.com", "google.com", "wikipedia.org", "instagram.com", "tiktok.com"]);

const GENERIC_LABELS = new Set(["shop", "store", "online", "magazin", "webshop", "market", "www", "blog", "forum", "news"]);
/** Numele unui site din domeniu: „leroy-merlin.ro” → „leroy merlin”. Prea scurt sau generic → null. */
export function sourceLabel(domain: string): string | null {
  const parts = domain.split(".");
  if (parts.length < 2) return null;
  const label = parts[parts.length - 2].replace(/-/g, " ");
  return label.length >= 4 && !GENERIC_LABELS.has(label) && !/^\d+$/.test(label) ? label : null;
}

/**
 * Marca din domeniu, scrisă exact: „shopexpert.com”, „shopexpert.ro” → „shopexpert”; „x.com.ro” → „x”.
 * Cratima contează (KNOWLEDGE B60): „shop-expert.ro” e ALT site decât shopexpert.com, nu magazinul.
 */
export function brandLabel(domain: string) {
  const parts = domain.toLowerCase().replace(/^www\./, "").split(".");
  if (parts.length > 2 && ["com", "co", "org", "net"].includes(parts[parts.length - 2])) parts.pop();
  return parts.length > 1 ? parts[parts.length - 2] : parts[0];
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordRe = (w: string) => new RegExp(`(^|[^a-z0-9ăâîșț])${escapeRe(w)}([^a-z0-9ăâîșț]|$)`, "i");

/**
 * Prima apariție a cuvântului `w` în text; cu `proper`, doar scris ca nume propriu (cu cel puțin o majusculă:
 * „ShopExpert”, „Shopexpert”, dar și „shopExpert”, cum a scris ChatGPT pe 28.11.2026, KNOWLEDGE B69). -1 dacă lipsește.
 * `skip`: zonele de text în care o mențiune nu contează (întrebările AI-ului către cumpărător, B69).
 */
function firstWord(text: string, w: string, proper = false, skip: Span[] = []) {
  for (const m of text.matchAll(new RegExp(wordRe(w).source, "gi"))) {
    const at = m.index! + m[1].length;
    // Parte dintr-o adresă („ShopExpert.ro”, „www.shopexpert.com”): domeniul se recunoaște separat, ca magazin distinct.
    if (/^\.[a-z]{2,}/i.test(text.slice(at + w.length)) || /[./@]$/.test(text.slice(0, at))) continue;
    if (inSpans(at, skip)) continue;
    if (!proper || /\p{Lu}/u.test(text.slice(at, at + w.length))) return at;
  }
  return -1;
}

export type Span = [number, number];
const inSpans = (i: number, spans: Span[]) => spans.some(([a, b]) => i >= a && i < b);

/** Începutul unei oferte de ajutor a AI-ului: „Dacă vrei, pot:”, „Vrei să verific…”, „Spune-mi…”, „Ha szeretnéd…”. */
const OFFER_START = /^(?:dac[ăa] (?:vrei|vre[țţt]i|dore[șşs]ti|dori[țţt]i)|vrei|vre[țţt]i|dore[șşs]ti|dori[țţt]i|spune(?:-mi|[țţt]i-mi)|pot s[ăa]|[îi][țţt]i pot|v[ăa] pot|te pot|ce preferi|ce prefera[țţt]i|ha szeretn|szeretn[ée]|seg[íi]thetek)/i;
const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/;

/**
 * Zonele în care AI-ul îl întreabă pe cumpărător sau își oferă ajutorul („Vrei să verific la eMAG, Dedeman?”,
 * „Dacă vrei, pot: - verifica la un magazin anume (eMAG, Dedeman…)”). Magazinele numite acolo sunt exemple de întrebare,
 * nu recomandări (ShopExpert RO, ChatGPT, 28.11.2026: Dedeman „în locul tău” de 13 ori, mult din astfel de întrebări; KNOWLEDGE B69).
 * Un rând cu link nu e niciodată o astfel de zonă: acolo AI-ul dă o sursă.
 */
export function askSpans(text: string): Span[] {
  const spans: Span[] = [];
  let at = 0;
  let underOffer = false;
  for (const line of text.split("\n")) {
    const start = at;
    at += line.length + 1;
    const t = line.replace(BULLET, "").replace(/^[#>*_\s]+/, "").trim();
    if (!t) continue;
    if (/https?:\/\/|\]\(/.test(line)) { underOffer = false; continue; }
    const bullet = BULLET.test(line);
    if (underOffer && bullet) { spans.push([start, start + line.length]); continue; }
    underOffer = false;
    // Un rând-ofertă care deschide o listă („Dacă vrei, pot:”): rândul și punctele de sub el.
    if (OFFER_START.test(t) && /[:?]$/.test(t)) { spans.push([start, start + line.length]); underOffer = /:$/.test(t); continue; }
    // Altfel, doar propozițiile-întrebare din rând.
    for (const m of line.matchAll(/[^.?!]*\?/g)) spans.push([start + m.index!, start + m.index! + m[0].length]);
  }
  return spans;
}

function parseNum(s: string) {
  let n = s.replace(/\s/g, "");
  if (/,\d{1,2}$/.test(n)) n = n.replace(/\./g, "").replace(",", ".");
  else n = n.replace(/[.,](?=\d{3}\b)/g, "");
  return parseFloat(n);
}

export function extractMentions(
  answer: string,
  sources: RunSource[],
  world: { stores: KnownStore[]; products: KnownProduct[]; ownDomains?: string[] },
  query?: string,
  country?: string,
): Mention[] {
  // Marcajele de citare ale ChatGPT („\ue200cite\ue202turn0search1\ue201”) nu sunt text.
  const text = cleanAnswer(answer);
  const hits = new Map<string, { idx: number; name?: string }>();
  // Un magazin analizat de Echo e doar domeniul lui (și adresele declarate de el): aceeași marcă pe alt TLD
  // (shopexpert.ro pentru shopexpert.com) e un magazin distinct (KNOWLEDGE A21); shop-expert.ro, shexpert.ro sunt alte site-uri (B59, B60).
  // Pentru ceilalți magazini (concurenți, retaileri mari), aceeași marcă pe piața magazinului e același magazin (dedeman.com → dedeman.ro).
  const own = new Set(world.ownDomains ?? []);
  const known = new Set(world.stores.map((s) => s.domain));
  const byBrand = new Map<string, string>();
  for (const s of world.stores) if (!own.has(s.domain) && !byBrand.has(brandLabel(s.domain))) byBrand.set(brandLabel(s.domain), s.domain);
  const ownLabels = new Set([...own].map(brandLabel));
  // Doar pe piața magazinului: shopexpert.dk (Danemarca) nu e ShopExpert România.
  const alias = (d: string) => (own.has(d) || known.has(d) || !inMarket(d, country) || ownLabels.has(brandLabel(d)) ? d : byBrand.get(brandLabel(d)) ?? d);
  // Mărcile scrise în text doar cu un domeniu din altă țară („ShopExpert (shopexpert.dk)”): numele lor nu contează.
  const domainsInText = [...text.matchAll(ANY_DOMAIN_RE)].map((m) => m[1].toLowerCase().replace(/^www\./, ""));
  const foreignOnly = new Set<string>();
  for (const d of domainsInText) if (!inMarket(d, country)) foreignOnly.add(brandLabel(d));
  for (const d of domainsInText) if (inMarket(d, country)) foreignOnly.delete(brandLabel(d));

  const asks = askSpans(text);
  for (const m of text.matchAll(DOMAIN_RE)) {
    const d = alias(m[1].toLowerCase().replace(/^www\./, ""));
    if (IGNORE.has(d) || d.length < 5 || inSpans(m.index!, asks)) continue;
    if (!hits.has(d) || hits.get(d)!.idx > m.index!) hits.set(d, { idx: m.index! });
  }
  // Numele mărcii scris fără adresă („Shopexpert: 449 lei”) când marca are mai multe site-uri (shopexpert.com, shopexpert.ro):
  // îl dăm site-ului pe care AI-ul l-a citit. Fără nicio dovadă în surse, rămâne al magazinului analizat (KNOWLEDGE B66).
  const srcDomains = sources.map((x) => domainOf(x.url)).filter((d): d is string => !!d);
  const readSite = (d: string) => srcDomains.some((x) => x === d || x.endsWith(`.${d}`));
  const nameOwner = new Map<string, string>();
  for (const label of ownLabels) {
    const mine = [...own].filter((d) => brandLabel(d) === label);
    const sisters = world.stores.map((x) => x.domain).filter((d) => !own.has(d) && brandLabel(d) === label && inMarket(d, country));
    nameOwner.set(label, mine.find(readSite) ?? sisters.find(readSite) ?? mine[0]);
  }
  for (const s of world.stores) {
    // Numele magazinului („ShopExpert RO”) și marca din domeniu („ShopExpert” pentru shopexpert.com).
    // Marca din domeniu contează doar ca nume propriu (cu majusculă): „scule.ro” nu e „scule electrice”.
    const label = brandLabel(s.domain);
    if (foreignOnly.has(label)) continue;
    // „ShopExpert (shopexpert.ro)”: numele merge cu adresa scrisă lângă el, nu cu magazinul de pe alt TLD (KNOWLEDGE A21).
    if (domainsInText.some((d) => d !== s.domain && !d.endsWith(`.${s.domain}`) && brandLabel(d) === label && inMarket(d, country))) continue;
    if (nameOwner.has(label) && nameOwner.get(label) !== s.domain) continue;
    const names: [string, boolean][] = [[s.name.toLowerCase(), false], ...(label.length >= 5 && !GENERIC_LABELS.has(label) ? [[label, true] as [string, boolean]] : [])];
    for (const [name, proper] of names) {
      if (name.length < 3) continue;
      const i = firstWord(text, name, proper, asks);
      const d = alias(s.domain);
      if (i >= 0 && (!hits.has(d) || hits.get(d)!.idx > i)) hits.set(d, { idx: i, name: d === s.domain ? s.name : hits.get(d)?.name });
    }
  }

  // Magazine necunoscute încă, citate ca sursă și numite în text („la Dedeman găsești…”): le recunoaștem
  // după numele din domeniu. Sărim peste numele care sunt în căutare (de obicei marca produsului, ex. bosch.ro).
  const q = (query ?? "").toLowerCase();
  for (const s of sources) {
    const raw = domainOf(s.url);
    const d = raw && alias(raw);
    if (!d || IGNORE.has(d) || hits.has(d)) continue;
    const label = sourceLabel(d);
    if (!label || q.includes(label)) continue;
    // Doar ca nume propriu (cu majusculă), ca „scule.ro” să nu se potrivească pe „scule electrice”.
    const at = firstWord(text, label, true, asks);
    if (at >= 0) hits.set(d, { idx: at, name: text.slice(at, at + label.length) });
  }

  const ordered = [...hits.entries()].sort((a, b) => a[1].idx - b[1].idx);
  const mentions: Mention[] = ordered.map(([domain, h], i) => {
    // Fereastra de text din jurul mențiunii: căutăm produs și preț
    const start = Math.max(0, text.lastIndexOf("\n", h.idx));
    const nl = text.indexOf("\n", h.idx);
    const window = text.slice(start, nl > 0 ? nl : h.idx + 300);
    const pm = window.match(PRICE_RE);
    const prods = world.products.filter((p) => p.domain === domain);
    let productTitle: string | undefined;
    let best = 0;
    const wk = new Set(keywords(window));
    for (const p of prods) {
      const pk = keywords(p.title);
      const overlap = pk.filter((k) => wk.has(k)).length / Math.max(1, pk.length);
      if (overlap > best && overlap >= 0.5) { best = overlap; productTitle = p.title; }
    }
    if (!productTitle) productTitle = window.match(/\*\*(.+?)\*\*/)?.[1];
    return { domain, name: h.name ?? world.stores.find((s) => s.domain === domain)?.name, position: i + 1, productTitle, statedPrice: pm ? parseNum(pm[1]) : undefined };
  });

  // Magazine cunoscute care apar doar ca sursă citată (nu în text): poziție după cele din text.
  // Un rezultat al căutării pe care AI-ul nu l-a citat (`cited: false`) nu e o recomandare (KNOWLEDGE B66).
  for (const s of sources) {
    if (s.cited === false) continue;
    const raw = domainOf(s.url);
    const d = raw && alias(raw);
    if (!d || IGNORE.has(d) || mentions.some((m) => m.domain === d)) continue;
    if (known.has(d)) mentions.push({ domain: d, position: mentions.length + 1 });
  }
  // Doar magazine de pe piața clientului: fără directoare de firme, recenzii, presă sau magazine din alte țări.
  const kept = mentions.filter((m) => isStoreLike(m.domain) && inMarket(m.domain, country));
  // Sentimentul: ce spune AI-ul despre fiecare magazin, din același text (fără apel AI în plus).
  // Numele tuturor magazinelor din text (și ale celor scoase mai sus, ex. din altă țară), ca o frază despre
  // ele să nu fie pusă pe seama magazinului de deasupra.
  const names = new Map<string, string[]>();
  for (const m of mentions) {
    const ns = new Set([fold(m.domain)]);
    for (const n of [m.name, world.stores.find((s) => s.domain === m.domain)?.name]) if (n && n.length >= 3) ns.add(fold(n));
    // Marca din domeniu doar dacă apare în text ca nume propriu („ShopExpert”), nu ca vorbă obișnuită („scule”).
    const label = brandLabel(m.domain);
    if (label.length >= 4 && !GENERIC_LABELS.has(label) && firstWord(text, label, true) >= 0) ns.add(fold(label));
    names.set(m.domain, [...ns]);
  }
  const opinions = storeOpinions(text, names);
  return kept.map((m, i) => {
    const ops = opinions.get(m.domain);
    return { ...m, position: i + 1, ...(ops?.length ? { opinions: ops } : {}) };
  });
}

/**
 * Textul răspunsului fără marcajele interne de citare ale ChatGPT (caractere din zona privată Unicode,
 * ex. „\ue200cite\ue202turn0search1\ue201”). Se aplică la salvare și la afișare.
 */
export function cleanAnswer(answer: string) {
  return answer.replace(/\ue200[^\ue201]*\ue201/g, "").replace(/[\ue000-\uf8ff]/g, "").replace(/[ \t]+([.,;:!?])/g, "$1").replace(/[ \t]+\n/g, "\n");
}

/**
 * Mențiunile unei rulări. O rulare cu eroare (cheie greșită, AI căzut) nu recomandă pe nimeni:
 * linkurile din mesajul de eroare (ex. platform.openai.com) nu sunt magazine.
 */
export function runMentions(
  run: { answer: string; sources: RunSource[]; model: string | null; provider?: string; query?: string; language?: string | null },
  world: { stores: KnownStore[]; products: KnownProduct[]; ownDomains?: string[] },
): Mention[] {
  if (run.model === ERROR_MODEL) return [];
  return extractMentions(run.answer, citedSources(run.sources, run.provider), world, run.query, run.language === "hu" ? "HU" : run.language === "ro" ? "RO" : undefined);
}

/**
 * Sursele cu marcajul „citată / doar găsită”. Rulările Claude salvate înainte de marcaj aveau ca surse toate rezultatele
 * căutării, nu citările: le socotim necitate, ca un rezultat nefolosit să nu devină „te recomandă” (KNOWLEDGE B66).
 */
export function citedSources(sources: RunSource[], provider?: string): RunSource[] {
  if (provider !== "claude" || sources.some((s) => s.cited !== undefined)) return sources;
  return sources.map((s) => ({ ...s, cited: false }));
}
