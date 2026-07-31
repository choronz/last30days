/**
 * DeepAgentsJS integration — the agentic runtime layer.
 *
 * Uses LangChain's deepagents (DeepAgentsJS) as the agentic
 * runtime, with each provider registered as a search tool.
 *
 * Design references:
 *   https://deepwiki.com/langchain-ai/deepagentsjs
 *
 * Key patterns from DeepAgentsJS best practices:
 *   - Structured output via Zod schemas
 *   - Tool-based provider dispatch
 *   - Agent-level sub-agent delegation per provider
 *   - Sub-agent isolation with dedicated tool sets
 *   - Parent agent summarization
 */

import { createAgent } from "deepagents";
import { z } from "zod";
import type { Provider } from "./types.js";
import { loadConfig } from "./config.js";

// ---------------------------------------------------------------------------
// Tool schemas — each provider becomes a typed tool.
// ---------------------------------------------------------------------------

const RedditSearchSchema = z.object({
  topic: z.string().describe("The research topic"),
  fromDate: z.string().describe("Start date as YYYY-MM-DD"),
  toDate: z.string().describe("End date as YYYY-MM-DD"),
  depth: z.enum(["quick", "default", "deep"]).default("default"),
  subreddits: z.array(z.string()).optional().describe("Broad/category subreddits"),
  dedicatedSubreddits: z.array(z.string()).optional().describe("Entity-home subreddits"),
});

const TechmemeSearchSchema = z.object({
  topic: z.string().describe("The research topic"),
  fromDate: z.string().describe("Start date as YYYY-MM-DD"),
  toDate: z.string().describe("End date as YYYY-MM-DD"),
  depth: z.enum(["quick", "default", "deep"]).default("default"),
});

const PerplexitySearchSchema = z.object({
  topic: z.string().describe("The research topic"),
  fromDate: z.string().describe("Start date as YYYY-MM-DD"),
  toDate: z.string().describe("End date as YYYY-MM-DD"),
  depth: z.enum(["quick", "default", "deep"]).default("default"),
  mode: z.enum(["sonar", "search", "both"]).optional().describe("Perplexity search mode"),
  deepResearch: z.boolean().optional().describe("Use Deep Research model (~$0.90/query)"),
});

const XaiSearchSchema = z.object({
  topic: z.string().describe("The research topic"),
  fromDate: z.string().describe("Start date as YYYY-MM-DD"),
  toDate: z.string().describe("End date as YYYY-MM-DD"),
  depth: z.enum(["quick", "default", "deep"]).default("default"),
});

export type RedditSearchInput = z.infer<typeof RedditSearchSchema>;
export type TechmemeSearchInput = z.infer<typeof TechmemeSearchSchema>;
export type PerplexitySearchInput = z.infer<typeof PerplexitySearchSchema>;
export type XaiSearchInput = z.infer<typeof XaiSearchSchema>;

// ---------------------------------------------------------------------------
// Sub-agent definitions — per-provider sub-agents as recommended
// by DeepAgentsJS best practices.
// ---------------------------------------------------------------------------

/**
 * Reddit sub-agent: specializes in the three free Reddit lanes.
 */
export const redditSubAgent = {
  name: "reddit-researcher",
  description:
    "Researches topics using Reddit's three keyless lanes: " +
    "RSS discovery + listing partials for scores (keyless), " +
    "sh reddit /svc endpoint for comment enrichment, " +
    "arctic-shift archive for score backfill.",
  systemPrompt: `You are a Reddit research specialist. Use the three keyless Reddit forms:
1. **Keyless discovery**: RSS + listing partials for posts with real scores
2. **Shreddit enrichment**: /svc/shreddit/comments for top comments on discovered threads  
3. **Arctic (artic)**: arctic-shift archive for score backfill when listing cards miss posts

Always return posts ranked by relevance first, with engagement metrics. Never raise on failures — degrade gracefully.`,
  tools: ["search_reddit"],
};

/**
 * Techmeme sub-agent: specializes in tech news via the CLI tool.
 */
export const techmemeSubAgent = {
  name: "techmeme-researcher",
  description: "Researches topics using Techmeme's live archive search.",
  systemPrompt: `You are a Techmeme research specialist. Use the techmeme-pp-cli tool to search Techmeme's live archive. Results reach back to ~2005. Apply the date window strictly — do not return stale archive hits as current news.`,
  tools: ["search_techmeme"],
};

/**
 * Perplexity sub-agent: specializes in AI-synthesized research.
 */
export const perplexitySubAgent = {
  name: "perplexity-researcher",
  description: "Researches topics using Perplexity's Sonar and Deep Research models.",
  systemPrompt: `You are a Perplexity research specialist. You have access to Perplexity Sonar Pro and Deep Research models. Use Deep Research for in-depth analysis (~$0.90/query). Always cite sources with URLs. Extract the synthesis and individual citation items from the response.`,
  tools: ["search_perplexity"],
};

/**
 * XAI sub-agent: specializes in live X (Twitter) data via xAI search.
 */
export const xaiSubAgent = {
  name: "xai-researcher",
  description: "Researches topics using xAI's live X (Twitter) search.",
  systemPrompt: `You are an X (Twitter) research specialist using xAI live search. Focus on finding recent, substantive posts with engagement data. Extract text, URLs, author handles, dates, and engagement metrics. Prefer posts with content over link-only posts.`,
  tools: ["search_xai"],
};

// ---------------------------------------------------------------------------
// Parent agent — orchestrates sub-agents and synthesizes results.
// ---------------------------------------------------------------------------

/**
 * Build the DeepAgentsJS parent agent with sub-agent delegation.
 */
export async function createResearchAgent(): Promise<ReturnType<typeof createAgent>> {
  const config = loadConfig();
  const availableProviders = await getAvailableProviders(config);

  return createAgent({
    name: "last30days-researcher",
    description: "Multi-source research agent for the last 30 days",
    subagents: availableProviders.map((p) => {
      switch (p.name) {
        case "reddit":
          return redditSubAgent;
        case "techmeme":
          return techmemeSubAgent;
        case "perplexity":
          return perplexitySubAgent;
        case "xai":
          return xaiSubAgent;
        default:
          return { name: p.name, description: `${p.label} source`, tools: [p.name] };
      }
    }),
    // Parent synthesis prompt
    systemPrompt: `You are a multi-source research orchestrator. For any topic, delegate to the relevant sub-agents in parallel, then synthesize their findings into a ranked, deduplicated result set. Prioritize sources by recency and relevance. Always cite sources with URLs. Never fabricate data — if a source returns no results, note that in the synthesis.`,
  });
}

/**
 * Get available providers from environment configuration.
 */
async function getAvailableProviders(config: ReturnType<typeof loadConfig>): Promise<Provider[]> {
  const providers: Provider[] = [];

  if (config.includeSources?.has("reddit") ?? true) {
    providers.push(await import("../providers/reddit/index.js").then((m) => m.redditProvider));
  }
  if (config.includeSources?.has("techmeme") ?? false) {
    providers.push(await import("../providers/techmeme/index.js").then((m) => m.techmemeProvider));
  }
  if (config.includeSources?.has("perplexity") ?? false) {
    if (config.perplexityApiKey || config.openrouterApiKey) {
      providers.push(await import("../providers/perplexity/index.js").then((m) => m.perplexityProvider));
    }
  }
  if (config.includeSources?.has("xai") ?? false) {
    if (config.xaiApiKey) {
      providers.push(await import("../providers/xai/index.js").then((m) => m.xaiProvider));
    }
  }

  return providers;
}
