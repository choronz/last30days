/**
 * Reddit comment enrichment via shreddit /svc endpoints
 * (the "shreddit" form).
 *
 * Mirrors lib/reddit_shreddit.py.
 *
 * Reddit's `{thread}.json` endpoint returns HTTP 403 keyless.
 * The shreddit partial endpoint `/svc/shreddit/comments/r/{sub}/t3_{id}`
 * still serves HTTP 200 HTML with no API key, embedding each comment
 * as a `<shreddit-comment>` custom element.
 */

import { createHttpClient, HTTPError } from "../../utils/http.js";
import { sourceLog } from "../../utils/logger.js";
import type { RedditComment } from "./types.js";

const MAX_COMMENTS = 10;
const SVC_TIMEOUT = 12_000;

const COMMENT_START_RE = /<shreddit-comment(?=[\s>])[^>]*>/g;
const TOTAL_COMMENTS_RE = /total-comments="(\d+)"/;
const PARA_RE = /<p[^>]*>(.*?)<\/p>/s;
const TAG_RE = /<[^>]+>/g;
const WS_RE = /\s+/g;
const NEXT_RTJSON_RE = /id="t1_[A-Za-z0-9]+-(?:comment|post)-rtjson-content"/;

function htmlDecode(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function attr(tag: string, name: string): string {
  const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? htmlDecode(m[1]) : "";
}

function isoToDate(value: string): string | null {
  if (!value) return null;
  try {
    return new Date(value).toISOString().slice(0, 10);
  } catch {
    return null;
  }
}

function bodyFor(htmlText: string, thingId: string): string {
  if (!thingId) return "";
  const anchor = `id="${thingId}-post-rtjson-content"`;
  const idx = htmlText.indexOf(anchor);
  if (idx === -1) return "";
  const window = htmlText.slice(idx + anchor.length, idx + anchor.length + 8000);
  const nxt = NEXT_RTJSON_RE.exec(window);
  const bounded = nxt ? window.slice(0, nxt.index) : window;
  const paras = PARA_RE.exec(bounded);
  PARA_RE.lastIndex = 0; // reset for safety
  if (!paras) return "";
  const text = paras[1].replace(TAG_RE, " ");
  return htmlDecode(text).replace(WS_RE, " ").trim();
}

export function parseComments(htmlText: string, limit = MAX_COMMENTS): RedditComment[] {
  const comments: RedditComment[] = [];
  const text = htmlText ?? "";

  let m: RegExpExecArray | null;
  while ((m = COMMENT_START_RE.exec(text)) !== null) {
    const tag = m[0];
    const author = attr(tag, "author") || "[deleted]";
    if (author === "[deleted]" || author === "[removed]") continue;

    const thingId = attr(tag, "thingId");
    const body = bodyFor(text, thingId);
    if (!body || body === "[deleted]" || body === "[removed]") continue;

    let score = 0;
    try {
      score = Number(attr(tag, "score")) || 0;
    } catch {
      score = 0;
    }

    const permalink = attr(tag, "permalink");

    comments.push({
      score,
      author,
      body: body.slice(0, 300),
      excerpt: body.slice(0, 200),
      permalink,
      date: isoToDate(attr(tag, "created")),
      url: permalink ? `https://reddit.com${permalink}` : "",
    });
  }

  comments.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  return comments.slice(0, limit);
}

/**
 * Fetch and parse top comments for a Reddit post via the shreddit endpoint.
 * Never raises — on any failure returns empty lists.
 */
export async function fetchShredditComments(
  postUrl: string,
): Promise<{
  topComments: RedditComment[];
  commentInsights: string[];
  numComments: number | null;
}> {
  // Extract subreddit + post id from a Reddit thread URL.
  const ref = extractPostRef(postUrl);
  if (!ref) {
    return { topComments: [], commentInsights: [], numComments: null };
  }
  const [sub, postId] = ref;
  const svcUrl = `https://www.reddit.com/svc/shreddit/comments/r/${sub}/t3_${postId}?sort=top`;

  const client = createHttpClient(SVC_TIMEOUT);
  const htmlText = await client
    .get(svcUrl, { headers: { "User-Agent": "last30days-ts/1.0" }, responseType: "text" })
    .then((r) => r.data as string)
    .catch((err) => {
      if (err instanceof HTTPError) {
        sourceLog("Shreddit", `HTTP ${err.status}: ${err.message}`);
      }
      return "";
    });

  if (!htmlText) {
    return { topComments: [], commentInsights: [], numComments: null };
  }

  const comments = parseComments(htmlText);
  const insights = extractCommentInsights(comments);

  // Parse total comment count from the page.
  const totalMatch = TOTAL_COMMENTS_RE.exec(htmlText);
  const numComments = totalMatch ? parseInt(totalMatch[1], 10) : null;

  return { topComments: comments, commentInsights: insights, numComments };
}

function extractPostRef(url: string): [string, string] | null {
  const m = url.match(/\/r\/([^/]+)\/comments\/([A-Za-z0-9]+)/);
  return m ? [m[1], m[2]] : null;
}

function extractCommentInsights(comments: RedditComment[]): string[] {
  const insights: string[] = [];
  for (const c of comments) {
    const body = c.body;
    if (body.length > 100) {
      insights.push(body.slice(0, 100) + "...");
    } else if (body) {
      insights.push(body);
    }
    if (insights.length >= 3) break;
  }
  return insights;
}

