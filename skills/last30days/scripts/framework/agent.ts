import { createDeepAgent, type SubAgent } from "deepagents";
import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";
import type { ProviderContext, ProviderConfig } from "./types.js";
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
// Provider → LangChain tool conversion (`toTool` pattern).
// ---------------------------------------------------------------------------

function buildProviderContext(input: Record<string, unknown>): ProviderContext {
  return {
    topic: (input.topic as string) || "",
    depth: ((input.depth as string) || "default") as ProviderContext["depth"],
    dateRange: {
      fromDate: (input.fromDate as string) || "",
      toDate: (input.toDate as string) || "",
    },
    subreddits: input.subreddits as string[] | undefined,
    dedicatedSubreddits: input.dedicatedSubreddits as string[] | undefined,
    config: loadConfig() as unknown as ProviderConfig,
  };
}

async function dispatchProvider(
  providerPath: string,
  input: Record<string, unknown>,
): Promise<string> {
  const mod = await import(providerPath);
  const provider: { search(ctx: ProviderContext): Promise<unknown> } = (() => {
    if (providerPath.includes("reddit")) return mod.redditProvider;
    if (providerPath.includes("techmeme")) return mod.techmemeProvider;
    if (providerPath.includes("perplexity")) return mod.perplexityProvider;
    if (providerPath.includes("xai")) return mod.xaiProvider;
    throw new Error(`Unknown provider: ${providerPath}`);
  })();

  const result = await provider.search(buildProviderContext(input));
  return JSON.stringify(result);
}

/**
 * Convert a Provider into a LangChain DynamicStructuredTool.
 * The tool's `func` delegates to `dispatchProvider` which dynamically imports
 * the provider module and calls its `search()` method.
 */
function toTool(
  name: string,
  description: string,
  schema: z.ZodType,
  providerPath: string,
): DynamicStructuredTool {
  return new DynamicStructuredTool({
    name,
    description,
    schema,
    func: async (input) => dispatchProvider(providerPath, input as Record<string, unknown>),
  });
}

// ---------------------------------------------------------------------------
// Sub-agent definitions — per-provider sub-agents as recommended
// by DeepAgentsJS best practices.
// ---------------------------------------------------------------------------

const searchRedditTool = toTool(
  "search_reddit",
  "Search Reddit using three keyless forms: RSS+listing discovery, shreddit comment enrichment, and arctic-shift score backfill.",
  RedditSearchSchema,
  "../providers/reddit/index.js",
);

const searchTechmemeTool = toTool(
  "search_techmeme",
  "Search Techmeme's live archive via techmeme-pp-cli for tech news.",
  TechmemeSearchSchema,
  "../providers/techmeme/index.js",
);

const searchPerplexityTool = toTool(
  "search_perplexity",
  "Search via Perplexity Sonar Pro or Deep Research API for AI-synthesized research.",
  PerplexitySearchSchema,
  "../providers/perplexity/index.js",
);

const searchXaiTool = toTool(
  "search_xai",
  "Search live X (Twitter) data via xAI's x_search tool.",
  XaiSearchSchema,
  "../providers/xai/index.js",
);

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
  tools: [searchRedditTool],
} satisfies SubAgent;

export const techmemeSubAgent = {
  name: "techmeme-researcher",
  description: "Researches topics using Techmeme's live archive search.",
  systemPrompt: `You are a Techmeme research specialist. Use the techmeme-pp-cli tool to search Techmeme's live archive. Results reach back to ~2005. Apply the date window strictly — do not return stale archive hits as current news.`,
  tools: [searchTechmemeTool],
} satisfies SubAgent;

export const perplexitySubAgent = {
  name: "perplexity-researcher",
  description: "Researches topics using Perplexity's Sonar and Deep Research models.",
  systemPrompt: `You are a Perplexity research specialist. You have access to Perplexity Sonar Pro and Deep Research models. Use Deep Research for in-depth analysis (~$0.90/query). Always cite sources with URLs. Extract the synthesis and individual citation items from the response.`,
  tools: [searchPerplexityTool],
} satisfies SubAgent;

export const xaiSubAgent = {
  name: "xai-researcher",
  description: "Researches topics using xAI's live X (Twitter) search.",
  systemPrompt: `You are an X (Twitter) research specialist using xAI live search. Focus on finding recent, substantive posts with engagement data. Extract text, URLs, author handles, dates, and engagement metrics. Prefer posts with content over link-only posts.`,
  tools: [searchXaiTool],
} satisfies SubAgent;

// ---------------------------------------------------------------------------
// Provider availability — checks config + API-key presence to decide which
// sub-agents to expose.  Does NOT re-import Provider objects (the tools are
// already wired to the providers via toTool → dispatchProvider).
// ---------------------------------------------------------------------------

export function getAvailableSubAgents(): SubAgent[] {
  const config = loadConfig();
  const include = config.includeSources;
  const subAgents: SubAgent[] = [];

  const redditEnabled = include?.has("reddit") ?? true;
  const techmemeEnabled = include?.has("techmeme") ?? false;
  const perplexityEnabled = include?.has("perplexity") ?? false;
  const xaiEnabled = include?.has("xai") ?? false;

  const perplexityReady = perplexityEnabled && (config.perplexityApiKey || config.openrouterApiKey);
  const xaiReady = xaiEnabled && config.xaiApiKey;

  if (redditEnabled) subAgents.push(redditSubAgent);
  if (techmemeEnabled) subAgents.push(techmemeSubAgent);
  if (perplexityReady) subAgents.push(perplexitySubAgent);
  if (xaiReady) subAgents.push(xaiSubAgent);

  return subAgents;
}

// ---------------------------------------------------------------------------
// Parent agent — orchestrates sub-agents and synthesizes results.
// ---------------------------------------------------------------------------

export async function createResearchAgent(): Promise<ReturnType<typeof createDeepAgent>> {
  const config = loadConfig();

  return createDeepAgent({
    name: "last30days-researcher",
    subagents: getAvailableSubAgents(),
    ...(config.last30daysPlannerModel && {
      model: config.last30daysPlannerModel,
    }),
    systemPrompt: `You are a multi-source research orchestrator. For any topic, delegate to the relevant sub-agents in parallel, then synthesize their findings into a ranked, deduplicated result set. Prioritize sources by recency and relevance. Always cite sources with URLs. Never fabricate data — if a source returns no results, note that in the synthesis.`,
  });
}

