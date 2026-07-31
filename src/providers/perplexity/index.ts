/**
 * Perplexity Sonar, Search API, and Deep Research.
 *
 * Mirrors lib/perplexity.py (condensed for the agentic runtime).
 *
 * Direct Perplexity keys are preferred; OpenRouter remains the
 * Sonar-compatible fallback.
 */

import { createHttpClient } from "../../utils/http.js";
import { sourceLog } from "../../utils/logger.js";
import type { SourceItem, ProviderContext, ProviderResult } from "../../framework/types.js";
import type { PerplexityConfig } from "./types.js";

const PERPLEXITY_URL = "https://api.perplexity.ai/v1/sonar";
const PERPLEXITY_SEARCH_URL = "https://api.perplexity.ai/search";
const PERPLEXITY_ASYNC_URL = "https://api.perplexity.ai/v1/async/sonar";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

const OPENROUTER_MODEL_SONAR_PRO = "perplexity/sonar-pro";
const OPENROUTER_MODEL_DEEP_RESEARCH = "perplexity/sonar-deep-research";

const SONAR_MODELS = new Set([
  "sonar", "sonar-pro", "sonar-reasoning-pro", "sonar-deep-research",
]);
const DIRECT_MODES = new Set(["sonar", "search", "both"]);

export const perplexityProvider = {
  name: "perplexity",
  label: "Perplexity",
  async search(ctx: ProviderContext): Promise<ProviderResult> {
    const cfg = resolveConfig(ctx);
    if (!cfg) {
      return { items: [], artifact: {}, error: "No PERPLEXITY_API_KEY or OPENROUTER_API_KEY configured" };
    }

    const { provider, apiKey, url, model, deep } = cfg;
    const mode = resolveMode(ctx, provider, deep);

    try {
      if (mode === "search") {
        const result = await searchApi(ctx, cfg, apiKey);
        return { items: result.items, artifact: result.artifact };
      }
      if (mode === "both") {
        const [sonarResult, searchResult] = await Promise.allSettled([
          searchApi(ctx, cfg, apiKey),
          sonarSearch(ctx, cfg, apiKey),
        ]);
        const sonarItems = sonarResult.status === "fulfilled" ? sonarResult.value.items : [];
        const searchItems = searchResult.status === "fulfilled" ? searchResult.value.items : [];
        const merged = mergeSonarAndSearch(sonarItems, searchItems);
        return { items: merged, artifact: { mode: "both", sonar: sonarResult.status === "fulfilled" ? sonarResult.value.artifact : {}, search: searchResult.status === "fulfilled" ? searchResult.value.artifact : {} } };
      }
      return await sonarSearch(ctx, cfg, apiKey);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sourceLog("Perplexity", `search failed: ${msg}`);
      return { items: [], artifact: {}, error: msg };
    }
  },
};

function resolveConfig(ctx: ProviderContext): {
  provider: string;
  apiKey: string;
  url: string;
  model: string;
  deep: boolean;
} | null {
  const cfg = ctx.config as PerplexityConfig;
  const deep = ctx.depth === "deep";

  if (cfg.apiKey) {
    const model = deep ? "sonar-deep-research" : (cfg.model ?? "sonar-pro");
    return { provider: "perplexity", apiKey: cfg.apiKey, url: PERPLEXITY_ASYNC_URL, model, deep };
  }
  if (cfg.openrouterApiKey) {
    return {
      provider: "openrouter",
      apiKey: cfg.openrouterApiKey,
      url: OPENROUTER_URL,
      model: deep ? OPENROUTER_MODEL_DEEP_RESEARCH : OPENROUTER_MODEL_SONAR_PRO,
      deep,
    };
  }
  return null;
}

function resolveMode(ctx: ProviderContext, provider: string, deep: boolean): string {
  if (deep) return "sonar";
  const cfg = ctx.config as PerplexityConfig;
  const mode = (cfg.mode ?? "sonar").toLowerCase();
  if (!DIRECT_MODES.has(mode)) return "sonar";
  if (provider !== "perplexity" && mode !== "sonar") return "sonar";
  return mode;
}

async function sonarSearch(
  ctx: ProviderContext,
  cfg: { provider: string; apiKey: string; url: string; model: string; deep: boolean },
  apiKey: string,
): Promise<{ items: SourceItem[]; artifact: Record<string, unknown> }> {
  const client = createHttpClient(120_000);
  const prompt = buildSonarPrompt(ctx);

  const payload: Record<string, unknown> = {
    model: cfg.model,
    messages: [{ role: "user", content: prompt }],
  };

  // Add web search options for direct Perplexity.
  if (cfg.provider === "perplexity") {
    const webOptions: Record<string, unknown> = {};
    const cfg2 = ctx.config as PerplexityConfig;
    if (cfg2.searchContextSize) webOptions.search_context_size = cfg2.searchContextSize;
    if (cfg2.recencyFilter) webOptions.search_recency_filter = cfg2.recencyFilter;
    if (cfg2.country) webOptions.country = cfg2.country;
    if (cfg2.domainFilter?.length) webOptions.search_domain_filter = cfg2.domainFilter;
    if (cfg2.languageFilter?.length) webOptions.search_language_filter = cfg2.languageFilter;
    if (Object.keys(webOptions).length) payload.web_search_options = webOptions;
    if (cfg2.reasoningEffort) payload.reasoning_effort = cfg2.reasoningEffort;
  }

  sourceLog("Perplexity", `querying ${cfg.provider} ${cfg.model}`);

  const data = await client.post(cfg.url, payload, {
    headers: { Authorization: `Bearer ${apiKey}` },
    timeout: cfg.deep ? 600_000 : 30_000,
  }) as Record<string, unknown>;

  const choices = (data?.choices as Record<string, unknown>[]) ?? [];
  if (choices.length === 0) {
    return { items: [], artifact: { error: "No choices in response" } };
  }

  const message = choices[0]?.message as Record<string, unknown> | undefined;
  const synthesis = typeof message?.content === "string" ? message.content : "";
  if (!synthesis) {
    return { items: [], artifact: { error: "Empty synthesis" } };
  }

  const citations = extractCitations(data, choices[0] as Record<string, unknown>);
  const usage = (data as Record<string, unknown>)?.usage as Record<string, unknown> ?? {};

  const items: SourceItem[] = [
    {
      id: "PX1",
      title: `Perplexity ${cfg.deep ? "Deep Research" : "Sonar"}: ${ctx.topic}`,
      url: "",
      sourceDomain: "perplexity.ai",
      snippet: synthesis.slice(0, 2000),
      date: ctx.dateRange.toDate,
      relevance: 0.9,
      whyRelevant: `AI synthesis of recent activity for "${ctx.topic}"`,
      engagement: { citations: citations.length },
      metadata: { citations, usage },
    },
  ];

  for (let i = 0; i < citations.length; i++) {
    const cit = citations[i];
    items.push({
      id: `PX${i + 2}`,
      title: cit.title || extractDomain(cit.url),
      url: cit.url,
      sourceDomain: extractDomain(cit.url),
      snippet: cit.snippet ?? "",
      date: cit.date as string | null,
      relevance: 0.7,
      whyRelevant: `Cited in Perplexity synthesis for "${ctx.topic}"`,
      engagement: { citations: 1 },
      metadata: { citations: [cit] },
    });
  }

  return {
    items,
    artifact: {
      label: "perplexity",
      provider: cfg.provider,
      mode: "sonar",
      endpoint: cfg.deep ? "async-sonar" : "sonar",
      model: cfg.model,
      deep: cfg.deep,
      query: ctx.topic,
      synthesisLength: synthesis.length,
      citationCount: citations.length,
      usage,
    },
  };
}

async function searchApi(
  ctx: ProviderContext,
  cfg: { provider: string; apiKey: string },
  apiKey: string,
): Promise<{ items: SourceItem[]; artifact: Record<string, unknown> }> {
  const client = createHttpClient(30_000);
  const cfg2 = ctx.config as PerplexityConfig;

  const payload: Record<string, unknown> = {
    query: ctx.topic,
    max_results: cfg2.maxResults ?? 10,
  };

  if (cfg2.searchContextSize) payload.search_context_size = cfg2.searchContextSize;
  if (cfg2.country) payload.country = cfg2.country;
  if (cfg2.domainFilter?.length) payload.search_domain_filter = cfg2.domainFilter;
  if (cfg2.languageFilter?.length) payload.search_language_filter = cfg2.languageFilter;
  if (cfg2.recencyFilter) payload.search_recency_filter = cfg2.recencyFilter;

  sourceLog("Perplexity", `search API for "${ctx.topic}"`);

  const data = await client.post(PERPLEXITY_SEARCH_URL, payload, {
    headers: { Authorization: `Bearer ${apiKey}` },
    timeout: 30_000,
  }) as Record<string, unknown>;

  const results = ((data as Record<string, unknown>)?.results as Record<string, unknown>[]) ?? [];
  const items: SourceItem[] = [];

  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    const url = (r.url as string) ?? "";
    if (!url) continue;
    items.push({
      id: `PXS${i + 1}`,
      title: (r.title as string) ?? extractDomain(url),
      url,
      sourceDomain: extractDomain(url),
      snippet: (r.snippet as string) ?? "",
      date: (r.date as string) ?? null,
      relevance: Math.max(0.55, 0.85 - i * 0.03),
      whyRelevant: `Ranked by Perplexity Search API for "${ctx.topic}"`,
      engagement: {},
    });
  }

  return {
    items,
    artifact: {
      label: "perplexity",
      provider: cfg.provider,
      mode: "search",
      endpoint: "search",
      query: ctx.topic,
      resultCount: items.length,
      responseId: (data as Record<string, unknown>)?.id,
    },
  };
}

function extractCitations(
  data: Record<string, unknown>,
  choice: Record<string, unknown>,
): Array<{ url: string; title: string; snippet: string; date?: string }> {
  const citations: Array<{ url: string; title: string; snippet: string; date?: string }> = [];
  const seen = new Set<string>();
  const append = (url: string, title: string, snippet: string, date?: string) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    citations.push({ url, title, snippet, date });
  };

  for (const result of ((data as Record<string, unknown>)?.search_results as Record<string, unknown>[]) ?? []) {
    const url = ((result.url as string) ?? "").trim();
    if (!url) continue;
    append(url, (result.title as string) ?? extractDomain(url), (result.snippet as string) ?? "", (result.date as string));
  }

  const annotations = (choice?.message as Record<string, unknown>)?.annotations as Record<string, unknown>[] ?? [];
  for (const ann of annotations) {
    const uc = (ann as Record<string, unknown>)?.url_citation as Record<string, unknown>;
    if (typeof uc !== "object" || !uc) continue;
    append((uc.url as string) ?? "", (uc.title as string) ?? "", "");
  }

  return citations;
}

function mergeSonarAndSearch(sonarItems: SourceItem[], searchItems: SourceItem[]): SourceItem[] {
  if (sonarItems.length === 0) return searchItems;
  const merged = [sonarItems[0]];
  const seen = new Set<string>();
  for (const item of merged) if (item.url) seen.add(item.url);
  for (const item of [...searchItems, ...sonarItems.slice(1)]) {
    if (item.url && seen.has(item.url)) continue;
    if (item.url) seen.add(item.url);
    merged.push(item);
  }
  return merged;
}

function buildSonarPrompt(ctx: ProviderContext): string {
  return `What has been happening with ${ctx.topic} between ${ctx.dateRange.fromDate} and ${ctx.dateRange.toDate}? Include specific dates, names, numbers, and sources.`;
}

function extractDomain(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}
