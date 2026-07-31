/**
 * XAI API client for X (Twitter) discovery.
 *
 * Mirrors lib/xai_x.py.
 *
 * Uses the xAI Responses API with the x_search tool for live search.
 */

import { createHttpClient } from "../../utils/http.js";
import { sourceLog } from "../../utils/logger.js";
import type { SourceItem, ProviderContext, ProviderResult } from "../../framework/types.js";
import type { XaiConfig } from "./types.js";

const XAI_RESPONSES_URL = "https://api.x.ai/v1/responses";

const DEPTH_CONFIG = {
  quick: { min: 8, max: 12 },
  default: { min: 20, max: 30 },
  deep: { min: 40, max: 60 },
} as const;

const X_SEARCH_PROMPT = `You have access to real-time X (Twitter) data. Search for posts about: {topic}

Focus on posts from {from_date} to {to_date}. Find {min_items}-{max_items} high-quality, relevant posts.

IMPORTANT: Return ONLY valid JSON in this exact format, no other text:
{{
  "items": [
    {{
      "text": "Post text content (truncated if long)",
      "url": "https://x.com/user/status/...",
      "author_handle": "username",
      "date": "YYYY-MM-DD or null if unknown",
      "engagement": {{
        "likes": 100,
        "reposts": 25,
        "replies": 15,
        "quotes": 5
      }},
      "why_relevant": "Brief explanation of relevance",
      "relevance": 0.85
    }}
  ]
}}

Rules:
- relevance is 0.0 to 1.0 (1.0 = highly relevant)
- date must be YYYY-MM-DD format or null
- engagement can be null if unknown
- Include diverse voices/accounts if applicable
- Prefer posts with substantive content, not just links`;

export const xaiProvider = {
  name: "xai",
  label: "xAI (X Search)",
  async search(ctx: ProviderContext): Promise<ProviderResult> {
    const cfg = ctx.config as XaiConfig;
    const apiKey = cfg.apiKey;
    if (!apiKey) {
      return { items: [], artifact: {}, error: "XAI_API_KEY not configured" };
    }

    const model = cfg.model ?? "grok-4-1-fast";
    const depthRange = DEPTH_CONFIG[ctx.depth] ?? DEPTH_CONFIG.default;
    const timeout = ctx.depth === "quick" ? 90_000 : ctx.depth === "default" ? 120_000 : 180_000;

    sourceLog("xAI", `searching "${ctx.topic}" (depth=${ctx.depth})`);

    const payload = {
      model,
      tools: [{ type: "x_search", from_date: ctx.dateRange.fromDate, to_date: ctx.dateRange.toDate }],
      input: [
        {
          role: "user",
          content: X_SEARCH_PROMPT
            .replace("{topic}", ctx.topic)
            .replace("{from_date}", ctx.dateRange.fromDate)
            .replace("{to_date}", ctx.dateRange.toDate)
            .replace("{min_items}", String(depthRange.min))
            .replace("{max_items}", String(depthRange.max)),
        },
      ],
    };

    const client = createHttpClient(timeout);
    let data: Record<string, unknown>;

    try {
      data = await client.post(XAI_RESPONSES_URL, payload, {
        headers: { Authorization: `Bearer ${apiKey}` },
        timeout,
      }) as Record<string, unknown>;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sourceLog("xAI", `request failed: ${msg}`);
      return { items: [], artifact: { error: msg } };
    }

    try {
      const items = parseXaiResponse(data);
      return {
        items,
        artifact: {
           label: "xai",
          provider: "xai",
          mode: "responses",
          endpoint: "x_search",
          model,
          deep: ctx.depth === "deep",
          query: ctx.topic,
        },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sourceLog("xAI", `parse failed: ${msg}`);
      return { items: [], artifact: { error: msg } };
    }
  },
};

export function parseXaiResponse(response: Record<string, unknown>): SourceItem[] {
  const items: SourceItem[] = [];

  // Check for API errors.
  if (response.error) {
    const err = response.error as Record<string, unknown>;
    sourceLog("xAI ERROR", err.message as string ?? String(err));
    return items;
  }

  // Extract output text.
  let outputText = "";
  const output = response.output;
  if (typeof output === "string") {
    outputText = output;
  } else if (Array.isArray(output)) {
    for (const item of output) {
      if (typeof item !== "object" || item === null) continue;
      const obj = item as Record<string, unknown>;
      if (obj.type === "message") {
        const content = obj.content as Record<string, unknown>[];
        for (const c of content ?? []) {
          if (c.type === "output_text" && typeof c.text === "string") {
            outputText = c.text;
            break;
          }
        }
      } else if (typeof obj.text === "string") {
        outputText = obj.text;
      } else if (typeof item === "string") {
        outputText = item;
      }
      if (outputText) break;
    }
  }

  if (!outputText) {
    sourceLog("xAI", "empty output text in response");
    return items;
  }

  // Extract JSON with "items" key.
  const jsonMatch = outputText.match(/\{[\s\S]*"items"[\s\S]*\}/);
  if (!jsonMatch) {
    sourceLog("xAI", "no valid JSON items structure in output");
    return items;
  }

  let parsed: { items?: unknown[] };
  try {
    parsed = JSON.parse(jsonMatch[0]);
  } catch {
    sourceLog("xAI", "invalid JSON in xAI output");
    return items;
  }

  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    if (typeof item !== "object" || item === null) continue;
    const obj = item as Record<string, unknown>;

    const url = (obj.url as string) ?? "";
    if (!url) continue;

    // Parse engagement.
    let engagement: SourceItem["engagement"] | undefined;
    const engRaw = obj.engagement;
    if (typeof engRaw === "object" && engRaw !== null) {
      const e = engRaw as Record<string, unknown>;
      engagement = {
        likes: e.likes != null ? Number(e.likes) : undefined,
        reposts: e.reposts != null ? Number(e.reposts) : undefined,
        replies: e.replies != null ? Number(e.replies) : undefined,
        quotes: e.quotes != null ? Number(e.quotes) : undefined,
      };
    }

    const relevance = Math.min(1.0, Math.max(0.0, Number(obj.relevance) ?? 0.5));
    const text = safeText(obj.text).slice(0, 500);
    let date = obj.date as string | null;
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) date = null;

    items.push({
      id: `X${i + 1}`,
      title: text.slice(0, 120) || url,
      url,
      sourceName: undefined,
      date,
      engagement: engagement ?? {},
      relevance,
      whyRelevant: safeText(obj.whyRelevant as string) ?? "",
      excerpt: text.slice(0, 200),
    });
  }

  return items;
}

function safeText(val: unknown): string {
  if (typeof val === "string") return val;
  if (typeof val === "object" && val !== null) {
    const obj = val as Record<string, unknown>;
    return String(obj.text ?? obj.en ?? "");
  }
  return val != null ? String(val) : "";
}

