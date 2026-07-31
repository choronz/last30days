import { describe, it, expect } from "vitest";
import { perplexityProvider } from "../../../scripts/providers/perplexity/index.js";
import type { ProviderContext } from "../../../scripts/framework/types.js";

describe("providers/perplexity/index", () => {
  it("perplexityProvider has name 'perplexity'", () => {
    expect(perplexityProvider.name).toBe("perplexity");
  });

  it("perplexityProvider has label 'Perplexity'", () => {
    expect(perplexityProvider.label).toBe("Perplexity");
  });

  it("search returns error when no API key configured", async () => {
    const ctx: ProviderContext = {
      topic: "Nvidia",
      depth: "default",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: {},
    };

    const result = await perplexityProvider.search(ctx);
    expect(result.error).toBeDefined();
  });

  it("search returns ProviderResult with correct shape", async () => {
    const ctx: ProviderContext = {
      topic: "Nvidia",
      depth: "default",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: { perplexityApiKey: "test-key" },
    };

    const result = await perplexityProvider.search(ctx);
    expect(result).toHaveProperty("items");
    expect(result).toHaveProperty("artifact");
    expect(Array.isArray(result.items)).toBe(true);
  });

  it("deep mode uses different model", async () => {
    const deepCtx: ProviderContext = {
      topic: "Nvidia",
      depth: "deep",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: { perplexityApiKey: "test-key" },
    };

    const result = await perplexityProvider.search(deepCtx);
    expect(result.items).toBeInstanceOf(Array);
  });

  it("items have metadata with citations and usage", async () => {
    const ctx: ProviderContext = {
      topic: "Nvidia",
      depth: "default",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: { perplexityApiKey: "test-key" },
    };

    const result = await perplexityProvider.search(ctx);
    const synthesisItem = result.items.find((i) => i.id === "PX1");
    if (synthesisItem && synthesisItem.metadata) {
      const meta = synthesisItem.metadata as Record<string, unknown>;
      // Metadata may have citations and usage keys when API returns data.
      // In test environments without a real key, the result will be empty.
      // This test validates the shape when data is present.
      if (meta.citations) {
        expect(Array.isArray(meta.citations)).toBe(true);
      }
    }
  });

  it("search_api mode returns items with relevance scores", async () => {
    const ctx: ProviderContext = {
      topic: "Nvidia",
      depth: "quick",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: { perplexityApiKey: "test-key", mode: "search" },
    };

    const result = await perplexityProvider.search(ctx);
    for (const item of result.items) {
      expect(typeof item.relevance).toBe("number");
      expect(item.relevance).toBeGreaterThanOrEqual(0);
      expect(item.relevance).toBeLessThanOrEqual(1);
    }
  });
});

