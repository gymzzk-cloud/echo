import { providerLabel, PROVIDERS } from "@/core/ai/types";
import type { FixItem, MissCause } from "@/core/ai-gaps";
import { SOURCE_ADVICE } from "@/core/source-kind";
import { dateShort } from "@/lib/format";
import { Badge, ButtonLink, Card, SubCard, TextLink } from "../ui";
import { CardHelp } from "@/components/card-help";

export type ShownFix = FixItem & { questionTotal: number };
/** Legăturile spre dovadă: răspunsul exact al AI-ului la o întrebare și fișa produsului din Echo. */
export type FixLinks = { answer: (provider: string | undefined, promptId: string) => string; product: (id: string) => string };

const short = (p: string) => PROVIDERS.find((x) => x.id === p)?.label ?? p;

/** Titlul spune ce s-a întâmplat, din sursele AI-ului; nu spune „nu ești listat” acolo unde nu am verificat (A0). */
function title(f: ShownFix, names: Map<string, string>) {
  const n = `${f.answers} ${f.answers === 1 ? "răspuns" : "răspunsuri"}`;
  const site = f.domain ? names.get(f.domain) ?? f.domain : "";
  const t: Record<MissCause, string> = {
    "own-uncited": `AI-ul ți-a găsit pagina, dar a recomandat alt magazin (${n})`,
    comparator: `AI-ul a luat ofertele de pe ${site} și nu te-a numit (${n})`,
    "rival-page": `AI-ul a citat pagina lui ${site} în locul tău (${n})`,
    "not-found": `AI-ul nu a găsit nicio pagină de-a ta (${n})`,
  };
  return t[f.kind];
}

const WHAT: Record<MissCause, string> = {
  "own-uncited": "Pagina ta era printre sursele AI-ului, dar a ales alt magazin. Deschide pagina ta și pe cea recomandată una lângă alta: la tine se văd în text prețul, stocul și livrarea, nu doar în imagini sau după un clic?",
  comparator: SOURCE_ADVICE.comparator ?? "",
  "rival-page": "AI-ul a citit pagina concurentului pentru produsul tău. Deschide pagina lui lângă fișa produsului tău din Echo: vezi ce are el în plus (preț, stoc, descriere, recenzii) și ce trimitem noi la AI-uri.",
  "not-found": "Nicio pagină de-a ta nu era printre sursele AI-ului. Deschide fișa produsului: vezi dacă pagina e în feed, în sitemap și dacă se poate citi.",
};

const BADGE: Record<MissCause, string> = { "own-uncited": "Pagina ta", comparator: "Comparator", "rival-page": "Concurent", "not-found": "Negăsit" };

/**
 * „Ce poți face, punctual”: răspunsurile în care lipsești, grupate după ce a folosit AI-ul în locul tău, cele mai multe întâi.
 * Fiecare rând are dovada: întrebarea, AI-ul, data, pagina citată și răspunsul întreg.
 */
export function FixListCard({ fixes, total, misses, unverifiable, links, names, extra }: {
  fixes: ShownFix[]; total: number; misses: number; unverifiable: number; links: FixLinks; names: Map<string, string>;
  /** Probleme de produs deja măsurate (prețuri greșite, produse numite fără tine), puse primele. */
  extra: { wrongPrice: number; withoutStore: number };
}) {
  const shown = fixes.slice(0, 6);
  const nothing = !shown.length && !extra.wrongPrice && !extra.withoutStore;
  return (
    <Card title="Ce poți face, punctual" description={<CardHelp id="vis.fixes" />} action={misses > 0 ? <Badge tone="warn">{misses} {misses === 1 ? "răspuns pierdut" : "răspunsuri pierdute"}</Badge> : undefined}>
      {nothing && <p className="text-sm text-muted">Nu ai pierdut niciun răspuns în fața altui magazin la ultima întrebare pusă fiecărui AI.</p>}
      <ul className="space-y-3">
        {extra.wrongPrice > 0 && (
          <li><SubCard>
            <Badge tone="bad">Preț greșit</Badge>
            <h3 className="mt-2 font-semibold">AI-urile spun alt preț decât al tău la {extra.wrongPrice} {extra.wrongPrice === 1 ? "produs" : "produse"}</h3>
            <p className="mt-1 text-sm text-muted">Vezi rândul exact din răspuns lângă prețul din feed și de pe pagină, apoi corectează unde e greșit.</p>
            <div className="mt-4"><ButtonLink href="/panou/produse-ai?f=pret" size="sm">Vezi produsele</ButtonLink></div>
          </SubCard></li>
        )}
        {extra.withoutStore > 0 && (
          <li><SubCard>
            <Badge tone="warn">Produs fără tine</Badge>
            <h3 className="mt-2 font-semibold">{extra.withoutStore} {extra.withoutStore === 1 ? "produs de-al tău e numit" : "produse de-ale tale sunt numite"} de AI, dar fără magazinul tău</h3>
            <p className="mt-1 text-sm text-muted">AI-ul recomandă produsul și trimite cumpărătorul în altă parte.</p>
            <div className="mt-4"><ButtonLink href="/panou/produse-ai?f=fara-magazin" size="sm" variant="secondary">Vezi produsele</ButtonLink></div>
          </SubCard></li>
        )}
        {shown.map((f) => (
          <li key={`${f.kind}|${f.domain ?? ""}`}><SubCard>
            <div className="flex flex-wrap gap-2">
              <Badge tone={f.kind === "own-uncited" ? "warn" : "muted"}>{BADGE[f.kind]}</Badge>
              {f.providers.map((p) => <Badge key={p}>{short(p)}</Badge>)}
            </div>
            <h3 className="mt-2 font-semibold">{title(f, names)}</h3>
            <p className="mt-1 text-sm text-muted">{WHAT[f.kind]}</p>
            <ul className="mt-3 divide-y divide-border text-sm">
              {f.questions.map((q) => (
                <li key={q.promptId} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <span className="min-w-0 sm:flex-1">
                    {q.prompt}
                    <span className="block text-xs text-muted">{q.providers.map(providerLabel).join(", ")} · {dateShort(q.runDate)}</span>
                  </span>
                  <span className="flex shrink-0 flex-wrap gap-x-3 text-xs">
                    {q.url && <TextLink href={q.url} external className="text-xs">{f.kind === "own-uncited" ? "Pagina ta" : "Pagina citată"}</TextLink>}
                    <TextLink href={links.answer(q.providers.length === 1 ? q.providers[0] : undefined, q.promptId)} className="text-xs">{q.providers.length === 1 ? "Răspunsul" : "Răspunsurile"}</TextLink>
                    {q.productId && <TextLink href={links.product(q.productId)} className="text-xs">Fișa produsului</TextLink>}
                  </span>
                </li>
              ))}
            </ul>
            {f.questionTotal > f.questions.length && <p className="mt-2 text-xs text-muted">Arătăm {f.questions.length} din {f.questionTotal} întrebări, întâi cele pierdute la mai multe AI-uri.</p>}
          </SubCard></li>
        ))}
      </ul>
      {total > shown.length && <p className="mt-4 text-xs text-muted">Arătăm {shown.length} din {total} motive, cele cu cele mai multe răspunsuri pierdute.</p>}
      <p className="mt-4 text-xs text-muted">
        Din ultimul răspuns al fiecărui AI la fiecare întrebare de produs. Motivul vine din sursele pe care AI-ul le-a folosit, nu din presupuneri.
        {unverifiable > 0 && <> La {unverifiable} {unverifiable === 1 ? "răspuns" : "răspunsuri"} nu am putut verifica motivul (fără căutare pe web sau fără surse salvate), așa că nu apar aici.</>}
      </p>
    </Card>
  );
}
