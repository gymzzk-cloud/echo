import { SubmitButton } from "@/components/client";
import { Badge, ButtonLink, Card, SubCard, TextLink } from "@/components/ui";
import { CardHelp } from "@/components/card-help";
import { toggleChannel } from "@/app/actions-feed";
import { improvements, readAiFeedStatus, type AiFeedStatus, type FeedState } from "@/core/ai-feed-status";
import { dateTime, num } from "@/lib/format";
import { cx } from "@/components/ui";

const BADGE: Record<FeedState, string> = {
  ok: "Se actualizează", stale: "Nu se mai actualizează", broken: "Descărcare eșuată", never: "Nedescărcat",
  error: "Eroare la generare", generating: "Se generează…", off: "Oprit",
};

/** Banda ultimelor zile: un pătrat pe zi, plin = descărcat complet, roșu = încercat și întrerupt, gol = nicio cerere. */
function Strip({ days, ai }: { days: AiFeedStatus["days"]; ai: string }) {
  const label = (m: string | null) => (m === "ok" ? "descărcat complet" : m === "bad" ? "încercat, întrerupt" : "nicio cerere");
  const dm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`;
  return (
    <div>
      <div className="flex items-end gap-1" role="img" aria-label={`Descărcări ${ai} pe zile: ${days.map((d) => `${dm(d.day)} ${label(d.mark)}`).join(", ")}`}>
        {days.map((d) => (
          <span key={d.day} title={`${dm(d.day)}: ${label(d.mark)}`}
            className={cx("h-6 w-4 rounded border", d.mark === "ok" ? "border-good bg-good" : d.mark === "bad" ? "border-bad bg-bad" : "border-border bg-surface")} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted"><span className="num">{dm(days[0].day)}</span><span>azi</span></div>
    </div>
  );
}

/**
 * „Feed-urile tale la AI-uri” (ZoZo, 13.12.2026): pentru fiecare AI care ia produse dintr-un feed, dacă îl descarcă și
 * dacă se actualizează (din jurnalul descărcărilor), ce probleme are și ce repari acum, cu un clic spre locul unde se face.
 */
export async function AiFeedStatusCard({ projectId, pendingFixes }: { projectId: string; pendingFixes: number }) {
  const rows = await readAiFeedStatus(projectId);
  const now = new Date();
  const bad = rows.find((r) => r.status.tone === "bad") ?? rows.find((r) => r.status.state === "never");
  const active = rows.filter((r) => r.output?.active);
  // Titlul spune problema cea mai gravă; dacă nu e niciuna, ce merge.
  const ok = active.filter((r) => r.status.state === "ok");
  const title = bad ? bad.status.title
    : ok.length === active.length && ok.length ? `${ok.map((r) => r.target.short).join(" și ")} ${ok.length > 1 ? "iau" : "ia"} feed-ul la zi`
    : active[0]?.status.title ?? "Niciun feed pentru AI-uri nu e pornit";
  const pid = <input type="hidden" name="projectId" value={projectId} />;

  return (
    <Card title={title} description={<CardHelp id="feed.ai_status" />}>
      <div className="grid gap-4 lg:grid-cols-2">
        {rows.map(({ target: t, output: o, status: s, quality: q, bots }) => {
          const todo = o?.active ? improvements(t.channel, q, pendingFixes) : [];
          return (
            <SubCard key={t.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{t.ai}</p>
                  <p className="text-xs text-muted">prin {t.via}</p>
                </div>
                <Badge tone={s.tone}>{BADGE[s.state]}</Badge>
              </div>
              <p className="mt-3 text-sm">{s.headline}</p>

              {s.state === "off" ? (
                <form action={toggleChannel} className="mt-4">{pid}<input type="hidden" name="channel" value={t.channel} />
                  <SubmitButton variant="secondary" size="sm" pendingText="Pornim…">Pornește feed-ul pentru {t.short}</SubmitButton>
                </form>
              ) : (
                <>
                  <div className="mt-4"><Strip days={s.days} ai={t.ai} /></div>
                  <ul className="mt-4 space-y-1 text-sm text-muted">
                    {o?.generatedAt && <li>Feed generat de Echo la {dateTime(o.generatedAt)}{o.itemCount != null && <>, <span className="num">{num(o.itemCount)}</span> produse</>}.{s.upToDate === true && " AI-ul are deja această versiune."}{s.upToDate === false && s.lastOk && " AI-ul o ia la următoarea descărcare."}</li>}
                    {q && q.checked > 0 && <li>Calitate: <b className="num text-fg">{q.score}%</b> din produse fără nicio problemă{q.accepted < q.checked && <>, <b className="num text-bad">{num(q.checked - q.accepted)}</b> respinse</>}.</li>}
                    {bots.length > 0 && <li>Cine a descărcat: {bots.join(", ")}.</li>}
                    <li>Ce face {t.platform} cu produsele după descărcare (aprobate, respinse) nu vedem de aici: asta vezi în contul tău {t.platform}.</li>
                  </ul>
                  {s.state === "never" && <p className="mt-2 text-xs text-muted">Dacă ai pus adresa feed-ului în contul {t.platform}, verifică acolo că e exact adresa din Echo (mai jos, la canalul lui). Dacă iei produsele din alt feed (de la platforma magazinului), noi nu-l vedem.</p>}
                  <div className="mt-4 border-t border-border pt-4">
                    <span className="label mb-2 block">Ce poți îmbunătăți acum</span>
                    {!todo.length ? <p className="text-sm text-muted">{q ? "Nimic de reparat în feed acum." : "Verificăm feed-ul în fundal…"}</p> : (
                      <ul className="space-y-2">
                        {todo.map((x) => (
                          <li key={x.key} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <span className={cx("min-w-0 text-sm", x.tone === "bad" && "text-bad")}>{x.text}</span>
                            <ButtonLink href={x.href} variant="secondary" size="sm">{x.cta}</ButtonLink>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </SubCard>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-muted">
        Banda arată ultimele {rows[0]?.status.days.length ?? 14} zile, din jurnalul descărcărilor (ora României): verde = descărcat complet, roșu = încercat și întrerupt, gol = nicio cerere.
        Celelalte AI-uri pe care le întrebăm nu iau feed-ul de la Echo: ce știu despre produse vine din site și din alte surse (vezi <TextLink href="/panou/audit">Audit</TextLink>). Calculat la {dateTime(now)}.
      </p>
    </Card>
  );
}
