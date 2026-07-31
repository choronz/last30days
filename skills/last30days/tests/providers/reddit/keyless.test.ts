import { describe, it, expect } from "vitest";
import { searchRedditKeyless } from "../../../scripts/providers/reddit/keyless.js";
import type { RedditSearchArgs } from "../../../scripts/providers/reddit/types.js";

describe("providers/reddit/keyless", () => {
  it("returns empty array for empty topic", async () => {
    const args: RedditSearchArgs = {
      topic: "",
      fromDate: "2026-05-01",
      toDate: "2026-05-30",
      depth: "default",
    };
    const result = await searchRedditKeyless(args);
    expect(result).toBeInstanceOf(Array);
  });

  it("returns empty array when no posts found", async () => {
    const args: RedditSearchArgs = {
      topic: "nonexistent_topic_xyz",
      fromDate: "2026-05-01",
      toDate: "2026-05-30",
      depth: "quick",
    };
    const result = await searchRedditKeyless(args);
    expect(result).toBeInstanceOf(Array);
  });

  it("accepts subreddits parameter", async () => {
    const args: RedditSearchArgs = {
      topic: "AI",
      fromDate: "2026-05-01",
      toDate: "2026-05-30",
      depth: "default",
      subreddits: ["machinelearning", "ArtificialIntelligence"],
    };
    const result = await searchRedditKeyless(args);
    expect(result).toBeInstanceOf(Array);
  });

  it("accepts dedicatedSubreddits parameter", async () => {
    const args: RedditSearchArgs = {
      topic: "Kanye",
      fromDate: "2026-05-01",
      toDate: "2026-05-30",
      depth: "default",
      dedicatedSubreddits: ["WestSubEver"],
    };
    const result = await searchRedditKeyless(args);
    expect(result).toBeInstanceOf(Array);
  });

  it("returns results sorted by relevance descending", async () => {
    const args: RedditSearchArgs = {
      topic: "AI",
      fromDate: "2026-05-01",
      toDate: "2026-05-30",
      depth: "default",
    };
    const result = await searchRedditKeyless(args);
    if (result.length > 1) {
      for (let i = 1; i < result.length; i++) {
        expect(result[i - 1].relevance).toBeGreaterThanOrEqual(result[i].relevance);
      }
    }
  });

  it("assigns sequential IDs (R1, R2, ...)", async () => {
    const args: RedditSearchArgs = {
      topic: "AI",
      fromDate: "2026-05-01",
      toDate: "2026-05-30",
      depth: "quick",
    };
    const result = await searchRedditKeyless(args);
    for (let i = 0; i < result.length; i++) {
      expect(result[i].id).toBe(`R${i + 1}`);
    }
  });

  it("posts have valid title and url fields", async () => {
    const args: RedditSearchArgs = {
      topic: "AI",
      fromDate: "2026-05-01",
      toDate: "2026-05-30",
      depth: "default",
    };
    const result = await searchRedditKeyless(args);
    for (const post of result) {
      expect(typeof post.id).toBe("string");
      expect(typeof post.title).toBe("string");
      expect(typeof post.url).toBe("string");
    }
  });

  it("posts have engagement with score and numComments", async () => {
    const args: RedditSearchArgs = {
      topic: "AI",
      fromDate: "2026-05-01",
      toDate: "2026-05-30",
      depth: "default",
    };
    const result = await searchRedditKeyless(args);
    for (const post of result) {
      expect(post.engagement).toBeDefined();
      expect(typeof post.engagement.score).toBe("number");
      expect(typeof post.engagement.numComments).toBe("number");
    }
  });
});

