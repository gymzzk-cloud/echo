import type { Mention } from "@/db/schema";

/**
 * Celelalte adrese ale ACELUIAȘI magazin (ex. ShopExpert: shopexpert.ro, domeniul vechi, în migrare spre shopexpert.com)
 * contează ca „tu” peste tot: o mențiune a lor e o recomandare a magazinului (ZoZo, 28.11.2026, KNOWLEDGE B67).
 * Rulările sunt comune tuturor magazinelor, deci unirea se face la citire, pe magazin, nu la salvare.
 * Mențiunile pe domeniile proprii devin una singură, pe domeniul magazinului, la cel mai bun loc.
 */
export function mergeOwnMentions<M extends Pick<Mention, "domain" | "position">>(mentions: M[], domain: string, aliases: readonly string[]): M[] {
  if (!aliases.length || !mentions?.length) return mentions;
  const isAlias = (d: string) => aliases.some((a) => d === a || d.endsWith(`.${a}`));
  if (!mentions.some((m) => isAlias(m.domain))) return mentions;
  const out: M[] = [];
  let own: M | null = null;
  for (const m of [...mentions].sort((a, b) => a.position - b.position)) {
    if (m.domain === domain || isAlias(m.domain)) {
      if (!own) { own = { ...m, domain }; out.push(own); }
      else Object.assign(own, Object.fromEntries(Object.entries(m).filter(([k, v]) => v !== undefined && (own as Record<string, unknown>)[k] === undefined && k !== "domain")));
    } else out.push(m);
  }
  return out;
}

/** Aplică unirea pe rândurile unei citiri (forma `{ run: { mentions } }`), fără să schimbe restul. */
export function withOwnMentions<R extends { run: { mentions: unknown } }>(rows: R[], domain: string, aliases: readonly string[]): R[] {
  if (!aliases.length) return rows;
  return rows.map((r) => {
    const ms = (r.run.mentions as Mention[]) ?? [];
    const merged = mergeOwnMentions(ms, domain, aliases);
    return merged === ms ? r : { ...r, run: { ...r.run, mentions: merged } };
  });
}

/** Curăță o adresă scrisă de client: fără protocol, www, cale sau port; doar un domeniu valid. */
export function cleanOwnDomain(raw: string): string | null {
  const d = raw.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[/?#:]/)[0];
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) ? d : null;
}
