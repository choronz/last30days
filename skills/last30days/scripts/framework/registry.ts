/**
 * Tool registry for the DeepAgentsJS agentic runtime.
 *
 * Maps provider names to their tool definitions so the
 * runtime can discover and dispatch them correctly.
 */

import type { ProviderContext, ProviderResult } from "./types.js";
import { z } from "zod";

export interface ToolDefinition<T = unknown> {
  name: string;
  description: string;
  schema: z.ZodType<T>;
  handler: (input: T, ctx: ProviderContext) => Promise<ProviderResult>;
}

export class ToolRegistry {
  private tools = new Map<string, ToolDefinition>();

  /**
   * Register a provider as a tool.
   */
  register<T>(definition: ToolDefinition<T>): void {
    this.tools.set(definition.name, definition as ToolDefinition);
  }

  /**
   * Register a full provider (uses its name as the tool name).
   */
  registerProvider<T>(
    name: string,
    schema: z.ZodType<T>,
    handler: (input: T, ctx: ProviderContext) => Promise<ProviderResult>,
    description: string,
  ): void {
    this.tools.set(name, { name, description, schema, handler } as ToolDefinition);
  }

  /**
   * Get a tool definition by name.
   */
  get<T = unknown>(name: string): ToolDefinition<T> | undefined {
    return this.tools.get(name) as ToolDefinition<T> | undefined;
  }

  /**
   * List all registered tool names.
   */
  list(): string[] {
    return [...this.tools.keys()];
  }

  /**
   * Check if a provider is registered and available.
   */
  has(name: string): boolean {
    return this.tools.has(name);
  }

  /**
   * Get all tool definitions (for exposing to LangChain tools).
   */
  getAll(): ToolDefinition[] {
    return [...this.tools.values()];
  }
}

/**
 * Global singleton registry — populated at startup by the agent framework.
 */
export const globalRegistry = new ToolRegistry();

/**
 * Convenience: register all four target providers at once.
 */
export function registerAllProviders(registry: ToolRegistry): void {
  // Reddit (3 forms)
  registry.registerProvider(
    "search_reddit",
    z.object({
      topic: z.string(),
      fromDate: z.string(),
      toDate: z.string(),
      depth: z.enum(["quick", "default", "deep"]).optional().default("default"),
      subreddits: z.array(z.string()).optional(),
      dedicatedSubreddits: z.array(z.string()).optional(),
    }),
    async (_input, ctx) => {
      // The reddit provider handles all 3 forms internally.
      const { redditProvider } = await import("../providers/reddit/index.js");
      return redditProvider.search(ctx);
    },
    "Search Reddit using three keyless forms: RSS+listing discovery, shreddit comment enrichment, and arctic-shift score backfill.",
  );

  // Techmeme
  registry.registerProvider(
    "search_techmeme",
    z.object({
      topic: z.string(),
      fromDate: z.string(),
      toDate: z.string(),
      depth: z.enum(["quick", "default", "deep"]).optional().default("default"),
    }),
    async (_input, ctx) => {
      const { techmemeProvider } = await import("../providers/techmeme/index.js");
      return techmemeProvider.search(ctx);
    },
    "Search Techmeme's live archive via techmeme-pp-cli for tech news.",
  );

  // Perplexity
  registry.registerProvider(
    "search_perplexity",
    z.object({
      topic: z.string(),
      fromDate: z.string(),
      toDate: z.string(),
      depth: z.enum(["quick", "default", "deep"]).optional().default("default"),
      mode: z.enum(["sonar", "search", "both"]).optional(),
      deepResearch: z.boolean().optional(),
    }),
    async (_input, ctx) => {
      const { perplexityProvider } = await import("../providers/perplexity/index.js");
      return perplexityProvider.search(ctx);
    },
    "Search via Perplexity Sonar Pro or Deep Research API for AI-synthesized research.",
  );

  // XAI
  registry.registerProvider(
    "search_xai",
    z.object({
      topic: z.string(),
      fromDate: z.string(),
      toDate: z.string(),
      depth: z.enum(["quick", "default", "deep"]).optional().default("default"),
    }),
    async (_input, ctx) => {
      const { xaiProvider } = await import("../providers/xai/index.js");
      return xaiProvider.search(ctx);
    },
    "Search live X (Twitter) data via xAI's x_search tool.",
  );
}

