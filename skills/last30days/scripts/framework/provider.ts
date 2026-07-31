/**
 * Base provider class for the DeepAgentsJS agentic runtime.
 *
 * Each provider extends this base class, implementing
 * the `search()` method with source-specific logic.
 * The agentic runtime discovers and dispatches providers
 * by name via the tool registry.
 */

import type { Provider, ProviderContext, ProviderResult } from "./types.js";
import { sourceLog } from "../utils/logger.js";

export abstract class BaseProvider implements Provider {
  abstract name: string;
  abstract label: string;

  /**
   * Execute a search. Subclasses must implement this.
   */
  abstract search(ctx: ProviderContext): Promise<ProviderResult>;

  /**
   * Common pre-search validation — runs before the concrete implementation.
   * Returns an error result early if the provider is not available.
   */
  async validate(ctx: ProviderContext): Promise<string | null> {
    if (!ctx.topic?.trim()) return "topic is required";
    if (!ctx.dateRange?.fromDate || !ctx.dateRange?.toDate) {
      return "dateRange (fromDate, toDate) is required";
    }
    return null;
  }

  /**
   * Run the search with automatic validation and error wrapping.
   */
  async execute(ctx: ProviderContext): Promise<ProviderResult> {
    const validationError = await this.validate(ctx);
    if (validationError) {
      return { items: [], artifact: { error: validationError } };
    }

    sourceLog(this.label, `starting search for "${ctx.topic}"`);
    const startTime = Date.now();

    try {
      const result = await this.search(ctx);
      const elapsed = Date.now() - startTime;
      sourceLog(this.label, `completed in ${elapsed}ms (${result.items.length} items)`);
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sourceLog(this.label, `error: ${msg}`);
      return { items: [], artifact: {}, error: msg };
    }
  }
}

