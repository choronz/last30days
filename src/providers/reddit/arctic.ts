/**
 * Reddit Arctic-shift score resolver (the "artic" form).
 *
 * Mirrors lib/reddit_arctic.py.
 *
 * The public keyless Reddit discovery surfaces (RSS + listings) carry
 * titles but NO score — and `search.json` is permanently 403/429
 * keyless. The arctic-shift archive (https://arctic-shift.photon-reddit.com)
 * provides point-in-time scores for base36 post ids via a free,
 * keyless API endpoint. Scores are best-effort snapshots (stale vs live).
 *
 * Never raises — on rate-limit (HTTP 422), network error, or unreachable
 * host it returns {} so the caller degrades gracefully.
 */

import { createHttpClient, HTTPError } from "../../utils/http.js";
import { sourceLog } from "../../utils/logger.js";

const API = "https://arctic-shift.photon-reddit.com/api/posts/ids";
const BATCH = 50;
const TIMEOUT = 15_000;
const MAX_BATCHES = 3;
const PACE_MS = 400;
const CACHE_MAX = 4096;

interface ArcticScoreRow {
  id?: string;
  score?: number;
  num_comments?: number;
}

interface ArcticResponse {
  data?: ArcticScoreRow[];
  error?: string;
}

interface ScoreEntry {
  score: number;
  numComments: number;
}

// In-run memo: base36 id -> score entry.
const cache = new Map<string, ScoreEntry>();

export function clearArcticCache(): void {
  cache.clear();
}

function toBase36Id(rawId: string): string {
  return rawId.replace(/^t3_/, "");
}

export async function fetchArcticScores(
  postIds: string[],
): Promise<Map<string, ScoreEntry>> {
  const out = new Map<string, ScoreEntry>();
  const todo: string[] = [];

  for (const pid of postIds) {
    if (!pid) continue;
    if (cache.has(pid)) {
      out.set(pid, cache.get(pid)!);
    } else if (!todo.includes(pid)) {
      todo.push(pid);
    }
  }

  const batches = todo
    .reduce((acc: string[][], _: number, i: number) => {
      if (i % BATCH === 0) acc.push([]);
      acc[acc.length - 1].push(todo[i]);
      return acc;
    }, [])
    .slice(0, MAX_BATCHES);

  const client = createHttpClient(TIMEOUT);

  for (let n = 0; n < batches.length; n++) {
    if (n > 0) await sleep(PACE_MS);
    const batch = batches[n];
    try {
      const data = await client.get<ArcticResponse>(
        `${API}?ids=${batch.join(",")}`,
        { headers: { "User-Agent": "last30days-ts/1.0" } },
      );
      const rows = data?.data;
      if (!Array.isArray(rows)) {
        sourceLog("Arctic", `unexpected response (rate-limited?): ${String(data)}`);
        continue;
      }
      for (const row of rows) {
        if (!row || typeof row !== "object") continue;
        const rid = toBase36Id(String(row.id ?? ""));
        if (!rid) continue;
        let entry: ScoreEntry;
        try {
          entry = {
            score: Number(row.score ?? 0),
            numComments: Number(row.num_comments ?? 0),
          };
        } catch {
          continue;
        }
        if (cache.size < CACHE_MAX) {
          cache.set(rid, entry);
        }
        out.set(rid, entry);
      }
    } catch (e) {
      const msg = e instanceof HTTPError ? e.message : String(e);
      sourceLog("Arctic", `lookup failed (${msg}); ${batch.length} ids left unscored`);
      continue;
    }
  }

  return out;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
