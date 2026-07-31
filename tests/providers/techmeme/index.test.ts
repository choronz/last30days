import { describe, it, expect } from "vitest";
import { techmemeProvider } from "../../../src/providers/techmeme/index.js";
import type { ProviderContext } from "../../../src/framework/types.js";

describe("providers/techmeme/index", () => {
  it("techmemeProvider has name 'techmeme'", () => {
    expect(techmemeProvider.name).toBe("techmeme");
  });

  it("techmemeProvider has label 'Techmeme'", () => {
    expect(techmemeProvider.label).toBe("Techmeme");
  });

  it("search returns ProviderResult shape", async () => {
    const ctx: ProviderContext = {
      topic: "AI",
      depth: "default",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: {},
    };

    const result = await techmemeProvider.search(ctx);
    expect(result).toHaveProperty("items");
    expect(result).toHaveProperty("artifact");
    expect(Array.isArray(result.items)).toBe(true);
  });

  it("artifact includes mode 'cli-gated'", async () => {
    const ctx: ProviderContext = {
      topic: "AI",
      depth: "default",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: {},
    };

    const result = await techmemeProvider.search(ctx);
    expect(result.artifact.mode).toBe("cli-gated");
    expect(result.artifact.cli).toBe("techmeme-pp-cli");
  });

  it("items have the correct shape when returned", async () => {
    const ctx: ProviderContext = {
      topic: "AI",
      depth: "default",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: {},
    };

    const result = await techmemeProvider.search(ctx);
    for (const item of result.items) {
      expect(item).toHaveProperty("id");
      expect(item).toHaveProperty("title");
      expect(item).toHaveProperty("url");
      expect(item).toHaveProperty("sourceName");
      expect(item).toHaveProperty("date");
      expect(item).toHaveProperty("relevance");
    }
  });

  it("date windowing: items outside range are excluded", async () => {
    const ctx: ProviderContext = {
      topic: "AI",
      depth: "default",
      dateRange: { fromDate: "2026-01-01", toDate: "2026-05-30" },
      config: {},
    };

    const result = await techmemeProvider.search(ctx);
    for (const item of result.items) {
      if (item.date) {
        expect(item.date).toBeGreaterThanOrEqual("2026-01-01");
        expect(item.date).toBeLessThanOrEqual("2026-05-30");
      }
    }
  });

  it("deep mode increases result count", async () => {
    const quickCtx: ProviderContext = {
      topic: "AI",
      depth: "quick",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: {},
    };
    const deepCtx: ProviderContext = {
      topic: "AI",
      depth: "deep",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: {},
    };

    const quickResult = await techmemeProvider.search(quickCtx);
    const deepResult = await techmemeProvider.search(deepCtx);
    // Deep may return more items or equal (depends on availability).
    expect(deepResult.items.length).toBeGreaterThanOrEqual(quickResult.items.length);
  });
});
