/**
 * Configuration management for the last30days TypeScript providers.
 * Mirrors Python lib/env.py config loading, adapted for the agentic runtime.
 */

import { config as dotenvConfig } from "dotenv";
import { homedir } from "node:os";
import type { ProviderConfig, DateRange } from "./types.js";

dotenvConfig();

const CONFIG_DIR = process.env.LAST30DAYS_CONFIG_DIR ?? "";
const CONFIG_FILE = CONFIG_DIR
  ? `${CONFIG_DIR}/.env`
  : `${homedir()}/.config/last30days/.env`;

export interface Last30DaysConfig {
  // API keys
  xaiApiKey?: string;
  perplexityApiKey?: string;
  openrouterApiKey?: string;
  openaiApiKey?: string;
  serperApiKey?: string;
  braveApiKey?: string;
  scrapCreatorsApiKey?: string;

  // Provider model pins
  last30daysPlannerModel?: string;
  last30daysRerankModel?: string;
  last30daysXModel?: string;
  last30daysPerplexityModel?: string;
  last30daysPerplexityMode?: string;

  // Feature flags
  last30daysDebug?: boolean;
  last30daysNativeSearch?: boolean;
  includeSources?: Set<string>;
  excludeSources?: Set<string>;

  // Reddit
  redditBackendPin?: string;
  redditScMinItems?: number;

  // Perplexity
  perplexityDeepTimeoutSeconds?: number;
}

/**
 * Load config from environment variables.
 * In the agentic runtime, these are injected by the calling harness.
 */
export function loadConfig(): Last30DaysConfig {
  return {
    xaiApiKey: process.env.XAI_API_KEY,
    perplexityApiKey: process.env.PERPLEXITY_API_KEY,
    openrouterApiKey: process.env.OPENROUTER_API_KEY,
    openaiApiKey: process.env.OPENAI_API_KEY,
    serperApiKey: process.env.SERPER_API_KEY,
    braveApiKey: process.env.BRAVE_API_KEY,
    scrapCreatorsApiKey: process.env.SCRAPCREATORS_API_KEY,

    last30daysPlannerModel: process.env.LAST30DAYS_PLANNER_MODEL,
    last30daysRerankModel: process.env.LAST30DAYS_RERANK_MODEL,
    last30daysXModel: process.env.LAST30DAYS_X_MODEL,
    last30daysPerplexityModel: process.env.LAST30DAYS_PERPLEXITY_MODEL,
    last30daysPerplexityMode: process.env.LAST30DAYS_PERPLEXITY_MODE,

    last30daysDebug: parseBoolEnv("LAST30DAYS_DEBUG"),
    last30daysNativeSearch: parseBoolEnv("LAST30DAYS_NATIVE_SEARCH"),
    includeSources: parseCsvEnv("INCLUDE_SOURCES"),
    excludeSources: parseCsvEnv("EXCLUDE_SOURCES"),

    redditBackendPin: process.env.LAST30DAYS_REDDIT_BACKEND,
    redditScMinItems: parseNumericEnv("LAST30DAYS_REDDIT_SC_MIN_ITEMS"),

    perplexityDeepTimeoutSeconds: parseNumericEnv(
      "LAST30DAYS_PERPLEXITY_DEEP_TIMEOUT_SECONDS",
      600,
    ),
  };
}

function parseBoolEnv(key: string): boolean | undefined {
  const val = process.env[key];
  if (val === undefined || val === "") return undefined;
  return ["1", "true", "yes", "on"].includes(val.trim().toLowerCase());
}

function parseCsvEnv(key: string): Set<string> | undefined {
  const val = process.env[key];
  if (!val) return undefined;
  return new Set(
    val.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean),
  );
}

function parseNumericEnv(key: string, fallback?: number): number | undefined {
  const val = process.env[key];
  if (!val) return fallback;
  const n = Number(val);
  return Number.isNaN(n) ? fallback : n;
}

/**
 * Build a ProviderContext from a topic + depth + optional overrides.
 */
export function buildContext(
  topic: string,
  depth: Depth = "default",
  opts?: {
    subreddits?: string[];
    dedicatedSubreddits?: string[];
    config?: ProviderConfig;
  },
): { topic: string; depth: Depth; context: ProviderContext } {
  const fromDate = new Date();
  fromDate.setDate(fromDate.getDate() - 30);
  const toDate = new Date();

  const config = loadConfig();
  const normalizedConfig: ProviderConfig = {
    ...opts?.config,
    ...(config.xaiApiKey && { xaiApiKey: config.xaiApiKey }),
    ...(config.perplexityApiKey && {
      perplexityApiKey: config.perplexityApiKey,
    }),
    ...(config.openrouterApiKey && {
      openrouterApiKey: config.openrouterApiKey,
    }),
  };

  const ctx: ProviderContext = {
    topic,
    depth,
    dateRange: {
      fromDate: fromDate.toISOString().slice(0, 10),
      toDate: toDate.toISOString().slice(0, 10),
    },
    subreddits: opts?.subreddits,
    dedicatedSubreddits: opts?.dedicatedSubreddits,
    config: normalizedConfig,
  };

  return { topic, depth, context: ctx };
}
