/**
 * Reddit provider types specific to the keyless/shreddit/artic forms.
 */

export interface RedditPost {
  id: string;
  title: string;
  url: string;
  subreddit: string;
  author: string;
  createdUtc: number;
  date: string | null;
  score: number;
  numComments: number;
  engagement: {
    score: number;
    numComments: number;
  };
  relevance: number;
  whyRelevant: string;
  excerpt?: string;
  selftext?: string;
  permalink?: string;
  dedicated?: boolean;
  topComments?: RedditComment[];
  commentInsights?: string[];
}

export interface RedditComment {
  score: number;
  date: string | null;
  author: string;
  excerpt: string;
  url: string;
  body: string;
  permalink?: string;
}

export interface ArcticShiftScore {
  score: number;
  numComments: number;
}

export interface DiscoveryResult {
  posts: RedditPost[];
  scoredCards: RedditPost[];
  arcticBackfilled: number;
}

export interface KeylessRedditConfig {
  maxEnrichWorkers?: number;
  enrichBudgetSeconds?: number;
  arcticBatchSize?: number;
  arcticMaxBatches?: number;
  arcticPaceMs?: number;
  cacheMax?: number;
  minHeadlineWords?: number;
  relevanceFloor?: number;
  minOnTopic?: number;
}

export interface RedditSearchArgs {
  topic: string;
  fromDate: string;
  toDate: string;
  depth: "quick" | "default" | "deep";
  subreddits?: string[];
  dedicatedSubreddits?: string[];
}

