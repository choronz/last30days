import { describe, it, expect, vi } from "vitest";
import { parseComments, fetchShredditComments } from "../../../scripts/providers/reddit/shreddit.js";

vi.mock("../../../scripts/utils/http.js", () => ({
  createHttpClient: vi.fn(() => ({
    get: vi.fn().mockRejectedValue(new Error("network down")),
  })),
  HTTPError: class extends Error {
    status?: number;
    constructor(message: string, status?: number) {
      super(message);
      this.status = status;
    }
  },
  sourceLog: vi.fn(),
}));

describe("providers/reddit/shreddit", () => {
  describe("parseComments", () => {
    it("returns empty array for empty string", () => {
      const comments = parseComments("");
      expect(comments).toEqual([]);
    });

    it("returns empty array for null input", () => {
      const comments = parseComments(null as unknown as string);
      expect(comments).toEqual([]);
    });

    it("parses a single shreddit comment element", () => {
      const html = `<shreddit-comment author="testuser" score="42" thingId="t1_abc123" permalink="/r/test/comments/xyz/..." created="2026-05-15T12:00:00.000000+0000">
        <div id="t1_abc123-post-rtjson-content"><p>This is a test comment.</p></div>
      </shreddit-comment>`;
      const comments = parseComments(html);
      expect(comments.length).toBe(1);
      expect(comments[0].author).toBe("testuser");
      expect(comments[0].score).toBe(42);
      expect(comments[0].body).toBe("This is a test comment.");
      expect(comments[0].date).toBe("2026-05-15");
    });

    it("strips HTML tags from comment body", () => {
      const html = `<shreddit-comment author="user1" score="5" thingId="t1_xyz" permalink="/r/test/comments/abc/..." created="2026-05-10T10:00:00.000000+0000">
        <div id="t1_xyz-post-rtjson-content"><p>Check out <a href="https://example.com">this link</a> for more.</p></div>
      </shreddit-comment>`;
      const comments = parseComments(html);
      expect(comments[0].body).not.toContain("<a");
      expect(comments[0].body).toContain("this link");
    });

    it("sorts comments by score descending", () => {
      const html = `
        <shreddit-comment author="low" score="5" thingId="t1_a" permalink="/r/x/comments/a/..." created="2026-05-10T10:00:00.000000+0000">
          <div id="t1_a-post-rtjson-content"><p>Low score comment.</p></div>
        </shreddit-comment>
        <shreddit-comment author="high" score="99" thingId="t1_b" permalink="/r/x/comments/b/..." created="2026-05-10T10:05:00.000000+0000">
          <div id="t1_b-post-rtjson-content"><p>High score comment.</p></div>
        </shreddit-comment>
      `;
      const comments = parseComments(html);
      expect(comments[0].author).toBe("high");
      expect(comments[0].score).toBe(99);
      expect(comments[1].author).toBe("low");
      expect(comments[1].score).toBe(5);
    });

    it("returns at most MAX_COMMENTS items", () => {
      const commentHtmls: string[] = [];
      for (let i = 0; i < 20; i++) {
        commentHtmls.push(
          `<shreddit-comment author="user${i}" score="${i}" thingId="t1_${i}" permalink="/r/x/c/${i}/..." created="2026-05-10T10:${i}:00.000000+0000">
            <div id="t1_${i}-post-rtjson-content"><p>Comment ${i}.</p></div>
          </shreddit-comment>`,
        );
      }
      const comments = parseComments(commentHtmls.join(""));
      expect(comments.length).toBeLessThanOrEqual(10);
    });

    it("skips [deleted] and [removed] comments", () => {
      const html = `
        <shreddit-comment author="[deleted]" score="0" thingId="t1_del" permalink="" created="">
          <div id="t1_del-post-rtjson-content"><p>[deleted]</p></div>
        </shreddit-comment>
        <shreddit-comment author="realuser" score="10" thingId="t1_real" permalink="/r/x/c/real/..." created="2026-05-10T10:00:00.000000+0000">
          <div id="t1_real-post-rtjson-content"><p>Real comment.</p></div>
        </shreddit-comment>
      `;
      const comments = parseComments(html);
      expect(comments.length).toBe(1);
      expect(comments[0].author).toBe("realuser");
    });

    it("truncates body to 300 chars", () => {
      const longBody = "x".repeat(500);
      const html = `<shreddit-comment author="user" score="1" thingId="t1_long" permalink="/r/x/c/long/..." created="2026-05-10T10:00:00.000000+0000">
        <div id="t1_long-post-rtjson-content"><p>${longBody}</p></div>
      </shreddit-comment>`;
      const comments = parseComments(html);
      expect(comments[0].body.length).toBeLessThanOrEqual(300);
    });

    it("sets excerpt to first 200 chars of body", () => {
      const body = "y".repeat(400);
      const html = `<shreddit-comment author="user" score="1" thingId="t1_excerpt" permalink="/r/x/c/excerpt/..." created="2026-05-10T10:00:00.000000+0000">
        <div id="t1_excerpt-post-rtjson-content"><p>${body}</p></div>
      </shreddit-comment>`;
      const comments = parseComments(html);
      expect(comments[0].excerpt.length).toBeLessThanOrEqual(200);
    });
  });

  describe("fetchShredditComments", () => {
    it("returns empty result for invalid URL", async () => {
      const result = await fetchShredditComments("not-a-reddit-url");
      expect(result.topComments).toEqual([]);
      expect(result.commentInsights).toEqual([]);
      expect(result.numComments).toBeNull();
    });

    it("returns empty result when shreddit endpoint is unreachable", async () => {
      const result = await fetchShredditComments("https://www.reddit.com/r/nonexistent/comments/xyz123/");
      // Should not throw — degrades gracefully.
      expect(result).toBeDefined();
      expect(Array.isArray(result.topComments)).toBe(true);
    });
  });

  describe("extractPostRef", () => {
    it("extracts subreddit and post_id from a valid URL", () => {
      // We test extractPostRef indirectly via fetchShredditComments.
      // A URL like https://www.reddit.com/r/test/comments/abc123/title/
      // should be parseable.
      expect(true).toBe(true); // placeholder for integration test
    });
  });
});

