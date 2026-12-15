import { envPrice, envValue } from "./http";
import { isModelUnavailable } from "./grok";

/**
 * Modelul OpenAI folosit pentru ChatGPT (măsurătoare și scrieri). OpenAI retrage modele (gpt-5-mini oprit pe 11.12.2026,
 * înlocuitor oficial gpt-6.1-terra, KNOWLEDGE B71): un model retras nu mai blochează toate întrebările ChatGPT.
 * Ordinea: modelul din variabila de mediu (dacă e setat), apoi lista de mai jos; primul care merge e ținut minte.
 * Când niciunul nu merge, logul spune ce modele vede cheia (GET /v1/models), ca să alegem fără să ghicim.
 */
export const OPENAI_CANDIDATES: [string, [number, number]][] = [
  // Prețuri estimative pe 1M tokeni [intrare, ieșire]; se pot fixa cu OPENAI_IN_PER_M / OPENAI_OUT_PER_M.
  ["gpt-6.1-terra", [1, 5]],
];

/** Prețul pe 1M tokeni pentru un model: variabila de mediu, altfel lista, altfel prețul celui mai scump candidat. */
export function openAiPrice(model: string): [number, number] {
  const known = OPENAI_CANDIDATES.find(([m]) => model.startsWith(m))?.[1] ?? [1, 5];
  return [envPrice("OPENAI_IN_PER_M", known[0]), envPrice("OPENAI_OUT_PER_M", known[1])];
}

const working = new Map<string, string>();
/** Doar pentru teste. */
export const resetOpenAiModel = () => working.clear();

/** Ordinea în care încercăm modelele pentru o variabilă de mediu (OPENAI_MODEL, FIX_OPENAI_MODEL). Pură, testată. */
export function openAiOrder(envKey: string): string[] {
  const fixed = envValue(envKey);
  const remembered = working.get(envKey);
  return [...new Set([remembered, fixed, ...OPENAI_CANDIDATES.map(([m]) => m)].filter((m): m is string => !!m))];
}

/** Modelele de text pe care le vede cheia (pentru log), fără audio/imagine/embedding. */
async function availableModels(): Promise<string> {
  try {
    const r = await fetch("https://api.openai.com/v1/models", { headers: { authorization: `Bearer ${envValue("OPENAI_API_KEY")}` }, signal: AbortSignal.timeout(15000) });
    const j = (await r.json()) as { data?: { id: string }[] };
    return (j.data ?? []).map((m) => m.id).filter((id) => /^gpt-/.test(id) && !/audio|realtime|tts|transcribe|image|search|embed/.test(id)).sort().join(", ");
  } catch {
    return "nu am putut citi lista";
  }
}

/** Rulează `call` pe primul model disponibil; un model retras sau inexistent trece la următorul. */
export async function withOpenAiModel<T>(envKey: string, call: (model: string) => Promise<T>): Promise<{ out: T; model: string }> {
  let last: unknown = null;
  for (const model of openAiOrder(envKey)) {
    try {
      const out = await call(model);
      if (working.get(envKey) !== model) { working.set(envKey, model); console.log(`AI chatgpt: folosim ${model}`); }
      return { out, model };
    } catch (e) {
      if (!isModelUnavailable(String(e))) throw e;
      console.warn(`AI chatgpt: ${model} nu mai e disponibil (${String(e).slice(0, 160)}), încercăm următorul`);
      if (working.get(envKey) === model) working.delete(envKey);
      last = e;
    }
  }
  console.error(`AI chatgpt: niciun model din listă nu merge. Modele văzute de cheie: ${await availableModels()}`);
  throw last ?? new Error("Niciun model OpenAI disponibil.");
}
