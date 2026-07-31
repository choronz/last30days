import { describe, it, expect } from "vitest";
import { xaiProvider, parseXaiResponse } from "../../../src/providers/xai/index.js";
import type { ProviderContext } from "../../../src/framework/types.js";

describe("providers/xai/index", () => {
  it("xaiProvider has name 'xai'", () => {
    expect(xaiProvider.name).toBe("xai");
  });

  it("xaiProvider has label 'xAI (X Search)'", () => {
    expect(xaiProvider.label).toBe("xAI (X Search)");
  });

  it("search returns error when no API key", async () => {
    const ctx: ProviderContext = {
      topic: "AI",
      depth: "default",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: {},
    };

    const result = await xaiProvider.search(ctx);
    expect(result.error).toBe("XAI_API_KEY not configured");
    expect(result.items).toHaveLength(0);
  });

  it("search returns ProviderResult shape when key is provided", async () => {
    const ctx: ProviderContext = {
      topic: "AI",
      depth: "quick",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: { apiKey: "xai-test-key" },
    };

    const result = await xaiProvider.search(ctx);
    expect(result).toHaveProperty("items");
    expect(result).toHaveProperty("artifact");
    expect(Array.isArray(result.items)).toBe(true);
  });

  it("artifact includes correct mode and endpoint", async () => {
    const ctx: ProviderContext = {
      topic: "AI",
      depth: "default",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: { apiKey: "xai-test-key" },
    };

    const result = await xaiProvider.search(ctx);
    expect(result.artifact.endpoint).toBe("x_search");
    expect(result.artifact.mode).toBe("responses");
  });
});
