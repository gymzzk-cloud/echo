import { PROVIDERS, type Provider } from "./types";

export type NotAsked = { id: Provider; label: string; short: string; reason: "key" | "off" };

/**
 * AI-urile pe care Echo le știe, dar nu le-a întrebat în perioadă (fără cheie sau oprite din configurare) și de la
 * care nu avem niciun răspuns salvat. În lista de răspunsuri apar ca „nu am putut verifica”, nu ca „lipsești”:
 * nu intră în cifre (KNOWLEDGE A0).
 */
export function notAskedProviders(active: { id: Provider; live: boolean; off: "key" | "off" | null }[], seen: Iterable<string>): NotAsked[] {
  const answered = new Set(seen);
  const off = new Map(active.filter((a) => !a.live && !answered.has(a.id)).map((a) => [a.id, a.off ?? "key"] as const));
  return PROVIDERS.filter((p) => off.has(p.id)).map((p) => ({ id: p.id, label: p.label, short: p.short, reason: off.get(p.id)! }));
}

export const notAskedReason = (r: NotAsked["reason"]) => (r === "off" ? "oprit" : "fără cheie");
