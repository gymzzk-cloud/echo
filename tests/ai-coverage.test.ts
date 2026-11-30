import { describe, expect, it } from "vitest";
import { notAskedProviders } from "@/core/ai/coverage";

const act = (live: string[], off: Record<string, "key" | "off"> = {}) =>
  (["chatgpt", "gemini", "perplexity", "claude", "aioverview", "aimode", "copilot", "grok", "meta"] as const)
    .map((id) => ({ id, live: live.includes(id), off: live.includes(id) ? null : (off[id] ?? "key") }));

describe("notAskedProviders", () => {
  it("lists the AIs without a key that gave no answer, in panel order", () => {
    const r = notAskedProviders(act(["chatgpt", "claude", "gemini"]), ["chatgpt", "claude", "gemini"]);
    expect(r.map((x) => x.id)).toEqual(["perplexity", "aioverview", "aimode", "copilot", "grok", "meta"]);
    expect(r.every((x) => x.reason === "key")).toBe(true);
  });
  it("keeps out an AI that answered in the period even if its key was removed since", () => {
    expect(notAskedProviders(act(["chatgpt"]), ["chatgpt", "grok"]).map((x) => x.id)).not.toContain("grok");
  });
  it("says 'off' for an AI switched off in configuration", () => {
    expect(notAskedProviders(act(["chatgpt"], { copilot: "off" }), []).find((x) => x.id === "copilot")?.reason).toBe("off");
  });
  it("returns nothing when every AI is live", () => {
    expect(notAskedProviders(act(["chatgpt", "gemini", "perplexity", "claude", "aioverview", "aimode", "copilot", "grok", "meta"]), [])).toEqual([]);
  });
});
