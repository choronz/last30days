import { describe, it, expect, vi, beforeEach } from "vitest";
import { fetchArcticScores, clearArcticCache } from "../../../scripts/providers/reddit/arctic.js";

const mockGet = vi.hoisted(() => vi.fn());

vi.mock("../../../scripts/utils/http.js", () => ({
  createHttpClient: vi.fn(() => ({ get: mockGet })),
  HTTPError: class extends Error {
    status?: number;
    constructor(message: string, status?: number) {
      super(message);
      this.status = status;
    }
  },
  sourceLog: vi.fn(),
}));

describe("providers/reddit/arctic", () => {
  beforeEach(() => {
    clearArcticCache();
    mockGet.mockReset();
  });

  it("returns an empty Map for an empty input array", async () => {
    const result = await fetchArcticScores([]);
    expect(result.size).toBe(0);
    expect(mockGet).not.toHaveBeenCalled();
  });

  it("returns an empty Map for null/undefined ids", async () => {
    const result = await fetchArcticScores([""]);
    expect(result.size).toBe(0);
    expect(mockGet).not.toHaveBeenCalled();
  });

  it("deduplicates post IDs before fetching", async () => {
    mockGet.mockResolvedValue({
      data: [{ id: "abc123", score: 100, num_comments: 5 }],
    });
    const result1 = await fetchArcticScores(["abc123"]);
    const result2 = await fetchArcticScores(["abc123"]);
    expect(result1).toBeInstanceOf(Map);
    expect(result2).toBeInstanceOf(Map);
    // Second call should hit cache — API called only once.
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(result1.get("abc123")).toEqual({ score: 100, numComments: 5 });
    expect(result2.get("abc123")).toEqual({ score: 100, numComments: 5 });
  });

  it("returns a Map with string keys and {score, numComments} values", async () => {
    mockGet.mockResolvedValue({
      data: [
        { id: "abc123", score: 100, num_comments: 5 },
        { id: "xyz789", score: 200, num_comments: 10 },
      ],
    });
    const result = await fetchArcticScores(["abc123", "xyz789"]);
    expect(result).toBeInstanceOf(Map);
    expect(result.size).toBe(2);
    for (const [key, value] of result) {
      expect(typeof key).toBe("string");
      expect(value).toHaveProperty("score");
      expect(value).toHaveProperty("numComments");
      expect(typeof value.score).toBe("number");
      expect(typeof value.numComments).toBe("number");
    }
  });

  it("never throws — returns empty Map on network error", async () => {
    mockGet.mockRejectedValue(new Error("network down"));
    const result = await fetchArcticScores(["nonexistent-post-id"]);
    expect(result).toBeInstanceOf(Map);
    expect(result.size).toBe(0);
  });

  it("strips t3_ prefix from Reddit full IDs", async () => {
    mockGet.mockResolvedValue({
      data: [{ id: "t3_abc123", score: 42, num_comments: 3 }],
    });
    const result = await fetchArcticScores(["t3_abc123"]);
    expect(result).toBeInstanceOf(Map);
    expect(result.get("abc123")).toEqual({ score: 42, numComments: 3 });
    expect(result.has("t3_abc123")).toBe(false);
  });
});

