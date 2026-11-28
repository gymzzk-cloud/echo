import { costConfig } from "./budget";
import { envValue, envPrice, postJson } from "./http";
import { NO_SEARCH_SUFFIX, type Runner, type RunInput, type RunOutput } from "./types";

/**
 * Gemini (Google AI Studio) cu căutare Google („grounding”), ca să vedem ce răspunde Gemini unui cumpărător real.
 *
 * Cost mic:
 * - modelul Flash cel mai nou disponibil pe cheie (sau GEMINI_MODEL), fără gândire (sau gândire minimă la Gemini 3);
 * - răspuns plafonat la AI_MAX_OUTPUT_TOKENS;
 * - pe planul gratuit (GEMINI_FREE_TIER=1, implicit) costul e 0, iar ritmul e limitat în motor (GEMINI_RPM, GEMINI_DAILY_LIMIT).
 *
 * Dacă cheia nu are voie la căutarea Google (unele modele nu o au pe planul gratuit), întrebăm același model fără
 * căutare și marcăm rularea „fără căutare”, ca diferența să se vadă.
 */

const API = "https://generativelanguage.googleapis.com/v1beta";
const key = () => envValue("GEMINI_API_KEY");

type GeminiModel = { name: string; supportedGenerationMethods?: string[] };

/** Versiunea unui model Flash din nume („gemini-2.5-flash” → 2.5); null dacă nu e un Flash stabil sau preview simplu. */
export function flashVersion(id: string): number | null {
  const m = /^gemini-(\d+(?:\.\d+)?)-flash(?:-preview)?$/.exec(id);
  return m ? parseFloat(m[1]) : null;
}

/**
 * Modelele Flash ale cheii, în ordinea în care le încercăm: cel mai nou întâi, la aceeași versiune
 * varianta stabilă înaintea celei „preview”, iar Flash-Lite la urmă (rezervă când Flash nu are cotă gratuită).
 */
export function flashCandidates(models: GeminiModel[]): string[] {
  const ids = models
    .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""));
  const full = ids.filter((id) => flashVersion(id) !== null);
  // Stabile întâi (cele „preview” sunt des supraîncărcate și mai scumpe), apoi după versiune.
  full.sort((a, b) => Number(a.includes("preview")) - Number(b.includes("preview")) || flashVersion(b)! - flashVersion(a)!);
  const lite = ids.filter((id) => /^gemini-\d+(?:\.\d+)?-flash-lite$/.test(id)).sort().reverse();
  return [...full, ...lite];
}
export const pickFlashModel = (models: GeminiModel[]): string | null => flashCandidates(models)[0] ?? null;

let detected: { at: number; models: string[] } | null = null;
async function candidateModels(): Promise<string[]> {
  const fixed = envValue("GEMINI_MODEL");
  if (fixed) return [fixed];
  if (detected && Date.now() - detected.at < 864e5) return detected.models;
  const r = await fetch(`${API}/models?pageSize=200`, { headers: { "x-goog-api-key": key() }, signal: AbortSignal.timeout(15000) });
  const text = await r.text();
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${text.slice(0, 300)}`);
  const models = flashCandidates((JSON.parse(text).models ?? []) as GeminiModel[]);
  if (!models.length) throw new Error("Cheia Gemini nu are niciun model Flash disponibil. Setează GEMINI_MODEL.");
  detected = { at: Date.now(), models };
  return models;
}

/**
 * Modelul care a mers ultima dată (cu sau fără căutare) se încearcă primul data viitoare,
 * ca să nu pierdem cereri pe modele fără cotă gratuită.
 */
let working: { model: string; grounded: boolean } | null = null;
/**
 * Toate modelele fără cotă pe azi: nu mai încercăm până la resetarea Google (miezul nopții, ora Pacificului ≈ 08:00 UTC),
 * ca o analiză să nu piardă câte 16 apeluri și zeci de secunde pe fiecare întrebare. Rularea apare „nu am putut întreba”.
 */
let exhaustedUntil = 0;
export const nextQuotaReset = (now = new Date()) => {
  const r = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 8, 0, 0));
  if (r.getTime() <= now.getTime()) r.setUTCDate(r.getUTCDate() + 1);
  return r.getTime();
};
const skipped = new Set<string>();

/**
 * Cotă gratuită terminată pe zi sau inexistentă („limit: 0”) pentru modelul/funcția cerută. Nu trece cu o reîncercare,
 * așa că trecem la alt model. O limită pe minut (cu retryDelay scurt) e tratată deja în postJson.
 */
export const isQuotaExhausted = (msg: string) =>
  /HTTP 429/.test(msg) && /(PerDay|per day|limit: 0|free_?tier|exceeded your current quota)/i.test(msg);

/** Gândirea cea mai ieftină: Gemini 3+ folosește „thinkingLevel”, modelele mai vechi „thinkingBudget”. */
export function thinkingFor(model: string) {
  const v = parseFloat(/^gemini-(\d+(?:\.\d+)?)/.exec(model)?.[1] ?? "0");
  return v >= 3 ? { thinkingLevel: "minimal" } : { thinkingBudget: 0 };
}

/** Refuz al căutării Google pentru cheia/modelul acesta (nu o problemă trecătoare). */
export const isGroundingRefused = (msg: string) =>
  /HTTP 4\d\d/.test(msg) && !/HTTP 429/.test(msg) && /(google_search|grounding|search tool|tool.*not (supported|available|enabled))/i.test(msg);

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string }[] }; groundingMetadata?: { groundingChunks?: { web?: { uri: string; title?: string } }[] } }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
};

/** Textul și sursele dintr-un răspuns Gemini. Linkurile sunt redirecționări Google; titlul e de obicei domeniul real. */
export function parseGemini(data: GeminiResponse) {
  const cand = data.candidates?.[0] ?? {};
  const answer = (cand.content?.parts ?? []).map((p) => p.text ?? "").join("");
  const seen = new Set<string>();
  const sources = (cand.groundingMetadata?.groundingChunks ?? [])
    .map((c) => c.web)
    .filter((w): w is { uri: string; title?: string } => !!w?.uri)
    .map((w) => ({ url: w.title && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(w.title) ? `https://${w.title.toLowerCase()}` : w.uri, title: w.title }))
    .filter((s) => !seen.has(s.url) && !!seen.add(s.url));
  const u = data.usageMetadata ?? {};
  return { answer, sources, inputTokens: u.promptTokenCount ?? 0, outputTokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) };
}

/** Cheia e pe planul gratuit doar dacă GEMINI_FREE_TIER=1; implicit socotim costul real (facturare activă). */
export const isGeminiFreeTier = () => envValue("GEMINI_FREE_TIER", "0") === "1";

type Attempt = { model: string; grounded: boolean };
/** Ordinea încercărilor: întâi ce a mers ultima dată, apoi fiecare model cu căutare, apoi fără căutare. */
export function attemptOrder(models: string[], last: Attempt | null): Attempt[] {
  const all: Attempt[] = [...models.map((model) => ({ model, grounded: true })), ...models.map((model) => ({ model, grounded: false }))];
  if (!last) return all;
  const i = all.findIndex((a) => a.model === last.model && a.grounded === last.grounded);
  return i <= 0 ? all : [all[i], ...all.slice(0, i), ...all.slice(i + 1)];
}

export const gemini: Runner = {
  id: "gemini",
  isLive: () => !!key(),
  limits: () => ({
    rpm: Number(envValue("GEMINI_RPM", "8")) || 8,
    perDay: isGeminiFreeTier() ? Number(envValue("GEMINI_DAILY_LIMIT", "200")) || 200 : 0,
  }),
  async run(input: RunInput): Promise<RunOutput> {
    const t0 = Date.now();
    const call = (model: string, grounded: boolean, thinking: boolean) =>
      postJson(`${API}/models/${model}:generateContent`, {
        contents: [{ role: "user", parts: [{ text: input.query }] }],
        ...(grounded ? { tools: [{ google_search: {} }] } : {}),
        generationConfig: { maxOutputTokens: costConfig().maxOutputTokens, ...(thinking ? { thinkingConfig: thinkingFor(model) } : {}) },
      }, { "x-goog-api-key": key() }, Number(envValue("GEMINI_TIMEOUT_MS", "30000")) || 30000) as Promise<GeminiResponse>;

    if (Date.now() < exhaustedUntil) throw new Error("Gemini: cota zilnică gratuită e terminată pe azi (HTTP 429), reîncercăm după resetarea Google");
    let lastError: unknown = null;
    let onlyQuota = true;
    // Fără căutare întrebăm doar dacă cheia nu are voie sau cotă la căutare; un model supraîncărcat nu e un motiv.
    let groundingBlocked = working?.grounded === false;
    for (const a of attemptOrder(await candidateModels(), working)) {
      if (!a.grounded && !groundingBlocked) continue;
      let data: GeminiResponse;
      try {
        try {
          data = await call(a.model, a.grounded, true);
        } catch (e) {
          if (/HTTP 400/.test(String(e)) && /thinking/i.test(String(e))) data = await call(a.model, a.grounded, false);
          else throw e;
        }
      } catch (e) {
        const msg = String(e);
        // Fără cotă pe acest model sau căutarea refuzată: încercăm următoarea variantă. Altă eroare: ne oprim.
        // Model supraîncărcat (503 după reîncercări) sau care nu răspunde la timp: tot următorul model.
        const unavailable = /HTTP 5\d\d|TimeoutError|timed out|aborted due to timeout/i.test(msg);
        if (a.grounded && (isQuotaExhausted(msg) || isGroundingRefused(msg))) groundingBlocked = true;
        if (!isQuotaExhausted(msg) && !/HTTP 404/.test(msg)) onlyQuota = false;
        if (isQuotaExhausted(msg) || (a.grounded && isGroundingRefused(msg)) || /HTTP 404/.test(msg) || unavailable) {
          // O dată pe variantă și proces: de ce am sărit-o (mesajul API-ului, fără chei), ca să se vadă în loguri.
          const tag = `${a.model}${a.grounded ? "+search" : ""}`;
          if (!skipped.has(tag)) { skipped.add(tag); console.log(`AI gemini: sărim ${a.model}${a.grounded ? " cu căutare" : " fără căutare"}: ${msg.slice(0, 300)}`); }
          lastError = e;
          continue;
        }
        throw e;
      }
      if (!working || working.model !== a.model || working.grounded !== a.grounded) console.log(`AI gemini: folosim ${a.model}${a.grounded ? " cu căutare Google" : " fără căutare"}`);
      working = a;
      const out = parseGemini(data);
      const cost = isGeminiFreeTier() ? 0
        : (out.inputTokens * envPrice("GEMINI_IN_PER_M", 0.3) + out.outputTokens * envPrice("GEMINI_OUT_PER_M", 2.5)) / 1e6 + (a.grounded ? envPrice("GEMINI_SEARCH_PER_CALL", 0.035) : 0);
      return { ...out, model: a.grounded ? a.model : `${a.model}${NO_SEARCH_SUFFIX}`, mode: "live", costUsd: cost, latencyMs: Date.now() - t0 };
    }
    // Toate variantele au răspuns „fără cotă pe zi” (sau model retras): nu mai întrebăm până la resetare.
    if (lastError && onlyQuota) { exhaustedUntil = nextQuotaReset(); console.log(`AI gemini: cota zilnică terminată, nu mai întrebăm până la ${new Date(exhaustedUntil).toISOString()}`); }
    throw lastError ?? new Error("Gemini: niciun model disponibil");
  },
};
