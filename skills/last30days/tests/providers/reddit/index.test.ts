import { describe, it, expect } from "vitest";
import { redditProvider } from "../../../scripts/providers/reddit/index.js";
import type { ProviderContext } from "../../../scripts/framework/types.js";

describe("providers/reddit/index", () => {
  it("redditProvider has name 'reddit'", () => {
    expect(redditProvider.name).toBe("reddit");
  });

  it("redditProvider has label 'Reddit'", () => {
    expect(redditProvider.label).toBe("Reddit");
  });

  it("redditProvider.search returns ProviderResult shape", async () => {
    const ctx: ProviderContext = {
      topic: "AI",
      depth: "default",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: {},
    };

    const result = await redditProvider.search(ctx);
    expect(result).toHaveProperty("items");
    expect(result).toHaveProperty("artifact");
    expect(Array.isArray(result.items)).toBe(true);
    expect(result.items).toBeInstanceOf(Array);
  });

  it("artifact includes all three Reddit forms", async () => {
    const ctx: ProviderContext = {
      topic: "AI",
      depth: "default",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: {},
    };

    const result = await redditProvider.search(ctx);
    expect(result.artifact.mode).toBe("keyless");
    expect(result.artifact.forms).toEqual(["keyless", "shreddit", "artic"]);
  });

  it("items have normalized shape with sourceName as subreddit", async () => {
    const ctx: ProviderContext = {
      topic: "AI",
      depth: "default",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      subreddits: ["ArtificialIntelligence"],
      config: {},
    };

    const result = await redditProvider.search(ctx);
    for (const item of result.items) {
      expect(item).toHaveProperty("id");
      expect(item).toHaveProperty("title");
      expect(item).toHaveProperty("url");
      expect(item).toHaveProperty("relevance");
      expect(item).toHaveProperty("engagement");
      expect(item).toHaveProperty("whyRelevant");
      if (item.sourceName) {
        expect(item.sourceName).toMatch(/^r\//);
      }
    }
  });

  it("metadata includes subreddit, author, dedicated flag, and top comments", async () => {
    const ctx: ProviderContext = {
      topic: "AI",
      depth: "default",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      dedicatedSubreddits: ["OpenAI"],
      config: {},
    };

    const result = await redditProvider.search(ctx);
    for (const item of result.items) {
      const meta = item.metadata as Record<string, unknown> | undefined;
      if (meta) {
        expect(meta).toHaveProperty("subreddit");
        expect(meta).toHaveProperty("author");
        expect(meta).toHaveProperty("dedicated");
        expect(meta).toHaveProperty("commentCount");
        expect(meta).toHaveProperty("topComments");
      }
    }
  });
});

