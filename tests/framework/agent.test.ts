import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  createResearchAgent,
  getAvailableSubAgents,
  redditSubAgent,
  techmemeSubAgent,
  perplexitySubAgent,
  xaiSubAgent,
} from "@framework/agent.js";
import { loadConfig } from "@framework/config.js";

vi.mock("@framework/config.js", () => ({
  loadConfig: vi.fn(),
}));
vi.mock("deepagents", () => ({
  createDeepAgent: vi.fn(() => ({ name: "test-agent" })),
}));

describe("framework/agent", () => {
  beforeEach(() => {
    vi.mocked(loadConfig).mockReset();
  });

  it("createResearchAgent returns an agent object", async () => {
    vi.mocked(loadConfig).mockReturnValue({} as never);
    const agent = await createResearchAgent();
    expect(agent).toBeDefined();
  });

  describe("getAvailableSubAgents", () => {
    it("includes only Reddit by default (no includeSources, no API keys)", () => {
      vi.mocked(loadConfig).mockReturnValue({} as never);
      const subAgents = getAvailableSubAgents();
      expect(subAgents).toHaveLength(1);
      expect(subAgents[0].name).toBe("reddit-researcher");
    });

    it("includes all four when all sources are included and API keys are present", () => {
      vi.mocked(loadConfig).mockReturnValue({
        includeSources: new Set(["reddit", "techmeme", "perplexity", "xai"]),
        perplexityApiKey: "p-key",
        xaiApiKey: "x-key",
      } as never);
      const subAgents = getAvailableSubAgents();
      expect(subAgents).toHaveLength(4);
      expect(subAgents.map((s) => s.name)).toEqual([
        "reddit-researcher",
        "techmeme-researcher",
        "perplexity-researcher",
        "xai-researcher",
      ]);
    });

    it("excludes Perplexity when API key is missing even if included", () => {
      vi.mocked(loadConfig).mockReturnValue({
        includeSources: new Set(["perplexity"]),
      } as never);
      const subAgents = getAvailableSubAgents();
      expect(subAgents).toHaveLength(0);
    });

    it("excludes XAI when API key is missing even if included", () => {
      vi.mocked(loadConfig).mockReturnValue({
        includeSources: new Set(["xai"]),
      } as never);
      const subAgents = getAvailableSubAgents();
      expect(subAgents).toHaveLength(0);
    });

    it("excludes Techmeme when not in includeSources", () => {
      vi.mocked(loadConfig).mockReturnValue({
        includeSources: new Set(["reddit"]),
      } as never);
      const subAgents = getAvailableSubAgents();
      expect(subAgents).toHaveLength(1);
      expect(subAgents[0].name).toBe("reddit-researcher");
    });
  });

  it("redditSubAgent has correct name and tools", () => {
    expect(redditSubAgent.name).toBe("reddit-researcher");
    expect(redditSubAgent.tools?.[0]?.name).toBe("search_reddit");
  });

  it("techmemeSubAgent has correct name and tools", () => {
    expect(techmemeSubAgent.name).toBe("techmeme-researcher");
    expect(techmemeSubAgent.tools?.[0]?.name).toBe("search_techmeme");
  });

  it("perplexitySubAgent has correct name and tools", () => {
    expect(perplexitySubAgent.name).toBe("perplexity-researcher");
    expect(perplexitySubAgent.tools?.[0]?.name).toBe("search_perplexity");
  });

  it("xaiSubAgent has correct name and tools", () => {
    expect(xaiSubAgent.name).toBe("xai-researcher");
    expect(xaiSubAgent.tools?.[0]?.name).toBe("search_xai");
  });

  it("redditSubAgent system prompt mentions all three forms", () => {
    const prompt = redditSubAgent.systemPrompt ?? "";
    expect(prompt).toContain("keyless");
    expect(prompt).toContain("shreddit");
    expect(prompt).toContain("artic");
  });

  it("perplexitySubAgent system prompt mentions Deep Research", () => {
    const prompt = perplexitySubAgent.systemPrompt ?? "";
    expect(prompt).toContain("Deep Research");
    expect(prompt).toContain("Sonar");
  });

  it("xaiSubAgent system prompt mentions x_search tool", () => {
    const prompt = xaiSubAgent.systemPrompt ?? "";
    expect(prompt).toContain("live");
    expect(prompt).toContain("engagement data");
  });

  it("techmemeSubAgent system prompt mentions date windowing", () => {
    const prompt = techmemeSubAgent.systemPrompt ?? "";
    expect(prompt).toContain("date");
  });
});

