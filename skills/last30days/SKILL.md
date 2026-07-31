---
name: last30days
version: "3.19.0"
description: "Research what people actually say about any topic in the last 30 days. TypeScript/DeepAgentsJS port of the Python last30days-skill. Pulls posts and engagement from Reddit, X, Techmeme, and Perplexity."
argument-hint: 'last30days nvidia earnings reaction | last30days AI video tools | last30days what users want in react'
allowed-tools: Bash, Read, Write
homepage: https://github.com/choronz/last30days
repository: https://github.com/choronz/last30days
author: choronz
license: MIT
user-invocable: true
metadata:
  opencode:
    emoji: "📰"
    requires:
      bins:
        - node
        - npx
      optionalEnv:
        - XAI_API_KEY
        - PERPLEXITY_API_KEY
        - OPENROUTER_API_KEY
        - SCRAPECREATORS_API_KEY
      files:
        - "skills/last30days/scripts/**/*"
  claude:
    emoji: "📰"
    requires:
      bins:
        - node
        - npx
      optionalEnv:
        - XAI_API_KEY
        - PERPLEXITY_API_KEY
        - OPENROUTER_API_KEY
  gemini:
    requires:
      bins:
        - node
        - npx
      optionalEnv:
        - XAI_API_KEY
        - PERPLEXITY_API_KEY
  codex:
    requires:
      bins:
        - node
        - npx
      optionalEnv:
        - XAI_API_KEY
        - PERPLEXITY_API_KEY
---

# /last30days

Research what people actually say about any topic in the last 30 days across Reddit, X, Techmeme, and Perplexity.

This is a TypeScript/DeepAgentsJS port of the Python skill scripts at [mvanhorn/last30days-skill](https://github.com/mvanhorn/last30days-skill). The engine runs via Node.js with `tsx` or compiled JavaScript. See `AGENTS.md` for the full Python-to-TypeScript mapping and project conventions.

## Invocation

The TypeScript engine is at `skills/last30days/scripts/index.ts`:

```bash
# Direct CLI invocation (dev/testing only — not the primary slash-command path)
npx tsx skills/last30days/scripts/index.ts "<topic>"

# With flags
npx tsx skills/last30days/scripts/index.ts "<topic>" --depth quick|default|deep --source reddit,techmeme,perplexity,xai

# Via node with ESM (TypeScript 7.0.2, --experimental-strip-types)
node --experimental-strip-types skills/last30days/scripts/index.ts "<topic>"
```

## Sources

Four providers, each implementing a DeepAgentsJS sub-agent:

| Provider    | Forms                              | Runtime        | Auth              |
|-------------|------------------------------------|----------------|-------------------|
| Reddit      | keyless, shreddit, artic (arctic)  | Free, keyless  | None              |
| Techmeme    | CLI-gated (`techmeme-pp-cli`)      | Free           | Binary on PATH    |
| Perplexity  | Sonar, Search API, Deep Research   | Paid key       | `PERPLEXITY_API_KEY` or `OPENROUTER_API_KEY` |
| XAI         | Live X (Twitter) search            | Paid key       | `XAI_API_KEY`     |

### Reddit (3 forms)

The Reddit provider (`scripts/index.ts`) orchestrates three keyless lanes via `searchRedditKeyless()` in `skills/last30days/scripts/providers/reddit/keyless.ts`:

1. **RSS lane** — Reddit RSS discovery (breadth) + listing partials for scores
2. **Dedicated lane** — entity-home subreddits pulled in full (top+hot+new)
3. **Enrichment** — `shreddit.ts` fetches top comments via `/svc/shreddit/comments/r/{sub}/t3_{id}`; `arctic.ts` backfills scores via the arctic-shift archive

The `ProviderResult.artifact.forms` field lists `["keyless", "shreddit", "artic"]` for skill compatibility.

### Techmeme (CLI-gated)

`skills/last30days/scripts/providers/techmeme/index.ts` shells out to `techmeme-pp-cli` via `execa`. If the binary is not on PATH, the provider returns `{ items: [], error: "techmeme-pp-cli not on PATH" }`.

### Perplexity

`skills/last30days/scripts/providers/perplexity/index.ts` supports `sonar`, `search`, or `both` modes. Direct Perplexity keys are preferred; OpenRouter is the fallback.

### XAI

`skills/last30days/scripts/providers/xai/index.ts` uses the xAI Responses API with the `x_search` tool for live X/Twitter search.

## Environment Variables

### API keys

| Variable              | Provider   | Purpose                          |
|-----------------------|------------|----------------------------------|
| `XAI_API_KEY`         | XAI        | Live X/Twitter search            |
| `PERPLEXITY_API_KEY`  | Perplexity | Sonar Pro / Deep Research        |
| `OPENROUTER_API_KEY`  | Perplexity | OpenRouter fallback (sonar-pro)  |

### Feature flags

| Variable                           | Default   | Description                          |
|------------------------------------|-----------|--------------------------------------|
| `LAST30DAYS_DEBUG`                 | `false`   | Enable debug logging                 |
| `INCLUDE_SOURCES`                  | —         | Comma-separated list of active providers |
| `EXCLUDE_SOURCES`                  | —         | Comma-separated list to exclude      |

## Architecture

The agentic runtime (`skills/last30days/scripts/framework/agent.ts`) follows DeepAgentsJS best practices:

- **Structured output** via Zod schemas (`zod` v4) for each provider tool
- **Sub-agent delegation** — each provider gets an isolated sub-agent with its own system prompt and tool set
- **Parent agent synthesis** — the top-level agent orchestrates sub-agents in parallel and merges results
- **Sub-agent isolation** — failures in one provider don't affect others

All providers return `ProviderResult` (`{ items, artifact, error? }`) and never throw — failures degrade to empty results. Logging uses `sourceLog(source, message)` which writes to stderr with a padded source label (always emits, never silently drops).
