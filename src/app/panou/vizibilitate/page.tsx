import { Suspense } from "react";
import { currentProject } from "@/lib/project";
import { db, schema } from "@/db";
import { eq } from "drizzle-orm";
import { leaderboard, loadBase, perPrompt } from "@/core/insights";
import { PROVIDERS, providerLabel } from "@/core/ai/types";
import { activeProviders } from "@/core/ai/engine";
import { progressData } from "@/core/engine-view-read";
import { readSnapshot } from "@/core/panel-snapshot";
import { Card, Chips, Empty, PageHeader, TextLink } from "@/components/ui";
import { ShareBars } from "@/components/client";
import { daysAgo } from "@/lib/util";
import { RivalsCard } from "@/components/rivals-card";
import { SnapshotNote } from "@/components/snapshot-note";
import { FixListCard, type FixLinks } from "@/components/visibility/fix-list";
import { RivalWinsCard } from "@/components/visibility/rival-wins";
import { SentimentCard } from "@/components/sentiment-card";
import { sampleQuotes, sentimentBoard } from "@/core/ai/sentiment";
import { EngineCards, type EvidenceLinks } from "@/components/visibility/engine-cards";
import { ProgressCards, type SameChange } from "@/components/visibility/progress-cards";
import { AnswersList } from "@/components/visibility/answers-list";
import { CardHelp } from "@/components/card-help";
import { focusPromptCounts } from "@/core/focus";

// Tu: culoarea de marcă; concurenții: nuanțe de gri (DESIGN §9).
// Cel mult 3 serii în graficul cu bare: griurile deschise nu se mai deosebesc între ele (DESIGN §9, contrast 3:1).
const COLORS = ["var(--primary)", "var(--chart-5)", "var(--chart-2)"];

type Project = Awaited<ReturnType<typeof currentProject>>["project"];
type Tab = "" | "concurenti" | "ton" | "raspunsuri";
type Sp = { zile?: string; ai?: string; v?: string; doar?: string; q?: string };
type Ctx = { project: Project; days: number; ai?: string; only?: "lipsesti" | "apari"; q?: string; link: (q: Record<string, string | undefined>) => string };

const TABS: { id: Tab; label: string }[] = [
  { id: "", label: "Pe fiecare AI" },
  { id: "concurenti", label: "Concurenți" },
  { id: "ton", label: "Ton" },
  { id: "raspunsuri", label: "Răspunsuri (dovezi)" },
];

/**
 * Vizibilitate AI: întâi „Pe fiecare AI” (cum te prezintă fiecare AI, unul lângă altul, cu dovada fiecărei cifre),
 * apoi file separate pentru concurenți, ton și răspunsurile întregi. Fiecare filă citește doar ce afișează.
 */
export default async function Visibility({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams;
  const days = [7, 30, 90].includes(Number(sp.zile)) ? Number(sp.zile) : 30;
  const tab = (TABS.some((t) => t.id === sp.v) ? sp.v : "") as Tab;
  const ai = PROVIDERS.some((p) => p.id === sp.ai) ? sp.ai : undefined;
  const only = sp.doar === "lipsesti" || sp.doar === "apari" ? sp.doar : undefined;
  const q = sp.q && /^[0-9a-f-]{36}$/.test(sp.q) ? sp.q : undefined;
  const { project } = await currentProject();
  const link = (q: Record<string, string | undefined>) => "?" + new URLSearchParams(Object.entries({ v: tab, zile: days === 30 ? undefined : String(days), ai, doar: only, ...q }).filter(([, v]) => v) as [string, string][]).toString();
  const ctx: Ctx = { project, days, ai, only, q, link };
  // Fila pe fiecare AI și Concurenți: ultimul răspuns la fiecare întrebare, deci perioada nu se aplică acolo.
  const periodic = tab === "ton" || tab === "raspunsuri";

  return (
    <div className="space-y-6">
      <div>
        <PageHeader eyebrow="Cum te recomandă AI-urile" title="Cum te văd AI-urile" subtitle="Ce spune fiecare AI despre magazinul și produsele tale, comparat cu concurenții, și unde vezi dovada." />
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
          <Chips items={TABS.map((t) => ({ href: link({ v: t.id, ai: t.id ? ai : undefined, doar: t.id === "raspunsuri" ? only : undefined }), label: t.label, active: t.id === tab }))} />
          {periodic && <Chips items={[7, 30, 90].map((d) => ({ href: link({ zile: String(d) }), label: `${d} zile`, active: d === days }))} />}
        </div>
      </div>
      <Suspense key={`${tab}|${days}|${ai}|${only}|${q}`} fallback={<Card><p className="text-sm text-muted">Calculăm…</p></Card>}>
        {tab === "" ? <EnginesTab {...ctx} /> : tab === "concurenti" ? <CompetitionTab {...ctx} /> : <DetailTab tab={tab} {...ctx} />}
      </Suspense>
    </div>
  );
}

/** Legăturile spre dovadă, aceleași în toate cardurile: răspunsul exact la o întrebare și fișa produsului. */
const proofLinks = (link: Ctx["link"]): FixLinks => ({
  answer: (provider, promptId) => link({ v: "raspunsuri", ai: provider, q: promptId, doar: undefined, zile: undefined }),
  product: (id) => `/panou/produse-ai/${id}`,
});

/** Numele magazinelor, din mențiuni (ex. „eMAG”), pentru domeniile din „ce poți face”. */
const nameMap = (rivals: { domain: string; name: string }[]) => new Map(rivals.map((r) => [r.domain, r.name]));

/**
 * Fila implicită: verdictul cu graficul pe fiecare AI, câte un card pe AI, „ce poți face, punctual” și „ce s-a schimbat”.
 * Cifrele din toate rulările vin calculate din worker (`panel_snapshots`, cheia `engines`); pagina doar le citește (B48).
 */
async function EnginesTab({ project, link }: Ctx) {
  const [snap, progress, scope] = await Promise.all([readSnapshot(project, "engines"), progressData(project.id), focusPromptCounts(project.id)]);
  const s = snap.data;
  const off = activeProviders().filter((p) => !p.live && !s.list.some((e) => e.provider === p.id)).map((p) => providerLabel(p.id));
  if (!s.list.length) return <Empty title="Încă nu avem răspunsuri de la AI-uri">Prima rulare pornește automat după înregistrare. Pagina se actualizează singură când e gata.</Empty>;
  const links: EvidenceLinks = {
    answers: (x, o) => link({ v: "raspunsuri", ai: x, doar: o }),
    products: (x, f) => `/panou/produse-ai?ai=${x}${f ? `&f=${f}` : ""}`,
    tone: (x) => link({ v: "ton", ai: x }),
    rivals: () => link({ v: "concurenti" }),
  };
  return (
    <div className="space-y-6">
      <SnapshotNote computedAt={snap.computedAt} stale={snap.stale} />
      <EngineCards list={s.list} links={links} off={off} />
      <FixListCard fixes={s.fixes} total={s.fixTotal} misses={s.misses} unverifiable={s.unverifiable} links={proofLinks(link)} names={nameMap(s.rivals.rivals)}
        extra={{ wrongPrice: progress.prods.wrongPrice, withoutStore: progress.prods.withoutStore }} />
      <ProgressCards data={progress} same={s.same as SameChange} />
      <p className="text-xs text-muted">
        Cifrele vin din ultimul răspuns al fiecărui AI la fiecare întrebare despre produsele tale (din ultimele 30 de zile), fără întrebări în plus. Întrebările despre magazin („păreri”, „livrare”) contează doar la ton.
        {scope.active > 0 && <> Din cele {scope.active} întrebări urmărite acum, {scope.focus} sunt despre <TextLink href="/panou/setari#focus">produsele focus</TextLink>.</>} Produsele și prețurile se recunosc doar după cod, link sau numele complet din catalog.
      </p>
    </div>
  );
}

/**
 * Concurenți: pe fiecare AI, tu față de cei mai puternici; clasamentul celor care te întrec; și, pentru fiecare, întrebările
 * exacte unde te întrece, cu pagina lui citată. Pe aceleași răspunsuri ca și cardurile AI (B61), calculate în worker.
 */
async function CompetitionTab({ project, link }: Ctx) {
  const [snap, competitors] = await Promise.all([
    readSnapshot(project, "engines"),
    db.select({ domain: schema.competitors.domain, suggested: schema.competitors.suggested }).from(schema.competitors).where(eq(schema.competitors.projectId, project.id)),
  ]);
  const s = snap.data;
  if (!s.list.length) return <Empty title="Încă nu avem răspunsuri de la AI-uri">Prima rulare pornește automat după înregistrare. Pagina se actualizează singură când e gata.</Empty>;
  const names = nameMap(s.rivals.rivals);
  const top = s.rivals.rivals.slice(0, 2);
  const series = [{ key: project.domain, label: `${project.name} (tu)`, color: COLORS[0] }, ...top.map((r, i) => ({ key: r.domain, label: r.name, color: COLORS[i + 1] }))];
  const data = s.chart.map((c) => ({ label: providerLabel(c.provider), ...c.share }));
  const worst = s.chart.map((c) => ({ c, gap: Math.max(0, ...top.map((r) => c.share[r.domain] ?? 0)) - (c.share[project.domain] ?? 0) })).sort((a, b) => b.gap - a.gap)[0];
  const chartTitle = top.length && worst && worst.gap > 0
    ? `Pierzi cel mai mult la ${providerLabel(worst.c.provider)}: un concurent apare cu ${worst.gap} puncte mai des decât tine`
    : "Pe fiecare AI, tu și cei mai puternici concurenți";
  return (
    <div className="space-y-6">
      <SnapshotNote computedAt={snap.computedAt} stale={snap.stale} />
      <Card title="Tu și cei doi concurenți care te întrec cel mai des, pe fiecare AI" description={<CardHelp id="vis.compChart" />}>
        {top.length ? (
          <>
            <h3 className="text-sm font-semibold">{chartTitle}</h3>
            <ShareBars data={data} series={series} />
            <p className="mt-2 text-xs text-muted">% din întrebările despre produsele tale în care AI-ul numește magazinul, la ultimul răspuns al fiecărui AI.</p>
          </>
        ) : <p className="text-sm text-muted">Niciun alt magazin nu apare mai bine ca tine în răspunsurile AI de acum.</p>}
      </Card>
      <RivalsCard report={s.rivals} sisters={s.sisters} projectId={project.id} projectName={project.name} competitors={competitors} />
      <RivalWinsCard wins={s.wins} names={names} links={proofLinks(link)} />
    </div>
  );
}

/** Filele de detaliu: aceleași răspunsuri, filtrate pe un AI dacă e ales. */
async function DetailTab({ tab, project, days, ai, only, q, link }: Ctx & { tab: Tab }) {
  // Filele de detaliu arată răspunsurile întregi, tonul și mărcile din text: au nevoie de textul răspunsurilor.
  const base = await loadBase(project, days, { answers: true });
  const rows = ai ? base.rows.filter((r) => r.run.provider === ai) : base.rows;
  const failed = ai ? base.failed.filter((r) => r.run.provider === ai) : base.failed;
  if (!base.rows.length && !base.failed.length) return <Empty title="Încă nu avem răspunsuri de la AI-uri">Prima rulare pornește automat după înregistrare. Pagina se actualizează singură când e gata.</Empty>;
  // Doar AI-urile pornite sau care au răspuns în perioadă: un AI fără cheie nu umple rândurile cu „–”.
  const live = new Set(activeProviders().filter((p) => p.live).map((p) => p.id));
  const seen = new Set([...base.rows, ...base.failed].map((r) => r.run.provider));
  const avail = PROVIDERS.filter((p) => live.has(p.id) || seen.has(p.id) || ai === p.id);
  const aiChips = <Chips items={[{ href: link({ ai: "" }), label: "Toate AI-urile", active: !ai }, ...avail.map((p) => ({ href: link({ ai: p.id }), label: p.label, active: ai === p.id }))]} />;
  const scope = ai ? `la ${providerLabel(ai)}` : "la toate AI-urile";

  if (tab === "raspunsuri") {
    const shown = ai ? avail.filter((p) => p.id === ai) : avail;
    let prompts = perPrompt(rows.filter((r) => r.run.runDate >= daysAgo(days)), project.domain, failed);
    if (q) prompts = prompts.filter((p) => p.id === q);
    if (only) prompts = prompts.filter((p) => shown.some((x) => { const b = p.byProvider[x.id]; return b && !b.failure && (only === "apari" ? !!b.me : !b.me); }));
    return (
      <div className="space-y-6">
        {aiChips}
        <Card title={`Întrebările urmărite și răspunsurile ${scope} (${prompts.length})`} description="Ultimul răspuns de la fiecare AI, întreg. Numărul din insignă e locul tău în răspuns; „–” înseamnă că lipsești; „!” înseamnă că AI-ul nu a putut fi întrebat și nu se socotește.">
          {q && <p className="mb-4 text-sm">Arătăm o singură întrebare. <TextLink href={link({ q: undefined })}>Vezi toate întrebările</TextLink></p>}
          <Chips className="mb-4" items={[["", "Toate"], ["apari", "Unde apari"], ["lipsesti", "Unde lipsești"]].map(([id, label]) => ({ href: link({ doar: id }), label, active: (only ?? "") === id }))} />
          {prompts.length ? <AnswersList prompts={prompts} shown={shown} open={!!ai || !!q} /> : <p className="text-sm text-muted">Nicio întrebare în această selecție.</p>}
        </Card>
      </div>
    );
  }

  const board = leaderboard(rows, project.domain, base.competitors);
  const tone = sentimentBoard(rows, [project.domain, ...base.competitors.map((c) => c.domain)]);
  return (
    <div className="space-y-6">
      {aiChips}
      <SentimentCard board={tone} quotes={sampleQuotes(rows, project.domain)} projectName={project.name}
        visibility={new Map(board.map((b) => [b.domain, b.visibility]))} names={new Map(base.competitors.map((c) => [c.domain, c.name]))} />
    </div>
  );
}
