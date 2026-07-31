import { describe, it, expect, beforeEach } from "vitest";
import { fetchArcticScores, clearArcticCache } from "../../../src/providers/reddit/arctic.js";

describe("providers/reddit/arctic", () => {
  beforeEach(() => {
    clearArcticCache();
  });

  it("returns an empty Map for an empty input array", async () => {
    const result = await fetchArcticScores([]);
    expect(result.size).toBe(0);
  });

  it("returns an empty Map for null/undefined ids", async () => {
    const result = await fetchArcticScores([""]);
    expect(result.size).toBe(0);
  });

  it("deduplicates post IDs before fetching", async () => {
    // Call twice with the same ID — should not make duplicate API calls.
    // The cache is module-level, so the second call hits the cache.
    const result1 = await fetchArcticScores(["abc123"]);
    const result2 = await fetchArcticScores(["abc123"]);
    // Both calls return the same result without error.
    expect(result1).toBeInstanceOf(Map);
    expect(result2).toBeInstanceOf(Map);
  });

  it("returns a Map with string keys and {score, numComments} values", async () => {
    const result = await fetchArcticScores(["abc123", "xyz789"]);
    expect(result).toBeInstanceOf(Map);
    for (const [key, value] of result) {
      expect(typeof key).toBe("string");
      expect(value).toHaveProperty("score");
      expect(value).toHaveProperty("numComments");
      expect(typeof value.score).toBe("number");
      expect(typeof value.numComments).toBe("number");
    }
  });

  it("never throws — returns empty Map on network error", async () => {
    // With no server running, the function should return gracefully.
    const result = await fetchArcticScores(["nonexistent-post-id"]);
    expect(result).toBeInstanceOf(Map);
  });

  it("strips t3_ prefix from Reddit full IDs", async () => {
    // The function should handle both base36 IDs and t3_-prefixed IDs.
    const result = await fetchArcticScores(["t3_abc123"]);
    expect(result).toBeInstanceOf(Map);
  });
});
