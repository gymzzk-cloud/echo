import { describe, expect, it, vi } from "vitest";
vi.mock("@/db", () => ({ db: {}, schema: {} }));
import { aiFeedStatus, improvements, roDay, STRIP_DAYS, type FetchDay } from "@/core/ai-feed-status";

const t = { ai: "ChatGPT", short: "ChatGPT" };
const now = new Date("2026-12-13T19:00:00Z");
const out = { active: true, hasFile: true, generatedAt: new Date("2026-12-12T22:00:00Z"), lastError: null };
const fetch = (iso: string, ok = true): FetchDay => {
  const d = new Date(iso);
  return { bot: "OpenAI (OAI-SearchBot)", day: roDay(d), ok, last: d, lastOk: ok ? d : null };
};

describe("starea feed-ului la un AI (din jurnalul descărcărilor)", () => {
  it("descărcat azi noapte: se actualizează și are ultima versiune", () => {
    const s = aiFeedStatus(t, out, [fetch("2026-12-12T23:10:20Z"), fetch("2026-12-11T23:09:00Z")], now);
    expect(s.state).toBe("ok");
    expect(s.upToDate).toBe(true);
    expect(s.headline).toContain("azi la 01:10");
    expect(s.headline).toContain("2 din ultimele 7 zile");
    expect(s.days).toHaveLength(STRIP_DAYS);
    expect(s.days.at(-1)).toEqual({ day: "2026-12-13", mark: "ok" });
    expect(s.days.at(-2)).toEqual({ day: "2026-12-12", mark: "ok" });
    expect(s.days.at(-3)?.mark).toBeNull();
  });

  it("feed refăcut după descărcare: îl ia la următoarea", () => {
    const s = aiFeedStatus(t, { ...out, generatedAt: new Date("2026-12-13T10:00:00Z") }, [fetch("2026-12-12T23:10:20Z")], now);
    expect(s.state).toBe("ok");
    expect(s.upToDate).toBe(false);
  });

  it("nicio descărcare completă de peste 48 h: nu se mai actualizează", () => {
    const s = aiFeedStatus(t, out, [fetch("2026-12-09T23:10:00Z")], now);
    expect(s.state).toBe("stale");
    expect(s.tone).toBe("bad");
    expect(s.title).toBe("ChatGPT nu mai ia feed-ul de 3 zile");
  });

  it("doar descărcări întrerupte: eșuată, zilele roșii", () => {
    const s = aiFeedStatus(t, out, [fetch("2026-12-12T23:10:00Z", false)], now);
    expect(s.state).toBe("broken");
    expect(s.days.at(-1)?.mark).toBe("bad");
  });

  it("o zi cu o încercare întreruptă și una completă rămâne verde", () => {
    const s = aiFeedStatus(t, out, [fetch("2026-12-12T23:10:00Z", false), fetch("2026-12-12T23:20:00Z")], now);
    expect(s.days.at(-1)?.mark).toBe("ok");
  });

  it("nicio cerere: spune că n-a descărcat, nu că lipsește din AI", () => {
    const s = aiFeedStatus(t, out, [], now);
    expect(s.state).toBe("never");
    expect(s.upToDate).toBeNull();
    expect(s.headline).toBe("ChatGPT n-a descărcat feed-ul Echo în ultimele 30 de zile.");
  });

  it("canal oprit, eroare la generare, fișier în generare", () => {
    expect(aiFeedStatus(t, null, [], now).state).toBe("off");
    expect(aiFeedStatus(t, { ...out, active: false }, [fetch("2026-12-12T23:10:00Z")], now).state).toBe("off");
    expect(aiFeedStatus(t, { ...out, lastError: "x" }, [], now).state).toBe("error");
    expect(aiFeedStatus(t, { ...out, hasFile: false }, [], now).state).toBe("generating");
  });
});

describe("ce poți îmbunătăți acum", () => {
  const q = {
    checked: 100, perfect: 60, accepted: 95, score: 60,
    issues: [
      { id: "no_brand" as const, count: 5, focus: 0 },
      { id: "no_gtin" as const, count: 30, focus: 0 },
      { id: "short_description" as const, count: 10, focus: 4 },
    ],
    suggestions: [{ presetId: "a", affected: 12 }, { presetId: "b", affected: 3 }],
  };

  it("respinse întâi, apoi reguli, reparații, date slabe pe focus; cel mult 3", () => {
    const list = improvements("openai", q, 7);
    expect(list.map((x) => x.key)).toEqual(["block:no_brand", "rules", "fixes"]);
    expect(list[0].href).toBe("/panou/feed?canal=openai&problema=no_brand#verificare");
    expect(list[1].text).toContain("2 reguli gata făcute schimbă 15 produse");
  });

  it("fără respinse și reparații: problema slabă care atinge focus vine prima", () => {
    const list = improvements("google", { ...q, issues: q.issues.slice(1), suggestions: [] }, 0);
    expect(list).toHaveLength(1);
    expect(list[0].key).toBe("weak:short_description");
    expect(list[0].text).toContain("4 din focus");
  });

  it("nimic de reparat: listă goală; fără verificare: tot goală (nu inventăm)", () => {
    expect(improvements("openai", { ...q, issues: [], suggestions: [] }, 0)).toEqual([]);
    expect(improvements("openai", null, 0)).toEqual([]);
  });
});
