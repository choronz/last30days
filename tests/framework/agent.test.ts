import { describe, it, expect } from "vitest";
import {
  createResearchAgent,
  redditSubAgent,
  techmemeSubAgent,
  perplexitySubAgent,
  xaiSubAgent,
} from "../../src/framework/agent.js";

describe("framework/agent", () => {
  it("createResearchAgent returns an agent object", async () => {
    const agent = await createResearchAgent();
    expect(agent).toBeDefined();
    expect(agent.name).toBe("last30days-researcher");
  });

  it("redditSubAgent has correct name and tools", () => {
    expect(redditSubAgent.name).toBe("reddit-researcher");
    expect(redditSubAgent.tools).toContain("search_reddit");
  });

  it("techmemeSubAgent has correct name and tools", () => {
    expect(techmemeSubAgent.name).toBe("techmeme-researcher");
    expect(techmemeSubAgent.tools).toContain("search_techmeme");
  });

  it("perplexitySubAgent has correct name and tools", () => {
    expect(perplexitySubAgent.name).toBe("perplexity-researcher");
    expect(perplexitySubAgent.tools).toContain("search_perplexity");
  });

  it("xaiSubAgent has correct name and tools", () => {
    expect(xaiSubAgent.name).toBe("xai-researcher");
    expect(xaiSubAgent.tools).toContain("search_xai");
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
    expect(prompt).toContain("x_search");
    expect(prompt).toContain("live");
  });

  it("techmemeSubAgent system prompt mentions date windowing", () => {
    const prompt = techmemeSubAgent.systemPrompt ?? "";
    expect(prompt).toContain("date");
  });

  it("parent agent system prompt mentions sub-agent orchestration", async () => {
    const agent = await createResearchAgent();
    const systemPrompt = agent.systemPrompt ?? "";
    expect(systemPrompt).toContain("sub-agent");
    expect(systemPrompt).toContain("synthesize");
    expect(systemPrompt).toContain("deduplicated");
  });
});
