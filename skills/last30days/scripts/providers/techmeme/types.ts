/**
 * Techmeme provider types.
 */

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

