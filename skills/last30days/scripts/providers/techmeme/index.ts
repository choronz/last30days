/**
 * Techmeme provider — shells out to techmeme-pp-cli.
 *
 * Mirrors lib/techmeme.py.
 *
 * The CLI's `search` command hits Techmeme's live archive search
 * endpoint (results back to ~2005). The adapter uses `--json`
 * (not `--agent`) to avoid `--compact` blanking headline records
 * on older binaries.
 */

import { execa, execaSync } from "execa";
import { sourceLog } from "../../utils/logger.js";
import type { SourceItem, ProviderContext } from "../../framework/types.js";
import type { TechmemeRecord } from "./types.js";

const CLI_BIN = "techmeme-pp-cli";
const MIN_HEADLINE_WORDS = 4;

const DEPTH_CONFIG = {
  quick: 8,
  default: 16,
  deep: 30,
} as const;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const techmemeProvider = {
  name: "techmeme",
  label: "Techmeme",
  async search(ctx: ProviderContext): Promise<{ items: SourceItem[]; artifact: Record<string, unknown>; error?: string }> {
    const limit = DEPTH_CONFIG[ctx.depth] ?? DEPTH_CONFIG.default;
    const fromDate = ctx.dateRange.fromDate;
    const toDate = ctx.dateRange.toDate;

    sourceLog("Techmeme", `search "${ctx.topic}" (cap=${limit})`);

    const result = await runCli(ctx.topic, limit);
    if (result.error) {
      return { items: [], artifact: { error: result.error, mode: "cli-gated", cli: CLI_BIN }, error: result.error };
    }
    const records = result.results ?? [];

    // Date windowing: drop records outside range.
    const datedInWindow: TechmemeRecord[] = [];
    const undated: TechmemeRecord[] = [];
    let dropped = 0;

    for (const rec of records) {
      const iso = recordIsoDate(rec);
      if (iso === null) {
        undated.push(rec);
      } else if (fromDate <= iso && iso <= toDate) {
        datedInWindow.push(rec);
      } else {
        dropped++;
      }
    }

    if (dropped > 0) {
      sourceLog("Techmeme", `dropped ${dropped} records outside ${fromDate}..${toDate}`);
    }

    const allRecords = [...datedInWindow, ...undated].slice(0, limit);

    sourceLog("Techmeme", `found ${allRecords.length} records`);

    const items = parseTechmemeResponse(allRecords, ctx.topic);

    return {
      items,
      artifact: {
        label: "techmeme",
        mode: "cli-gated",
        cli: CLI_BIN,
        recordCount: items.length,
      },
    };
  },
};

function isAvailable(): boolean {
  try {
    const result = execaSync("which", [CLI_BIN], { reject: false, stdio: "ignore" });
    return result.exitCode === 0;
  } catch {
    return false;
  }
}

async function runCli(_topic: string, _limit: number): Promise<{ results: TechmemeRecord[]; error?: string }> {
  if (!isAvailable()) {
    return { results: [], error: `${CLI_BIN} not on PATH` };
  }
  try {
    const { stdout } = await execa(CLI_BIN, ["search", _topic, "--json"], {
      timeout: 30_000,
      reject: false,
    });

    if (!stdout?.trim()) {
      return { results: [] };
    }

    // Old binaries print `No results for "q"` prose (exit 0).
    if (stdout.trimStart().startsWith("No results")) {
      return { results: [] };
    }

    const data = JSON.parse(stdout);
    const results = Array.isArray(data)
      ? data.filter((r: unknown) => typeof r === "object" && r !== null) as TechmemeRecord[]
      : Array.isArray(data?.results)
        ? data.results.filter((r: unknown) => typeof r === "object" && r !== null) as TechmemeRecord[]
        : [];

    return { results };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    sourceLog("Techmeme", `CLI error: ${msg}`);
    return { results: [], error: msg };
  }
}

function recordIsoDate(rec: TechmemeRecord): string | null {
  const value = rec.date;
  if (typeof value === "string" && ISO_DATE_RE.test(value.trim())) {
    return value.trim();
  }
  return null;
}

function parseTechmemeResponse(
  records: TechmemeRecord[],
  query: string,
): SourceItem[] {
  const items: SourceItem[] = [];

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    const headline = (rec.headline ?? "").trim();
    const sourceName = (rec.source ?? "").trim();

    // Skip bare publication-name rows.
    if (!headline || headline.split(/\s+/).length < MIN_HEADLINE_WORDS) continue;
    if (sourceName && headline.toLowerCase() === sourceName.toLowerCase()) continue;

    const link = (rec.link ?? "").trim();
    if (!link) continue;

    const rankDecay = Math.max(0.3, 1.0 - i * 0.03);
    // Token overlap relevance (simplified — in production use a proper tokenizer).
    const contentScore = tokenOverlapRelevance(query, headline);
    const relevance = Math.min(1.0, 0.55 * rankDecay + 0.45 * contentScore);

    items.push({
      id: link,
      title: headline,
      url: link,
      sourceName,
      date: recordIsoDate(rec),
      engagement: {},
      relevance: Math.round(relevance * 100) / 100,
      whyRelevant: sourceName
        ? `Techmeme headline (${sourceName})`
        : "Techmeme headline",
    });
  }

  return items;
}

function tokenOverlapRelevance(query: string, text: string): number {
  const qTokens = new Set(query.toLowerCase().split(/\s+/));
  const tTokens = text.toLowerCase().split(/\s+/);
  if (qTokens.size === 0 || tTokens.length === 0) return 0;
  let hits = 0;
  for (const t of tTokens) {
    if (qTokens.has(t)) hits++;
  }
  return hits / Math.max(qTokens.size, tTokens.length);
}

