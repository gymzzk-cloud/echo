import { afterEach, describe, expect, it, vi } from "vitest";
import { OPENAI_CANDIDATES, openAiOrder, resetOpenAiModel, withOpenAiModel } from "@/core/ai/openai-model";
import { measuredCaveat } from "@/core/engine-view";

afterEach(() => { resetOpenAiModel(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("modelul OpenAI (B71: gpt-5-mini oprit pe 11.12.2026)", () => {
  it("încearcă întâi modelul din variabila de mediu, apoi lista, fără dubluri", () => {
    vi.stubEnv("OPENAI_MODEL", "gpt-5-mini");
    expect(openAiOrder("OPENAI_MODEL")).toEqual(["gpt-5-mini", ...OPENAI_CANDIDATES.map(([m]) => m)]);
  });

  it("un model retras trece la următorul și îl ține minte pe cel care merge", async () => {
    vi.stubEnv("OPENAI_MODEL", "gpt-5-mini");
    const seen: string[] = [];
    const call = async (model: string) => {
      seen.push(model);
      if (model === "gpt-5-mini") throw new Error("HTTP 404: The model `gpt-5-mini` has been deprecated, learn more here");
      return "ok";
    };
    const r = await withOpenAiModel("OPENAI_MODEL", call);
    expect(r).toEqual({ out: "ok", model: OPENAI_CANDIDATES[0][0] });
    expect(openAiOrder("OPENAI_MODEL")[0]).toBe(OPENAI_CANDIDATES[0][0]);
    await withOpenAiModel("OPENAI_MODEL", call);
    expect(seen).toEqual(["gpt-5-mini", OPENAI_CANDIDATES[0][0], OPENAI_CANDIDATES[0][0]]);
  });

  it("altă eroare (cheie greșită, limită) nu schimbă modelul", async () => {
    await expect(withOpenAiModel("OPENAI_MODEL", async () => { throw new Error("HTTP 401: Incorrect API key"); })).rejects.toThrow("401");
  });

  it("când niciun model nu merge, aruncă eroarea (și logul spune ce modele are cheia)", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ data: [{ id: "gpt-x" }] })));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(withOpenAiModel("OPENAI_MODEL", async (m) => { throw new Error(`HTTP 404: The model \`${m}\` does not exist`); })).rejects.toThrow("404");
    expect(String(err.mock.calls[0][0])).toContain("gpt-x");
  });
});

describe("cardul ChatGPT spune ce nu e cifra", () => {
  it("doar la ChatGPT, cu numărul de întrebări", () => {
    expect(measuredCaveat({ provider: "chatgpt", answers: 28 })).toContain("28 întrebări");
    expect(measuredCaveat({ provider: "claude", answers: 28 })).toBeNull();
  });
});
