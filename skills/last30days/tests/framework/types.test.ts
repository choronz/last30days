import { describe, it, expect } from "vitest";
import type { SourceItem, ProviderContext, DateRange, Depth, Engagement } from "../../scripts/framework/types.js";

describe("framework/types", () => {
  it("Depth type accepts valid values", () => {
    const depths: Depth[] = ["quick", "default", "deep"];
    expect(depths).toHaveLength(3);
  });

  it("DateRange has fromDate and toDate", () => {
    const range: DateRange = { fromDate: "2026-05-01", toDate: "2026-05-30" };
    expect(range.fromDate).toBe("2026-05-01");
    expect(range.toDate).toBe("2026-05-30");
  });

  it("Engagement supports all metric fields", () => {
    const eng: Engagement = { score: 42, numComments: 7, likes: 100, reposts: 25, replies: 15, quotes: 5 };
    expect(eng.score).toBe(42);
    expect(eng.numComments).toBe(7);
    expect(eng.likes).toBe(100);
  });

  it("SourceItem has all required fields", () => {
    const item: SourceItem = {
      id: "R1",
      title: "Test post",
      url: "https://example.com/post/1",
      date: "2026-05-15",
      engagement: { score: 10 },
      relevance: 0.85,
      whyRelevant: "matches query",
    };
    expect(item.id).toBe("R1");
    expect(item.relevance).toBe(0.85);
    expect(item.excerpt).toBeUndefined();
  });

  it("ProviderContext includes optional subreddits and dedicatedSubreddits", () => {
    const ctx: ProviderContext = {
      topic: "Nvidia",
      depth: "default",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      subreddits: ["Grafica", "nvidia"],
      dedicatedSubreddits: ["Nvidia"],
      config: { xaiApiKey: "test-key" },
    };
    expect(ctx.subreddits).toEqual(["Grafica", "nvidia"]);
    expect(ctx.dedicatedSubreddits).toEqual(["Nvidia"]);
  });

  it("ProviderResult can hold error", () => {
    const result = { items: [] as SourceItem[], artifact: {}, error: "timeout" };
    expect(result.error).toBe("timeout");
    expect(result.items).toHaveLength(0);
  });
});

