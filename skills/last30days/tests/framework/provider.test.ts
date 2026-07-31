import { describe, it, expect, vi } from "vitest";
import { BaseProvider } from "../../scripts/framework/provider.js";
import type { ProviderResult, SourceItem } from "../../scripts/framework/types.js";

describe("framework/provider", () => {
  it("BaseProvider.execute returns error when topic is empty", async () => {
    class TestProvider extends BaseProvider {
      name = "test";
      label = "Test";
      async search(): Promise<ProviderResult> {
        return { items: [], artifact: {} };
      }
    }

    const provider = new TestProvider();
    const result = await provider.execute({ topic: "", depth: "default", dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" }, config: {} });
    expect(result.artifact.error).toBe("topic is required");
    expect(result.items).toHaveLength(0);
  });

  it("BaseProvider.execute returns error when dateRange is missing", async () => {
    class TestProvider extends BaseProvider {
      name = "test";
      label = "Test";
      async search(): Promise<ProviderResult> {
        return { items: [], artifact: {} };
      }
    }

    const provider = new TestProvider();
    const result = await provider.execute({ topic: "test", depth: "default", dateRange: { fromDate: "", toDate: "" }, config: {} });
    expect(result.artifact.error).toBe("dateRange (fromDate, toDate) is required");
  });

  it("BaseProvider.execute calls search on valid input", async () => {
    const mockSearch = vi.fn().mockResolvedValue({
      items: [{ id: "1", title: "Test", url: "https://example.com", date: null, engagement: {}, relevance: 1.0, whyRelevant: "test" }] as SourceItem[],
      artifact: { label: "test" },
    });

    class TestProvider extends BaseProvider {
      name = "test";
      label = "Test";
      async search(): Promise<ProviderResult> {
        return mockSearch();
      }
    }

    const provider = new TestProvider();
    const result = await provider.execute({
      topic: "test",
      depth: "default",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: {},
    });
    expect(mockSearch).toHaveBeenCalledOnce();
    expect(result.items).toHaveLength(1);
    expect(result.items[0].title).toBe("Test");
  });

  it("BaseProvider.execute catches search errors gracefully", async () => {
    const provider = new (class extends BaseProvider {
      name = "test";
      label = "Test";
      async search(): Promise<ProviderResult> { throw new Error("network failure"); }
    })();

    const result = await provider.execute({
      topic: "test",
      depth: "default",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: {},
    });
    expect(result.error).toBe("network failure");
    expect(result.items).toHaveLength(0);
  });

  it("validate returns null for valid context", async () => {
    class TestProvider extends BaseProvider {
      name = "test";
      label = "Test";
      async search(): Promise<ProviderResult> { return { items: [], artifact: {} }; }
    }

    const provider = new TestProvider();
    const error = await provider.validate({
      topic: "valid",
      depth: "default",
      dateRange: { fromDate: "2026-05-01", toDate: "2026-05-30" },
      config: {},
    });
    expect(error).toBeNull();
  });
});

