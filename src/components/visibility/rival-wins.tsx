import { providerLabel } from "@/core/ai/types";
import type { RivalWin } from "@/core/ai-gaps";
import { dateShort } from "@/lib/format";
import { Badge, Card, TextLink } from "../ui";
import { CardHelp } from "@/components/card-help";
import type { FixLinks } from "./fix-list";

/**
 * „Unde te întrec, întrebare cu întrebare”: pentru fiecare concurent care te întrece, întrebările exacte, pe ce AI,
 * dacă lipseai sau erai doar mai jos și pagina lui pe care a citat-o AI-ul. Așa vezi ce să compari, produs cu produs.
 */
export function RivalWinsCard({ wins, names, links }: { wins: { domain: string; total: number; list: RivalWin[] }[]; names: Map<string, string>; links: FixLinks }) {
  if (!wins.length) return null;
  return (
    <Card title="Unde te întrec, întrebare cu întrebare" description={<CardHelp id="vis.rivalWhy" />}>
      <div className="divide-y divide-border">
        {wins.map((w, i) => {
          const missing = w.list.filter((x) => x.youMissing).length;
          const pages = w.list.filter((x) => x.url).length;
          return (
            <details key={w.domain} className="py-3" open={i === 0}>
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{names.get(w.domain) ?? w.domain}<span className="ml-2 text-xs font-normal text-muted">{w.domain}</span></span>
                <span className="flex flex-wrap gap-1">
                  <Badge tone="warn">te întrece la {w.total} {w.total === 1 ? "întrebare" : "întrebări"}</Badge>
                  {missing > 0 && <Badge tone="bad">{missing} unde lipsești</Badge>}
                </span>
              </summary>
              <p className="mt-2 text-sm text-muted">
                {pages > 0
                  ? `La ${pages} din ele, AI-ul a citat chiar pagina lui: deschide-o lângă fișa produsului tău și vezi ce are în plus (preț, stoc, descriere, recenzii).`
                  : "AI-ul nu a citat pagini de-ale lui aici: l-a numit din alte surse (comparatoare, articole). Vezi răspunsul ca să afli de unde."}
              </p>
              <ul className="mt-2 divide-y divide-border text-sm">
                {w.list.map((x) => (
                  <li key={`${x.provider}|${x.promptId}`} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                    <span className="min-w-0 sm:flex-1">
                      {x.prompt}
                      <span className="block text-xs text-muted">
                        {providerLabel(x.provider)} · {dateShort(x.runDate)} · {x.youMissing ? `el pe locul ${x.rivalPos}, tu lipsești` : `el pe locul ${x.rivalPos}, tu pe ${x.yourPos}`}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-wrap gap-x-3 text-xs">
                      {x.url && <TextLink href={x.url} external className="text-xs">Pagina lui</TextLink>}
                      <TextLink href={links.answer(x.provider, x.promptId)} className="text-xs">Răspunsul</TextLink>
                      {x.productId && <TextLink href={links.product(x.productId)} className="text-xs">Fișa ta</TextLink>}
                    </span>
                  </li>
                ))}
              </ul>
              {w.total > w.list.length && <p className="mt-2 text-xs text-muted">Arătăm {w.list.length} din {w.total}, întâi cele unde lipsești.</p>}
            </details>
          );
        })}
      </div>
    </Card>
  );
}
