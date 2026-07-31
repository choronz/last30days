/**
 * Techmeme provider types.
 */

import type { SourceItem, ProviderContext } from "../../framework/types.js";

export interface TechmemeRecord {
  headline: string;
  source: string;
  link: string;
  date: string | null;
  num: number;
}

export interface TechmemeSearchResult {
  results: TechmemeRecord[];
  error?: string;
}

export interface TechmemeConfig {
  cliBin?: string;
  searchTimeoutMs?: number;
}
