# AGENTS.md — last30days TypeScript Providers

TypeScript/DeepAgentsJS port of the Python skill scripts at
`github.com/mvanhorn/last30days-skill`. This fork replaces the Python
engine (`scripts/last30days.py` + `lib/`) with a TypeScript runtime
that integrates with the DeepAgentsJS agentic orchestration layer.

## Git History

| Commit       | Summary                                                        |
|-------------|----------------------------------------------------------------|
| `e0ac510`   | Initial TypeScript port: framework, 4 providers, tests         |
| `e61f83d`   | Bump deepagents to ^1.12.1                                     |
| `94219b2`   | Upgrade to langchain v1.x ecosystem and fix all tests          |
| `22143aa`   | Upgrade TypeScript to 7.0.2, zod to 4.4.2, fix tsconfig, mock HTTP in arctic tests |
| `3a7b1c2`   | Restructure to skills/last30days/scripts/ for skill compatibility |
| `64774f0`   | docs: add AGENTS.md for TypeScript/DeepAgentsJS port           |

## Project Structure

```
skills/last30days/
├── SKILL.md                       # Skill definition for agent harnesses
├── scripts/
│   ├── index.ts                   # CLI entry point + PROVIDER_MAP dispatch
│   ├── framework/
│   │   ├── types.ts               # Shared types (Provider, SourceItem, etc.)
│   │   ├── provider.ts            # BaseProvider abstract class
│   │   ├── config.ts              # Config loading (mirrors lib/env.py)
│   │   ├── agent.ts               # DeepAgentsJS integration (sub-agents + parent)
│   │   └── registry.ts            # Tool registry for runtime dispatch
│   ├── providers/
│   │   ├── reddit/
│   │   │   ├── types.ts           # Reddit-specific types
│   │   │   ├── keyless.ts         # Reddit keyless form (RSS + listings)
│   │   │   ├── shreddit.ts        # Reddit shreddit form (/svc comments)
│   │   ├── arctic.ts              # Reddit artic/arctic form (score backfill)
│   │   │   └── index.ts           # Reddit provider orchestrator
│   │   ├── techmeme/
│   │   │   ├── types.ts
│   │   │   └── index.ts           # Techmeme CLI provider
│   │   ├── perplexity/
│   │   │   ├── types.ts
│   │   │   └── index.ts           # Perplexity Sonar/Search/Deep provider
│   │   └── xai/
│   │       ├── types.ts
│   │       └── index.ts           # XAI live X search provider
│   └── utils/
│       ├── http.ts                # HTTP client (axios wrapper)
│       └── logger.ts              # Source-labeled logger
└── tests/                         # Comprehensive unit tests (mirrors scripts/)
```

## Python → TypeScript Mapping

| Python (upstream)                              | TypeScript (this fork)                          |
|------------------------------------------------|-----------------------------------------------|
| `scripts/last30days.py`                        | `scripts/last30days/scripts/index.ts`          |
| `lib/env.py`                                   | `scripts/lib/framework/config.ts`              |
| `lib/schema.py`                                | `scripts/lib/framework/types.ts`              |
| `lib/pipeline.py`                              | `scripts/lib/framework/provider.ts`           |
| `lib/log.py`                                   | `scripts/lib/utils/logger.ts`                 |
| `lib/reddit_keyless.py`                        | `scripts/lib/providers/reddit/keyless.ts`     |
| `lib/reddit_shreddit.py`                       | `scripts/lib/providers/reddit/shreddit.ts`    |
| `lib/reddit_arctic.py`                         | `scripts/lib/providers/reddit/arctic.ts`      |
| `lib/reddit_listing.py`                        | `scripts/lib/providers/reddit/keyless.ts` (inline) |
| `lib/reddit_rss.py`                            | `scripts/lib/providers/reddit/keyless.ts` (inline) |
| `lib/xai_x.py`                                 | `scripts/lib/providers/xai/index.ts`          |
| `lib/perplexity.py`                            | `scripts/lib/providers/perplexity/index.ts`   |
| `lib/techmeme.py`                              | `scripts/lib/providers/techmeme/index.ts`     |

## Providers

Four providers, each implementing the `Provider` interface (`name`, `label`, `search(ctx)`).
All providers return `ProviderResult` (`{ items, artifact, error? }`) and never throw —
failures degrade to empty results.

| Provider    | Forms                              | Runtime        | Auth              |
|-------------|------------------------------------|----------------|-------------------|
| Reddit      | keyless, shreddit, artic (arctic)  | Free, keyless  | None              |
| Techmeme    | CLI-gated (`techmeme-pp-cli`)      | Free           | Binary on PATH    |
| Perplexity  | Sonar, Search API, Deep Research   | Paid           | `PERPLEXITY_API_KEY` or `OPENROUTER_API_KEY` |
| XAI Code    | Live X (Twitter) search            | Paid           | `XAI_API_KEY`     |

### Reddit (3 forms)

Orchestrated by `scripts/lib/providers/reddit/index.ts` which calls
`searchRedditKeyless()` in `keyless.ts`. Three internal lanes:

1. **RSS lane** — Reddit RSS discovery (breadth) + listing partials for scores
2. **Dedicated lane** — entity-home subreddits pulled in full (top+hot+new)
3. **Enrichment** — `shreddit.ts` fetches top comments via `/svc/shreddit/comments/r/{sub}/t3_{id}`;
   `arctic.ts` backfills scores for posts missing engagement data via the
   arctic-shift archive (`https://arctic-shift.photon-reddit.com/api/posts/ids`)

The `ProviderResult.artifact.forms` field lists `["keyless", "shreddit", "artic"]`
for skill compatibility — the upstream Python skill uses these same form names.

### Techmeme (CLI-gated)

`scripts/lib/providers/techmeme/index.ts` shells out to `techmeme-pp-cli` via `execa`.
`isAvailable()` checks `which techmeme-pp-cli` at runtime — if the binary is
not on PATH, the provider returns `{ items: [], error: "techmeme-pp-cli not on PATH" }`.
The CLI's `--json` output is parsed into `SourceItem[]`.

### Perplexity

`scripts/lib/providers/perplexity/index.ts` supports three modes:
- **sonar**: Perplexity Sonar Pro API (async)
- **search**: Perplexity Search API (sync)
- **both**: runs both in parallel, merges results

Direct Perplexity keys are preferred; OpenRouter (`perplexity/sonar-pro`,
`perplexity/sonar-deep-research`) is the fallback. The `--deep` depth maps to
Deep Research models.

### XAI Code

`scripts/lib/providers/xai/index.ts` uses the xAI Responses API with the `x_search` tool
for live Twitter/X search. Results are parsed from a JSON-in-text response format
with `output_text` blocks containing structured `items` arrays.

## DeepAgentsJS Agent Architecture

### Sub-agents (defined in `scripts/lib/framework/agent.ts`)

Each provider has a dedicated sub-agent with its own system prompt:

| Sub-agent           | Tool              | Provider module                    |
|---------------------|-------------------|------------------------------------|
| `reddit-researcher`  | `search_reddit`   | `../providers/reddit/index.js`     |
| `techmeme-researcher`| `search_techmeme` | `../providers/techmeme/index.js` |
| `perplexity-researcher` | `search_perplexity` | `../providers/perplexity/index.js` |
| `xai-researcher`     | `search_xai`      | `../providers/xai/index.js`       |

### Parent agent

`createResearchAgent()` builds a `createDeepAgent()` instance that:
1. Discovers available providers (based on config + API key presence)
2. Maps each provider to its sub-agent
3. Delegates research to sub-agents in parallel
4. Synthesizes results into a ranked, deduplicated result set

### Tool schemas

Each provider tool uses a Zod schema (`zod` v4) for structured input validation.
Schemas are defined in `agent.ts` and mirrored in `registry.ts`.

## Testing

```bash
npm test                              # full suite (vitest run)
npm run test:watch                    # watch mode
npx vitest run tests/path/to/file.test.ts  # single file
npx vitest run tests/path/to/file.test.ts -t "test name"  # single test
```

### Test conventions

- Tests live under `tests/` mirroring `scripts/lib/` structure
- `tests/setup.ts` mocks `process.stderr.write` globally (for logger tests)
- Network-dependent tests **must** mock the HTTP client using `vi.mock`:
  ```typescript
  vi.mock("../../../lib/utils/http.js", () => ({
    createHttpClient: vi.fn(() => ({ get: mockGet })),
    HTTPError: class extends Error { ... },
    sourceLog: vi.fn(),
  }));
  ```
- Use `vi.hoisted(() => vi.fn())` for shared mock functions across `beforeEach`
- Tests that check parsed API responses must return the array at the Axios
  response-data level: `{ data: [{ id: "abc123", score: 100, num_comments: 5 }] }`
  not `{ data: { data: [...] } }`

### Current suite

120 tests across 15 files covering framework, providers, utils, and integration.

## Code Conventions

- **TypeScript**: Strict mode, ESNext modules, `.js` extensions in relative imports
- **Paths**: `@framework/*`, `@providers/*`, `@utils/*` aliases (configured in tsconfig.json)
- **Errors**: Never raise — all providers return empty results on failure
- **Logging**: `sourceLog(source, message)` writes to stderr with a padded source label.
  Equivalent to Python's `tty_only=False` (always emits, never silently drops).
- **Imports**: No eager imports in `scripts/lib/index.ts` beyond what's needed for CLI —
  the agentic runtime uses dynamic `import()` for provider dispatch

## Environment Variables

### API keys

| Variable              | Provider   | Purpose                          |
|-----------------------|------------|----------------------------------|
| `XAI_API_KEY`         | XAI        | Live X/Twitter search            |
| `PERPLEXITY_API_KEY`  | Perplexity | Sonar Pro / Deep Research        |
| `OPENROUTER_API_KEY`  | Perplexity | OpenRouter fallback (sonar-pro)  |
| `SCRAPECREATORS_API_KEY` | Reddit   | ScrapeCreators (future: insta/tiktok comments) |

### Feature flags

| Variable                           | Default   | Description                          |
|------------------------------------|-----------|--------------------------------------|
| `LAST30DAYS_DEBUG`                 | `false`   | Enable debug logging                 |
| `LAST30DAYS_NATIVE_SEARCH`         | `false`   | Use native search (web backends)     |
| `INCLUDE_SOURCES`                  | —         | Comma-separated list of active providers |
| `EXCLUDE_SOURCES`                  | —         | Comma-separated list to exclude      |
| `LAST30DAYS_REDDIT_BACKEND`        | —         | Pin Reddit backend (rss/shreddit/artic) |
| `LAST30DAYS_REDDIT_SC_MIN_ITEMS`   | —         | Min items for Reddit score backfill  |
| `LAST30DAYS_PERPLEXITY_DEEP_TIMEOUT_SECONDS` | `600` | Deep research timeout        |
| `LAST30DAYS_PLANNER_MODEL`         | —         | Planner LLM model override            |
| `LAST30DAYS_RERANK_MODEL`          | —         | Rerank LLM model override             |
| `LAST30DAYS_X_MODEL`               | —         | X search model override               |
| `LAST30DAYS_PERPLEXITY_MODEL`      | —         | Perplexity model override             |
| `LAST30DAYS_PERPLEXITY_MODE`       | —         | Perplexity mode (sonar/search/both)  |

### Date windowing

`buildContext()` in `config.ts` computes a 30-day lookback window
(`fromDate` = today - 30 days, `toDate` = today). This mirrors
the upstream Python skill's "last30days" semantic.

## Skill compatibility

This TypeScript project is the runtime backing for the `last30days` agent skill.
The skill's `SKILL.md` invokes `/last30days <topic>` which the harness routes
to the DeepAgentsJS agent created by `createResearchAgent()`.

Key compatibility points between the skill and providers:
- Reddit provider exposes `forms: ["keyless", "shreddit", "artic"]` — matches
  the upstream Python skill's three Reddit forms
- Techmeme is CLI-gated via `techmeme-pp-cli` binary check, same as upstream
- Perplexity supports both direct API and OpenRouter, same modes as upstream
- XAI provider uses the xAI Responses API with `x_search` tool
- Provider `search()` returns `ProviderResult` with `items: SourceItem[]` —
  the `SourceItem` schema matches the upstream Python `SourceItem` shape
  (id, title, url, engagement, relevance, whyRelevant, metadata)
- CLI flags: `--depth quick|default|deep`, `--source reddit,techmeme,perplexity,xai`
  (defined in `scripts/lib/index.ts` `main()`)
