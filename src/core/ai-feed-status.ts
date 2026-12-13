import { and, eq, inArray, sql as dsql } from "drizzle-orm";
import { db, schema } from "@/db";
import { ISSUES, type IssueId } from "./feed-quality";

/**
 * Starea feed-urilor la AI-uri (ZoZo, 13.12.2026): pentru fiecare AI care ia produse dintr-un feed, dacă îl descarcă
 * (din jurnalul nostru `feed_fetches`, KNOWLEDGE B58), dacă are ultima versiune, ce probleme are feed-ul și ce se
 * poate îmbunătăți acum. Doar ce vedem noi: ce face platforma cu produsele după descărcare nu vedem (KNOWLEDGE A0).
 */

/** AI-urile care primesc produse dintr-un feed dat de magazin, și canalul Echo care le servește. */
export const AI_FEED_TARGETS = [
  { id: "chatgpt", ai: "ChatGPT", short: "ChatGPT", channel: "openai", platform: "OpenAI", via: "ChatGPT Ads Manager sau ChatGPT Merchants", bot: "OpenAI" },
  { id: "google", ai: "Gemini și Google (AI Mode, AI Overviews)", short: "Google", channel: "google", platform: "Google Merchant Center", via: "Google Merchant Center", bot: "Google" },
] as const;
export type AiFeedTarget = (typeof AI_FEED_TARGETS)[number];

/** Câte zile arată banda „descărcat în fiecare zi”. */
export const STRIP_DAYS = 14;
/** Fără o descărcare completă de atâtea ore, AI-ul nu mai ia actualizările (feed-urile se cer zilnic). */
export const STALE_HOURS = 48;

/** O descărcare completă: fișierul a plecat tot, sau AI-ul avea deja ultima versiune (304). */
export const OK_OUTCOMES = ["trimis", "nemodificat"];

export type DayMark = "ok" | "bad" | null;
export type FetchDay = { bot: string; day: string; ok: boolean; last: Date; lastOk: Date | null };

export type FeedState = "off" | "error" | "generating" | "never" | "broken" | "stale" | "ok";
export type AiFeedStatus = {
  state: FeedState;
  tone: "good" | "warn" | "bad" | "muted";
  /** Titlul scurt (spune problema). */
  title: string;
  /** Propoziția principală, cu ora din jurnal. */
  headline: string;
  /** Ultima descărcare completă de AI-ul acesta. */
  lastOk: Date | null;
  /** AI-ul are fișierul cel mai nou (null: nu știm, n-a descărcat). */
  upToDate: boolean | null;
  /** Ultimele `STRIP_DAYS` zile, cea mai veche întâi. */
  days: { day: string; mark: DayMark }[];
};

/** Ziua în ora României (AAAA-LL-ZZ). */
export const roDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bucharest", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

const fmt = (d: Date) => new Intl.DateTimeFormat("ro-RO", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Bucharest" }).format(d);
const hour = (d: Date) => new Intl.DateTimeFormat("ro-RO", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Bucharest" }).format(d);

/** „azi la 01:10”, „ieri la 01:10” sau „10.12, 01:10”. */
export function when(d: Date, now: Date) {
  const day = roDay(d);
  if (day === roDay(now)) return `azi la ${hour(d)}`;
  if (day === roDay(new Date(now.getTime() - 86400e3))) return `ieri la ${hour(d)}`;
  return fmt(d);
}

/**
 * Starea unui AI din datele salvate. Funcție pură (tests/ai-feed-status.test.ts).
 * `fetches`: zilele cu cereri de la roboții acestui AI (ultimele 30 de zile).
 */
export function aiFeedStatus(
  t: { ai: string; short: string },
  out: { active: boolean; hasFile: boolean; generatedAt: Date | null; lastError: string | null } | null,
  fetches: FetchDay[],
  now: Date,
): AiFeedStatus {
  const byDay = new Map<string, DayMark>();
  for (const f of fetches) byDay.set(f.day, f.ok || byDay.get(f.day) === "ok" ? "ok" : "bad");
  const days = Array.from({ length: STRIP_DAYS }, (_, i) => {
    const day = roDay(new Date(now.getTime() - (STRIP_DAYS - 1 - i) * 86400e3));
    return { day, mark: byDay.get(day) ?? null };
  });
  const lastOk = fetches.reduce<Date | null>((m, f) => (f.lastOk && (!m || f.lastOk > m) ? f.lastOk : m), null);
  const last = fetches.reduce<Date | null>((m, f) => (!m || f.last > m ? f.last : m), null);
  const upToDate = lastOk && out?.generatedAt ? lastOk >= out.generatedAt : null;
  const base = { lastOk, upToDate, days };

  if (!out?.active) return { ...base, state: "off", tone: "muted", title: `Feed-ul pentru ${t.short} e oprit`, headline: `Feed-ul pentru ${t.short} nu e pornit în Echo.` };
  if (out.lastError) return { ...base, state: "error", tone: "bad", title: `Feed-ul pentru ${t.short} n-a putut fi generat`, headline: `Ultima generare a feed-ului n-a reușit, așa că ${t.short} primește încă fișierul anterior.` };
  if (!out.hasFile) return { ...base, state: "generating", tone: "muted", title: `Feed-ul pentru ${t.short} se generează`, headline: "Feed-ul se generează acum, în fundal." };
  if (!last) return { ...base, state: "never", tone: "warn", title: `${t.short} n-a descărcat feed-ul Echo în 30 de zile`, headline: `${t.short} n-a descărcat feed-ul Echo în ultimele 30 de zile.` };
  if (!lastOk) return { ...base, state: "broken", tone: "bad", title: `${t.short} nu reușește să descarce feed-ul`, headline: `${t.short} a încercat să descarce feed-ul (ultima dată ${when(last, now)}), dar descărcarea nu s-a terminat niciodată.` };
  const ageH = (now.getTime() - lastOk.getTime()) / 3600e3;
  if (ageH > STALE_HOURS) {
    const d = Math.floor(ageH / 24);
    return { ...base, state: "stale", tone: "bad", title: `${t.short} nu mai ia feed-ul de ${d} zile`, headline: `${t.short} n-a mai descărcat feed-ul de ${d} zile (ultima dată ${when(lastOk, now)}), deci nu mai primește prețurile și stocul la zi.` };
  }
  const daily = days.slice(-7).filter((d) => d.mark === "ok").length;
  return { ...base, state: "ok", tone: "good", title: `${t.short} ia feed-ul la zi`, headline: `${t.short} a descărcat feed-ul ${when(lastOk, now)}${daily >= 2 ? `, în ${daily} din ultimele 7 zile` : ""}.` };
}

export type ChannelQuality = { checked: number; perfect: number; accepted: number; score: number; issues: { id: IssueId; count: number; focus: number }[]; suggestions: { presetId: string; affected: number }[] };
export type Improvement = { key: string; text: string; href: string; tone: "bad" | "warn"; cta: string };

/**
 * Ce poate face magazinul acum pentru feed-ul unui AI, din date reale, cel mai important întâi (cel mult 3):
 * produse respinse, apoi reguli gata făcute (un clic), apoi reparațiile care așteaptă aprobarea, apoi date slabe pe produsele focus.
 * Funcție pură.
 */
export function improvements(channel: string, q: ChannelQuality | null, pendingFixes: number): Improvement[] {
  const n = (x: number) => x.toLocaleString("ro-RO");
  const info = new Map(ISSUES.map((i) => [i.id, i]));
  const out: Improvement[] = [];
  const problem = (id: IssueId) => `/panou/feed?canal=${channel}&problema=${id}#verificare`;
  for (const i of q?.issues ?? []) {
    const d = info.get(i.id);
    if (d?.blocking && i.count) out.push({ key: `block:${i.id}`, tone: "bad", text: `${n(i.count)} produse nu ajung deloc: ${d.label.toLowerCase()}.`, href: problem(i.id), cta: "Vezi produsele" });
  }
  const sugg = (q?.suggestions ?? []).filter((s) => s.affected > 0);
  if (sugg.length) {
    const affected = sugg.reduce((a, s) => a + s.affected, 0);
    out.push({ key: "rules", tone: "warn", text: `${sugg.length === 1 ? "O regulă gata făcută schimbă" : `${n(sugg.length)} reguli gata făcute schimbă`} ${n(affected)} produse (vezi înainte → după).`, href: `/panou/feed?canal=${channel}#reguli`, cta: "Vezi regulile" });
  }
  if (pendingFixes > 0) out.push({ key: "fixes", tone: "warn", text: `${n(pendingFixes)} reparații de produs (titlu, descriere, marcă, EAN) așteaptă aprobarea ta.`, href: "/panou/reparatii", cta: "Aprobă reparațiile" });
  const weak = (q?.issues ?? []).filter((i) => !info.get(i.id)?.blocking && i.count).sort((a, b) => b.focus - a.focus || b.count - a.count)[0];
  if (weak) {
    const d = info.get(weak.id)!;
    out.push({ key: `weak:${weak.id}`, tone: "warn", text: `${n(weak.count)} produse: ${d.label.toLowerCase()}${weak.focus ? ` (${n(weak.focus)} din focus)` : ""}.`, href: problem(weak.id), cta: "Vezi produsele" });
  }
  return out.slice(0, 3);
}

/** Tot ce arată cardul, în 3 interogări mici (fără catalog, fără fișierele generate). */
export async function readAiFeedStatus(projectId: string, now = new Date()) {
  const channels: string[] = AI_FEED_TARGETS.map((t) => t.channel);
  const o = schema.feedOutputs;
  const [outputs, quality] = await Promise.all([
    db.select({ id: o.id, channel: o.channel, active: o.active, hasFile: dsql<boolean>`${o.fileType} is not null`, generatedAt: o.generatedAt, itemCount: o.itemCount, lastError: o.lastError })
      .from(o).where(and(eq(o.projectId, projectId), inArray(o.channel, channels))),
    db.execute(dsql`select channel, jsonb_build_object(
        'checked', data->'quality'->'checked', 'perfect', data->'quality'->'perfect', 'accepted', data->'quality'->'accepted', 'score', data->'quality'->'score',
        'issues', coalesce((select jsonb_agg(i - 'sample') from jsonb_array_elements(data->'quality'->'issues') i), '[]'::jsonb),
        'suggestions', coalesce((select jsonb_agg(jsonb_build_object('presetId', s->'presetId', 'affected', s->'affected')) from jsonb_array_elements(data->'suggestions') s), '[]'::jsonb)) as q
      from feed_summaries where project_id = ${projectId} and ${inArray(schema.feedSummaries.channel, channels)} and data ? 'quality'`),
  ]);
  const ids = outputs.map((x) => x.id);
  // Pe zi și robot, în SQL (index pe feed + oră): câteva zeci de rânduri pe lună.
  const fetchRows = (ids.length ? await db.execute(dsql`
      select feed_output_id as output, bot, to_char(created_at at time zone 'Europe/Bucharest', 'YYYY-MM-DD') as day,
        bool_or(outcome in ('trimis', 'nemodificat')) as ok, max(created_at) as last, max(created_at) filter (where outcome in ('trimis', 'nemodificat')) as last_ok
      from feed_fetches where ${inArray(schema.feedFetches.feedOutputId, ids)} and created_at > now() - interval '30 days' and outcome <> 'verificat'
      group by 1, 2, 3`) : []) as unknown as { output: string; bot: string; day: string; ok: boolean; last: string | Date; last_ok: string | Date | null }[];
  const qBy = new Map((quality as unknown as { channel: string; q: ChannelQuality }[]).map((r) => [r.channel, r.q]));
  return AI_FEED_TARGETS.map((t) => {
    const out = outputs.find((x) => x.channel === t.channel) ?? null;
    const fetches: FetchDay[] = fetchRows
      .filter((r) => r.output === out?.id && r.bot.startsWith(t.bot))
      .map((r) => ({ bot: r.bot, day: r.day, ok: r.ok, last: new Date(r.last), lastOk: r.last_ok ? new Date(r.last_ok) : null }));
    return { target: t, output: out, status: aiFeedStatus(t, out, fetches, now), quality: qBy.get(t.channel) ?? null, bots: [...new Set(fetches.map((f) => f.bot))] };
  });
}

