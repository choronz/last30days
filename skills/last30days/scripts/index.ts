/**
 * last30days TypeScript providers entry point.
 *
 * DeepAgentsJS agentic runtime integrating four providers:
 *   - Reddit (3 forms: keyless, shreddit, artic/arctic)
 *   - Techmeme (CLI-gated via techmeme-pp-cli)
 *   - Perplexity (Sonar / Search API / Deep Research)
 *   - XAI Code (live X/Twitter search via x_search tool)
 *
 * Usage as a library:
 *   import { createResearchAgent } from "last30days-providers/framework/agent";
 *   const agent = createResearchAgent();
 *   const result = await agent.run("Nvidia earnings reaction");
 *
 * Usage as a CLI:
 *   node --experimental-strip-types scripts/index.ts "topic"
 *   npx tsx scripts/index.ts "topic"
 */

import { createResearchAgent } from "./framework/agent.js";
import { loadConfig, buildContext } from "./framework/config.js";
import { redditProvider } from "./providers/reddit/index.js";
import { techmemeProvider } from "./providers/techmeme/index.js";
import { perplexityProvider } from "./providers/perplexity/index.js";
import { xaiProvider } from "./providers/xai/index.js";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const PROVIDER_MAP = {
  reddit: redditProvider,
  techmeme: techmemeProvider,
  perplexity: perplexityProvider,
  xai: xaiProvider,
} as const;

type ProviderKey = keyof typeof PROVIDER_MAP;

export { createResearchAgent, redditProvider, techmemeProvider, perplexityProvider, xaiProvider };
export type { ProviderKey };

// ---------------------------------------------------------------------------
// Direct CLI invocation (for dev/testing, not the primary slash-command path).
// ---------------------------------------------------------------------------

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    process.stderr.write(
      "Usage: npx tsx scripts/index.ts <topic> [--depth quick|default|deep] [--source reddit,techmeme,perplexity,xai]\n",
    );
    process.exit(1);
  }

  const topic = args[0];
  const depth = (args.find((a) => a.startsWith("--depth="))?.split("=")[1] ?? "default") as "quick" | "default" | "deep";
  const sourceArg = args.find((a) => a.startsWith("--source="))?.split("=")[1];
  const sources = sourceArg?.split(",").map((s) => s.trim()) as ProviderKey[] | undefined;

  const config = loadConfig();
  const { context } = buildContext(topic, depth);

  const activeSources = sources ?? config.includeSources ?? new Set(["perplexity", "xai"]);

  process.stderr.write(`[last30days] Researching "${topic}" across sources: ${[...activeSources].join(", ")}\n`);

  const results = await Promise.allSettled(
    [...activeSources].map(async (src) => {
      const provider = PROVIDER_MAP[src as ProviderKey];
      if (!provider) {
        return { source: src, error: `Unknown provider: ${src}` };
      }
      try {
        const result = await provider.search(context);
        return { source: src, result };
      } catch (err) {
        return { source: src, error: (err as Error).message };
      }
    }),
  );

  const allItems: import("./framework/types.js").SourceItem[] = [];
  for (const r of results) {
    if (r.status === "fulfilled" && !r.value.error && r.value.result) {
      allItems.push(...r.value.result.items);
    }
  }

  // Sort by relevance descending.
  allItems.sort((a, b) => b.relevance - a.relevance);

  // Output compact JSON for the agent to consume.
  process.stdout.write(JSON.stringify({ items: allItems, totalCount: allItems.length }, null, 2));
}

// Run CLI if invoked directly.
const isDirectInvocation = import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isDirectInvocation) {
  main().catch((err) => {
    process.stderr.write(`[last30days] Fatal: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
}

