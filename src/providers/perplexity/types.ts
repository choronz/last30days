/**
 * Perplexity provider types.
 */

import type { SourceItem, ProviderContext } from "../../framework/types.js";

export interface PerplexityArtifact {
  label: string;
  provider: string;
  mode: string;
  endpoint: string;
  model: string;
  deep: boolean;
  query: string;
  synthesisLength: number;
  citationCount: number;
  usage: Record<string, unknown>;
  asyncRequestId?: string;
  asyncStatus?: string;
  asyncPollCount?: number;
}

export interface PerplexityConfig {
  apiKey?: string;
  openrouterApiKey?: string;
  model?: string;
  mode?: "sonar" | "search" | "both";
  deepTimeoutSeconds?: number;
  maxResults?: number;
  searchContextSize?: "low" | "medium" | "high";
  recencyFilter?: "hour" | "day" | "week" | "month" | "year";
  reasoningEffort?: "minimal" | "low" | "medium" | "high";
  domainFilter?: string[];
  languageFilter?: string[];
  country?: string;
}
