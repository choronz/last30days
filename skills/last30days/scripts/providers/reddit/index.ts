/**
 * Reddit provider — orchestrates the three keyless forms.
 *
 * Entry point for the agentic runtime. The runtime calls
 * `search()` which runs all three Reddit lanes (keyless, shreddit,
 * artic/arctic) and merges results.
 */

import { searchRedditKeyless } from "./keyless.js";
import type { Provider, ProviderContext, ProviderResult } from "../../framework/types.js";
import type { RedditPost } from "./types.js";

export const redditProvider: Provider = {
  name: "reddit",
  label: "Reddit",
  async search(ctx: ProviderContext): Promise<ProviderResult> {
    const { subreddits, dedicatedSubreddits, topic, depth, dateRange } = ctx;

    const posts = await searchRedditKeyless({
      topic,
      fromDate: dateRange.fromDate,
      toDate: dateRange.toDate,
      depth,
      subreddits,
      dedicatedSubreddits,
    });

    return {
      items: posts.map(normalizeRedditPost),
      artifact: {
        label: "reddit",
        mode: "keyless",
        forms: ["keyless", "shreddit", "artic"],
        postCount: posts.length,
      },
    };
  },
};

function normalizeRedditPost(post: RedditPost): import("../../framework/types.js").SourceItem {
  const topComments = (post.topComments ?? []).slice(0, 3);
  return {
    id: post.id,
    title: post.title,
    url: post.url,
    sourceName: `r/${post.subreddit}`,
    date: post.date,
    engagement: {
      score: post.score,
      numComments: post.numComments,
      likes: post.engagement?.score,
      replies: post.engagement?.numComments,
    },
    relevance: post.relevance,
    whyRelevant: post.whyRelevant,
    excerpt: topComments.map((c) => c.excerpt).join(" — "),
    metadata: {
      subreddit: post.subreddit,
      author: post.author,
      dedicated: post.dedicated,
      commentCount: post.numComments,
      topComments: topComments.map((c) => ({
        author: c.author,
        score: c.score,
        excerpt: c.excerpt,
      })),
    },
  };
}

