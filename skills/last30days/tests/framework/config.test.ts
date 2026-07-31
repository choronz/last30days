import { describe, it, expect, beforeEach } from "vitest";
import { loadConfig, buildContext } from "../../scripts/framework/config.js";

describe("framework/config", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  it("loadConfig returns an object with default values", () => {
    const config = loadConfig();
    expect(config).toBeDefined();
    expect(config.xaiApiKey).toBeUndefined();
    expect(config.perplexityApiKey).toBeUndefined();
    expect(config.includeSources).toBeUndefined();
  });

  it("loadConfig reads XAI_API_KEY from env", () => {
    process.env.XAI_API_KEY = "xai-test-key-123";
    const config = loadConfig();
    expect(config.xaiApiKey).toBe("xai-test-key-123");
  });

  it("loadConfig reads PERPLEXITY_API_KEY from env", () => {
    process.env.PERPLEXITY_API_KEY = "perp-test-key";
    const config = loadConfig();
    expect(config.perplexityApiKey).toBe("perp-test-key");
  });

  it("loadConfig reads OPENROUTER_API_KEY from env", () => {
    process.env.OPENROUTER_API_KEY = "or-test-key";
    const config = loadConfig();
    expect(config.openrouterApiKey).toBe("or-test-key");
  });

  it("loadConfig parses LAST30DAYS_DEBUG correctly", () => {
    process.env.LAST30DAYS_DEBUG = "true";
    const config = loadConfig();
    expect(config.last30daysDebug).toBe(true);
  });

  it("loadConfig parses INCLUDE_SOURCES as a Set", () => {
    process.env.INCLUDE_SOURCES = "reddit,techmeme,perplexity";
    const config = loadConfig();
    expect(config.includeSources).toBeInstanceOf(Set);
    expect(config.includeSources!.has("reddit")).toBe(true);
    expect(config.includeSources!.has("techmeme")).toBe(true);
    expect(config.includeSources!.has("perplexity")).toBe(true);
  });

  it("loadConfig parses LAST30DAYS_REDDIT_SC_MIN_ITEMS as number", () => {
    process.env.LAST30DAYS_REDDIT_SC_MIN_ITEMS = "5";
    const config = loadConfig();
    expect(config.redditScMinItems).toBe(5);
  });

  it("loadConfig falls back to 600 for deep timeout when unset", () => {
    delete process.env.LAST30DAYS_PERPLEXITY_DEEP_TIMEOUT_SECONDS;
    const config = loadConfig();
    expect(config.perplexityDeepTimeoutSeconds).toBe(600);
  });

  it("loadConfig parses LAST30DAYS_PERPLEXITY_MODE", () => {
    process.env.LAST30DAYS_PERPLEXITY_MODE = "search";
    const config = loadConfig();
    expect(config.last30daysPerplexityMode).toBe("search");
  });

  describe("buildContext", () => {
    it("returns a valid ProviderContext", () => {
      const { context } = buildContext("AI earnings", "default");
      expect(context.topic).toBe("AI earnings");
      expect(context.depth).toBe("default");
      expect(context.dateRange).toBeDefined();
      expect(context.dateRange.fromDate).toBeDefined();
      expect(context.dateRange.toDate).toBeDefined();
    });

    it("includes subreddits when provided", () => {
      const { context } = buildContext("AI", "default", {
        subreddits: ["machinelearning", "AI"],
      });
      expect(context.subreddits).toEqual(["machinelearning", "AI"]);
    });

    it("includes dedicatedSubreddits when provided", () => {
      const { context } = buildContext("Kanye", "default", {
        dedicatedSubreddits: ["WestSubEver"],
      });
      expect(context.dedicatedSubreddits).toEqual(["WestSubEver"]);
    });

    it("merges extra config into ProviderContext.config", () => {
      const { context } = buildContext("test", "default", {
        config: { last30daysPerplexityModel: "sonar-pro" },
      });
      expect((context.config as Record<string, unknown>).last30daysPerplexityModel).toBe("sonar-pro");
    });
  });
});

