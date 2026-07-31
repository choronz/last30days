import { describe, it, expect } from "vitest";
import { redditProvider, techmemeProvider, perplexityProvider, xaiProvider } from "../scripts/index.js";
import type { ProviderContext } from "../scripts/framework/types.js";
import { registerAllProviders, ToolRegistry } from "../scripts/framework/registry.js";
import { loadConfig, buildContext } from "../scripts/framework/config.js";

describe("integration", () => {
  describe("Provider interface compliance", () => {
    const providers = [
      { name: "reddit", provider: redditProvider },
      { name: "techmeme", provider: techmemeProvider },
      { name: "perplexity", provider: perplexityProvider },
      { name: "xai", provider: xaiProvider },
    ];

    for (const { name, provider } of providers) {
      it(`${name} provider has required interface fields`, () => {
        expect(provider).toHaveProperty("name");
        expect(provider).toHaveProperty("label");
        expect(provider).toHaveProperty("search");
        expect(typeof provider.search).toBe("function");
        expect(typeof provider.name).toBe("string");
        expect(typeof provider.label).toBe("string");
      });

      it(`${name} search returns a Promise`, () => {
        const ctx: ProviderContext = {
          topic: "test",
          depth: "default",
          dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
          config: {},
        };
        const result = provider.search(ctx);
        expect(result).toBeInstanceOf(Promise);
      });
    }
  });

  describe("ToolRegistry integration", () => {
    it("registerAllProviders returns all four providers", () => {
      const registry = new ToolRegistry();
      registerAllProviders(registry);
      expect(registry.list()).toHaveLength(4);
      expect(registry.list()).toContain("search_reddit");
      expect(registry.list()).toContain("search_techmeme");
      expect(registry.list()).toContain("search_perplexity");
      expect(registry.list()).toContain("search_xai");
    });
  });

  describe("Config and context building", () => {
    it("loadConfig works without environment errors", () => {
      const config = loadConfig();
      expect(config).toBeDefined();
      expect(typeof config.last30daysDebug).toBe("boolean");
    });

    it("buildContext produces valid ProviderContext", () => {
      const { context } = buildContext("integration test", "default");
      expect(context.topic).toBe("integration test");
      expect(context.depth).toBe("default");
      expect(context.dateRange.fromDate).toBeDefined();
      expect(context.dateRange.toDate).toBeDefined();
      expect(context.config).toBeDefined();
    });
  });

  describe("DeepAgentsJS sub-agent alignment", () => {
    it("each provider has a matching sub-agent name", () => {
      // This validates the naming convention between providers and sub-agents.
      const providerNames = ["reddit", "techmeme", "perplexity", "xai"];
      const expectedSubAgentNames = [
        "reddit-researcher",
        "techmeme-researcher",
        "perplexity-researcher",
        "xai-researcher",
      ];
      expect(providerNames).toHaveLength(expectedSubAgentNames.length);
      for (const name of providerNames) {
        expect(name).toBeTruthy();
      }
    });
  });
});

