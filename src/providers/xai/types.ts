/**
 * XAI Code provider types.
 */

import type { SourceItem } from "../../framework/types.js";

export interface XaiItem {
  text: string;
  url: string;
  authorHandle: string;
  date: string | null;
  engagement: {
    likes?: number;
    reposts?: number;
    replies?: number;
    quotes?: number;
  };
  whyRelevant: string;
  relevance: number;
}

export interface XaiArtifact {
  label: string;
  provider: string;
  mode: string;
  endpoint: string;
  model: string;
  deep: boolean;
  query: string;
  error?: string;
  [key: string]: unknown;
}

export interface XaiConfig {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  timeout?: number;
}
