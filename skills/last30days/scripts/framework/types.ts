/**
 * Shared types for the last30days TypeScript provider framework.
 * Mirrors the Python lib/schema.py and lib/pipeline.py shapes.
 */

export type Depth = "quick" | "default" | "deep";

export interface DateRange {
  fromDate: string; // YYYY-MM-DD
  toDate: string;   // YYYY-MM-DD
}

export interface Engagement {
  score?: number;
  numComments?: number;
  likes?: number;
  reposts?: number;
  replies?: number;
  quotes?: number;
  citations?: number;
}

export interface SourceItem {
  id: string;
  title: string;
  url: string;
  sourceName?: string;
  sourceDomain?: string;
  date: string | null;
  engagement: Engagement;
  relevance: number;
  whyRelevant: string;
  excerpt?: string;
  snippet?: string;
  metadata?: Record<string, unknown>;
}

export interface ProviderResult {
  items: SourceItem[];
  artifact: Record<string, unknown>;
  error?: string;
}

export interface ProviderConfig {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  timeout?: number;
  maxResults?: number;
  // Provider-specific extras
  [key: string]: unknown;
}

export interface ProviderContext {
  topic: string;
  depth: Depth;
  dateRange: DateRange;
  subreddits?: string[];
  dedicatedSubreddits?: string[];
  config: ProviderConfig;
}

/**
 * Every provider implements this interface.
 * The agentic runtime calls `search()` and gets back a ProviderResult.
 */
export interface Provider {
  name: string;
  label: string;
  search(ctx: ProviderContext): Promise<ProviderResult>;
}

