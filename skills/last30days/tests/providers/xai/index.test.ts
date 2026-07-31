import { describe, it, expect, vi } from "vitest";
import { xaiProvider } from "../../../scripts/providers/xai/index.js";
import type { ProviderContext } from "../../../scripts/framework/types.js";

vi.mock("../../../scripts/utils/http.js", () => ({
  createHttpClient: vi.fn(() => ({
    post: vi.fn().mockResolvedValue({
      output: [{ type: "message", content: [{ type: "output_text", text: '{"items": [{"text": "test", "url": "https://x.com/test/1", "relevance": 0.9}]}' }] }],
    }),
  })),
  sourceLog: vi.fn(),
}));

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

