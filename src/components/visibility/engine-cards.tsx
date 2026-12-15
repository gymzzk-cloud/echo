import type { ReactNode } from "react";
import { providerLabel } from "@/core/ai/types";
import type { EngineView } from "@/core/engine-view";
import { engineVerdict, howMeasured, measuredCaveat } from "@/core/engine-view";
import { dateShort } from "@/lib/format";
import { Badge, Card, Delta, TextLink, type Tone } from "../ui";
import { CardHelp } from "@/components/card-help";
import { ShareBars } from "@/components/client";

/** Legăturile spre dovezi: fiecare cifră duce la răspunsurile sau produsele din care vine. */
export type EvidenceLinks = { answers: (ai: string, only?: "lipsesti" | "apari") => string; products: (ai: string, f?: "pret") => string; tone: (ai: string) => string; rivals: (ai: string) => string };

const toneWord = (s: number) => (s >= 20 ? "pozitiv" : s <= -20 ? "negativ" : "neutru");
const toneTone = (s: number): Tone => (s >= 20 ? "good" : s <= -20 ? "bad" : "warn");
const signed = (s: number) => (s > 0 ? `+${s}` : s < 0 ? `−${Math.abs(s)}` : "0");

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-t border-border py-3 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="num min-w-0 text-right font-medium">{children}</dd>
    </div>
  );
}

function EngineCard({ e, links }: { e: EngineView; links: EvidenceLinks }) {
  const label = providerLabel(e.provider);
  if (!e.answers) {
    return (
      <Card title={label} action={<Badge tone="bad">Nu am putut întreba</Badge>} description={<CardHelp id="vis.engine" />}>
        {e.stale ? (
          <>
            <p className="text-sm font-medium">Ultima rulare ({dateShort(e.stale.day)}) a eșuat la {e.stale.failed} din {e.stale.asked} întrebări.</p>
            <p className="mt-1 text-sm">Motivul: {e.stale.reason}.</p>
            <p className="mt-2 text-xs text-muted">Nu arătăm rezultatele de dinainte, ca să nu pară actuale. Cifrele apar din nou după prima rulare reușită.</p>
          </>
        ) : (
          <>
            <p className="text-sm">Motivul: {e.failure ?? "nu a răspuns în perioada aleasă"}.</p>
            <p className="mt-2 text-xs text-muted">Nu intră în cifre și nu înseamnă că lipsești. Încercăm din nou la următoarea rulare.</p>
          </>
        )}
      </Card>
    );
  }
  const state = e.hits ? <Badge tone="good">Te recomandă</Badge> : <Badge tone="bad">Nu te recomandă</Badge>;
  return (
    <Card title={label} action={state} description={<CardHelp id="vis.engine" />}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="num font-display text-3xl font-semibold">{e.visibility}%</span>
        <Delta value={e.delta} suffix=" pp" />
      </div>
      <p className="mt-1 text-sm">
        Te numește în <TextLink href={links.answers(e.provider, "apari")}>{e.hits} din {e.answers}</TextLink> întrebări despre produsele tale.
      </p>
      {measuredCaveat(e) && <p className="mt-1 text-xs text-muted">{measuredCaveat(e)}</p>}
      {e.noSearch > 0 && (
        <p className="mt-1 text-xs text-warn">
          {e.noSearch === e.answers ? "Toate răspunsurile" : `${e.noSearch} din ${e.answers} răspunsuri`} sunt fără căutare pe web, din memoria modelului: nu arată ce găsește acum un cumpărător.
        </p>
      )}
      <dl className="mt-4">
        <Row label="Cel mai vizibil magazin">
          {e.leader ? <TextLink href={links.rivals(e.provider)}>{e.leader.name} · {e.leader.visibility}%</TextLink> : <span className="text-muted">niciunul</span>}
        </Row>
        <Row label="Te întrece cel mai des">
          {e.instead ? <TextLink href={links.rivals(e.provider)}>{e.instead.name} ({e.instead.times}×)</TextLink> : <span className="text-muted">nimeni</span>}
        </Row>
        <Row label="Locul tău, când apari">{e.avgPosition !== null ? `#${e.avgPosition.toLocaleString("ro-RO")} între magazine` : "–"}</Row>
        {e.sister && (
          <Row label="Marca ta, pe alt site">
            <span title="Același nume de magazin, alt domeniu. Nu intră în cifra ta până nu confirmi în Setări că e tot magazinul tău.">
              {e.sister.domain} · {e.sister.answers} {e.sister.answers === 1 ? "răspuns" : "răspunsuri"}
            </span>
            <TextLink href="/panou/setari" className="block text-xs">E tot magazinul tău? Adaug-o</TextLink>
          </Row>
        )}
        <Row label="Produse tale numite">
          {e.named ? <TextLink href={links.products(e.provider)}>{e.named}</TextLink> : <span className="text-muted">0</span>}
        </Row>
        <Row label="Prețuri greșite">
          {e.wrongPrice ? <TextLink href={links.products(e.provider, "pret")}><Badge tone="bad">{e.wrongPrice} {e.wrongPrice === 1 ? "produs" : "produse"}</Badge></TextLink> : <span className="text-muted">niciunul</span>}
        </Row>
        <Row label="Cum vorbește despre tine">
          {e.tone !== null ? <TextLink href={links.tone(e.provider)}><Badge tone={toneTone(e.tone)}>{toneWord(e.tone)} {signed(e.tone)}</Badge></TextLink> : <span className="text-muted">prea puține păreri</span>}
        </Row>
      </dl>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <span className="text-xs text-muted">Ultima întrebare: {e.lastDay ? dateShort(e.lastDay) : "–"}</span>
        {e.hits < e.answers && <TextLink href={links.answers(e.provider, "lipsesti")} className="text-xs">Unde lipsești ({e.answers - e.hits})</TextLink>}
      </div>
      {e.failure && <p className="mt-2 text-xs text-warn">Ultima încercare nu a mers ({e.failure}); cifrele sunt din răspunsurile de dinainte.</p>}
      <details className="mt-2 text-xs text-muted">
        <summary className="cursor-pointer">Cum am măsurat</summary>
        <p className="mt-2">{howMeasured(e)}</p>
        <p className="mt-1">Cifra reală e, foarte probabil, între {e.range.low}% și {e.range.high}%: sunt doar {e.answers} răspunsuri, iar AI-ul răspunde puțin altfel la fiecare rulare.</p>
        {e.deltaBase && <p className="mt-1">Variația, pe aceleași {e.deltaBase.prompts} întrebări: {e.deltaBase.fromVis}% pe {dateShort(e.deltaBase.from)} → {e.deltaBase.toVis}% pe {dateShort(e.deltaBase.to)}.</p>}
        {e.deltaUnavailable && <p className="mt-1">Fără variație: în zilele măsurate s-au pus alte întrebări, deci nu se pot compara.</p>}
      </details>
    </Card>
  );
}

/** Datele graficului de sus: pe fiecare AI, tu față de cel mai vizibil alt magazin (numele lui stă în eticheta AI-ului). */
export function overviewBars(list: EngineView[]) {
  return list.filter((e) => e.answers > 0).map((e) => ({ label: providerLabel(e.provider), tu: e.visibility, lider: e.leader?.visibility ?? 0, liderName: e.leader?.name ?? "–" }));
}

/** Titlul graficului spune concluzia (DESIGN §9): unde stai cel mai bine și unde te întrece cineva cel mai mult. */
export function overviewTitle(list: EngineView[]) {
  const asked = list.filter((e) => e.answers > 0);
  if (!asked.length) return "Pe fiecare AI";
  const behind = asked.filter((e) => e.leader && e.leader.visibility > e.visibility).sort((a, b) => (b.leader!.visibility - b.visibility) - (a.leader!.visibility - a.visibility))[0];
  const best = [...asked].sort((a, b) => b.visibility - a.visibility)[0];
  if (behind) return `Cea mai mare diferență: la ${providerLabel(behind.provider)}, ${behind.leader!.name} apare în ${behind.leader!.visibility}% din răspunsuri, tu în ${behind.visibility}%`;
  return `Ești cel mai vizibil magazin la toate AI-urile întrebate; cel mai des la ${providerLabel(best.provider)} (${best.visibility}%)`;
}

/** Verdictul, graficul „tu față de cel mai vizibil magazin” și câte un card pe fiecare AI, unul lângă altul. */
export function EngineCards({ list, links, off }: { list: EngineView[]; links: EvidenceLinks; off: string[] }) {
  const v = engineVerdict(list, providerLabel);
  const bars = overviewBars(list);
  const stale = list.filter((e) => e.stale);
  return (
    <div className="space-y-6">
      <Card title="Pe scurt" description={<CardHelp id="vis.overview" />}>
        {stale.length > 0 && (
          <p className="mb-4 rounded-lg bg-bad-bg p-3 text-sm text-bad">
            Întâi de rezolvat: {stale.map((e) => `${providerLabel(e.provider)} nu a putut fi întrebat la ultima rulare (${dateShort(e.stale!.day)}, ${e.stale!.reason})`).join("; ")}. Cifrele lui nu intră mai jos până la o rulare reușită.
          </p>
        )}
        <p className="font-display text-2xl font-semibold">{v.headline}</p>
        <p className="mt-2 text-sm text-muted">
          {v.best && <>Cel mai bine stai la {v.best.name} ({v.best.visibility}% din răspunsuri). </>}
          {v.missing.length > 0 && <>Lipsești la: {v.missing.join(", ")}. </>}
        </p>
        {bars.length > 0 && (
          <div className="mt-6">
            <h3 className="text-sm font-semibold">{overviewTitle(list)}</h3>
            <ShareBars data={bars.map((b) => ({ label: b.label, tu: b.tu, lider: b.lider }))} series={[{ key: "tu", label: "Tu", color: "var(--primary)" }, { key: "lider", label: "Cel mai vizibil alt magazin", color: "var(--chart-3)" }]} />
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
              {bars.map((b) => <li key={b.label}>{b.label}: {b.liderName}</li>)}
            </ul>
          </div>
        )}
        {off.length > 0 && <p className="mt-4 text-xs text-muted">Nu le întrebăm încă (fără cheie): {off.join(", ")}. Le pornești din <TextLink href="/panou/setari" className="text-xs">Setări</TextLink>.</p>}
      </Card>
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {list.map((e) => <EngineCard key={e.provider} e={e} links={links} />)}
      </div>
    </div>
  );
}
