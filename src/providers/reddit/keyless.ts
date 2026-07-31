/**
 * Reddit keyless discovery pipeline (the "keyless" form).
 *
 * Mirrors lib/reddit_keyless.py.
 *
 * Discovery runs on free surfaces (RSS + listing partials), then
 * enrichment runs via shreddit comment fetching. Arctic-shift
 * provides score backfill for RSS-only posts.
 *
 * The three internal Reddit lanes are:
 *   - RSS lane:      reddit_rss breadth (incl. global keyword) + broad-sub listing partials
 *   - Dedicated lane: entity-home subreddits pulled in full (top+hot+new)
 *   - Enrichment:    shreddit comment + count enrichment for top-ranked posts
 */

import { createHttpClient } from "../../utils/http.js";
import { sourceLog } from "../../utils/logger.js";
import { fetchArcticScores } from "./arctic.js";
import { fetchShredditComments } from "./shreddit.js";
import type { Depth } from "../../framework/types.js";
import type { RedditPost, KeylessRedditConfig, RedditSearchArgs } from "./types.js";

const ENRICH_LIMITS = { quick: 3, default: 5, deep: 8 };
const ENRICH_BUDGET_MS = 45_000;
const MAX_ENRICH_WORKERS = 4;
const MAX_DERIVED_SUBS = 5;
const DEDICATED_SORTS = ["top", "hot", "new"] as const;

const DEFAULT_CONFIG: KeylessRedditConfig = {
  maxEnrichWorkers: MAX_ENRICH_WORKERS,
  enrichBudgetSeconds: 45,
  arcticBatchSize: 50,
  arcticMaxBatches: 3,
  arcticPaceMs: 400,
  cacheMax: 4096,
  relevanceFloor: 0.3,
  minOnTopic: 3,
};

/**
 * Full keyless Reddit pipeline: discover then enrich.
 */
export async function searchRedditKeyless(
  args: RedditSearchArgs,
): Promise<RedditPost[]> {
  const config = { ...DEFAULT_CONFIG };

  sourceLog("RedditKeyless", `topic="${args.topic}" depth=${args.depth}`);

  // Phase 1: Discovery
  const posts = await discover(args, config);
  if (posts.length === 0) {
    sourceLog("RedditKeyless", "no posts discovered");
    return [];
  }

  // Phase 2: Date filter
  const filtered = posts.filter(
    (p) =>
      p.date === null ||
      (args.fromDate <= p.date && p.date <= args.toDate),
  );

  // Phase 3: Relevance floor
  const onTopic = filtered.filter(
    (p) =>
      p.dedicated || (p.relevance ?? 0) >= config.relevanceFloor,
  );
  const passedRelevance =
    onTopic.length >= config.minOnTopic
      ? onTopic
      : filtered.filter(
          (p) =>
            p.dedicated || (p.relevance ?? 0) > 0,
        );

  if (passedRelevance.length < filtered.length) {
    sourceLog(
      "RedditKeyless",
      `relevance floor dropped ${filtered.length - passedRelevance.length} off-topic posts`,
    );
  }

  // Phase 4: Enrichment slot selection — entity-matching first
  const prioritized = prioritizeForEnrichment(args.topic, passedRelevance);

  // Phase 5: Enrichment
  const enriched = await enrich(prioritized, args.depth, config);

  // Phase 6: Final ranking (relevance first + engagement bonus)
  enriched.sort((a, b) => {
    const aEng = (a.engagement.score ?? 0) + (a.engagement.numComments ?? 0);
    const bEng = (b.engagement.score ?? 0) + (b.engagement.numComments ?? 0);
    const aBonus = Math.min(0.25, Math.log10(aEng + 1) / 20);
    const bBonus = Math.min(0.25, Math.log10(bEng + 1) / 20);
    return (b.relevance ?? 0) + bBonus - (a.relevance ?? 0) - aBonus;
  });

  // Assign sequential IDs
  return enriched.map((p, i) => ({ ...p, id: `R${i + 1}` }));
}

// ---------------------------------------------------------------------------
// Discovery internals
// ---------------------------------------------------------------------------

async function discover(
  args: RedditSearchArgs,
  config: KeylessRedditConfig,
): Promise<RedditPost[]> {
  // Dedicated lane: entity-home subs pulled in full (top+hot+new).
  let dedicatedPosts: RedditPost[] = [];
  if (args.dedicatedSubreddits && args.dedicatedSubreddits.length > 0) {
    dedicatedPosts = await fetchListings(
      args.dedicatedSubreddits,
      args.depth,
      args.topic,
      DEDICATED_SORTS,
    );
    dedicatedPosts.forEach((p) => { p.dedicated = true; });
    sourceLog(
      "RedditKeyless",
      `dedicated lane: ${dedicatedPosts.length} posts from [${args.dedicatedSubreddits.join(", ")}]`,
    );
  }

  // RSS lane: breadth discovery (incl. global keyword) + listing partials for scores.
  const rssPosts = await fetchRss(args.topic, args.depth, args.subreddits);

  // Score source for backfilling RSS posts.
  let scoreSource: RedditPost[] = [];
  if (args.subreddits && args.subreddits.length > 0) {
    // Targeted run: subreddit listings are on-topic — use as discovery AND score source.
    scoreSource = await fetchListings(
      args.subreddits,
      args.depth,
      args.topic,
      ["top"],
    );
  } else {
    // Bare global run: derive subreddits from RSS results for score-only backfill.
    const derived = topSubreddits(rssPosts, MAX_DERIVED_SUBS);
    scoreSource = await fetchListings(derived, args.depth, args.topic, ["top"]);
  }

  sourceLog(
    "RedditKeyless",
    `Tier 1 (RSS): ${rssPosts.length} posts; score cards: ${scoreSource.length}`,
  );

  // Score lookup map from listings.
  const scoreMap = new Map<string, { score: number; numComments: number }>();
  for (const p of scoreSource) {
    const pid = postIdFromUrl(p.url);
    if (pid) scoreMap.set(pid, { score: p.score, numComments: p.numComments });
  }

  // Merge: dedicated first (floor-exempt), then listings, then RSS backfilled.
  const merged: RedditPost[] = [];
  const seen = new Set<string>();

  for (const p of [...dedicatedPosts, ...scoreSource]) {
    if (!seen.has(p.url)) {
      seen.add(p.url);
      merged.push(p);
    }
  }

  for (const p of rssPosts) {
    if (seen.has(p.url)) continue;
    const pid = postIdFromUrl(p.url);
    if (pid && scoreMap.has(pid)) {
      const s = scoreMap.get(pid)!;
      p.score = s.score;
      p.numComments = s.numComments;
      p.engagement = { score: s.score, numComments: s.numComments };
    }
    seen.add(p.url);
    merged.push(p);
  }

  // Arctic-shift backfill for RSS-only posts with no score.
  const need = merged
    .filter((p) => !(p.engagement?.score > 0))
    .map((p) => postIdFromUrl(p.url))
    .filter((id): id is string => id !== null);

  if (need.length > 0) {
    const scores = await fetchArcticScores(need);
    let filled = 0;
    for (const p of merged) {
      if (p.engagement?.score) continue;
      const pid = postIdFromUrl(p.url);
      if (pid && scores.has(pid)) {
        const s = scores.get(pid)!;
        p.score = s.score;
        p.numComments = s.numComments;
        p.engagement = { score: s.score, numComments: s.numComments };
        filled++;
      }
    }
    if (filled > 0) {
      sourceLog("Arctic", `backfilled ${filled} post scores`);
    }
  }

  return merged;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function postIdFromUrl(url: string): string | null {
  const m = url.match(/\/comments\/([A-Za-z0-9]+)/);
  return m ? m[1] : null;
}

function topSubreddits(posts: RedditPost[], limit: number): string[] {
  const counts = new Map<string, number>();
  for (const p of posts) {
    if (!p.subreddit) continue;
    counts.set(p.subreddit, (counts.get(p.subreddit) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([sub]) => sub);
}

async function fetchListings(
  subreddits: string[],
  depth: string,
  query: string,
  sorts: readonly string[],
): Promise<RedditPost[]> {
  // Placeholder: in production this calls the listing API.
  // Mirrors lib/reddit_listing.py fetch_listings().
  sourceLog("RedditListings", `fetch listing for [${subreddits.join(", ")}], sorts=${sorts.join(",")}`);
  return [];
}

async function fetchRss(
  topic: string,
  depth: string,
  subreddits?: string[],
): Promise<RedditPost[]> {
  // Placeholder: in production this calls the RSS discovery endpoint.
  // Mirrors lib/reddit_rss.py search_rss().
  sourceLog("RedditRSS", `RSS discovery for "${topic}"`);
  return [];
}

function prioritizeForEnrichment(topic: string, posts: RedditPost[]): RedditPost[] {
  try {
    // Entity-matching first: if the topic resolves to a primary entity,
    // prefer posts whose text includes it. Falls back to token overlap.
    const primaryEntity = extractPrimaryEntity(topic);
    if (primaryEntity) {
      const lower = primaryEntity.toLowerCase();
      const matches: RedditPost[] = [];
      const misses: RedditPost[] = [];
      for (const p of posts) {
        const text = `${p.title ?? ""} ${p.selftext ?? ""}`.toLowerCase();
        if (text.includes(lower)) matches.push(p);
        else misses.push(p);
      }
      return [...matches, ...misses];
    }
  } catch {
    // Fall through to original order.
  }
  return posts;
}

function extractPrimaryEntity(topic: string): string | null {
  // Strip common stop words and take the first substantive noun phrase.
  const stop = new Set([
    "the", "a", "an", "is", "are", "was", "were", "of", "in", "to", "for",
    "and", "or", "but", "on", "with", "at", "by", "from", "up", "about",
    "into", "through", "during", "before", "after", "above", "below",
    "between", "out", "off", "over", "under", "again", "further", "then",
    "once", "here", "there", "when", "where", "why", "how", "all", "both",
    "each", "few", "more", "most", "other", "some", "such", "no", "nor",
    "not", "only", "own", "same", "so", "than", "too", "very", "can",
    "will", "just", "don", "should", "now",
  ]);
  const words = topic.toLowerCase().split(/\s+/).filter((w) => !stop.has(w) && w.length > 2);
  return words[0] ?? null;
}

async function enrich(
  posts: RedditPost[],
  depth: Depth,
  config: KeylessRedditConfig,
): Promise<RedditPost[]> {
  const limit = ENRICH_LIMITS[depth] ?? ENRICH_LIMITS.default;
  const toEnrich = posts.slice(0, limit);
  const rest = posts.slice(limit);
  if (toEnrich.length === 0) return posts;

  const resultMap = new Map<number, RedditPost>();

  // Parallel enrichment with a worker pool.
  const workers = Math.min(toEnrich.length, config.maxEnrichWorkers ?? MAX_ENRICH_WORKERS);
  const chunkSize = Math.ceil(toEnrich.length / workers);

  const promises: Promise<void>[] = [];
  for (let w = 0; w < workers; w++) {
    const chunk = toEnrich.slice(w * chunkSize, (w + 1) * chunkSize);
    promises.push(
      (async () => {
        for (let i = 0; i < chunk.length; i++) {
          const globalIdx = w * chunkSize + i;
          try {
            const data = await fetchShredditComments(chunk[i].url);
            if (data.topComments.length > 0) {
              chunk[i].topComments = data.topComments;
            }
            if (data.numComments !== null) {
              chunk[i].numComments = data.numComments;
              chunk[i].engagement.numComments = data.numComments;
            }
            resultMap.set(globalIdx, chunk[i]);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            sourceLog("RedditKeyless", `enrichment failed for ${chunk[i].url}: ${msg}`);
            resultMap.set(globalIdx, chunk[i]);
          }
        }
      })(),
    );
  }

  await Promise.all(promises);

  const enriched = [...resultMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, post]) => post);

  return [...enriched, ...rest];
}
