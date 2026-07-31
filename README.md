# last30days TypeScript Providers

TypeScript agentic providers for the last30days skill using **DeepAgentsJS** as the agentic runtime. This is a TypeScript port of the Python skill scripts at [mvanhorn/last30days-skill](https://github.com/mvanhorn/last30days-skill).

## Providers

| Provider   | Forms                              | Runtime        |
|------------|------------------------------------|----------------|
| Reddit     | keyless, shreddit, artic (arctic)  | Free, keyless  |
| Techmeme   | CLI-gated (techmeme-pp-cli)        | Free           |
| Perplexity | Sonar, Search API, Deep Research   | Paid key       |
| XAI Code   | Live X (Twitter) search            | Paid key       |

## Project Structure

```
skills/last30days/
├── SKILL.md                    # Skill definition for agent harnesses
├── scripts/
│   ├── index.ts                # CLI entry point + PROVIDER_MAP dispatch
│   ├── framework/
│   │   ├── types.ts            # Shared types (Provider, SourceItem, etc.)
│   │   ├── provider.ts         # BaseProvider abstract class
│   │   ├── config.ts           # Config loading (mirrors lib/env.py)
│   │   ├── agent.ts            # DeepAgentsJS integration (sub-agents + parent)
│   │   └── registry.ts         # Tool registry for runtime dispatch
│   ├── providers/
│   │   ├── reddit/
│   │   │   ├── types.ts        # Reddit-specific types
│   │   │   ├── keyless.ts      # Reddit keyless form (RSS + listings)
│   │   │   ├── shreddit.ts     # Reddit shreddit form (/svc comments)
│   │   │   ├── arctic.ts       # Reddit artic/arctic form (score backfill)
│   │   │   └── index.ts        # Reddit provider orchestrator
│   │   ├── techmeme/
│   │   │   ├── types.ts
│   │   │   └── index.ts        # Techmeme CLI provider
│   │   ├── perplexity/
│   │   │   ├── types.ts
│   │   │   └── index.ts        # Perplexity Sonar/Search/Deep provider
│   │   └── xai/
│   │       ├── types.ts
│   │       └── index.ts        # XAI live X search provider
│   └── utils/
│       ├── http.ts             # HTTP client (axios wrapper)
│       └── logger.ts           # Source-labeled logger
└── tests/                      # Comprehensive unit tests
```

## Test Suite

Comprehensive unit tests under `tests/` mirror the source structure:

```
tests/
├── framework/
│   ├── types.test.ts       # Shared type validation
│   ├── config.test.ts      # Config loading & context building
│   ├── provider.test.ts    # BaseProvider validation & execution
│   └── registry.test.ts    # ToolRegistry & registerAllProviders
├── providers/
│   ├── reddit/
│   │   ├── index.test.ts   # Reddit provider integration
│   │   ├── keyless.test.ts # Keyless discovery & enrichment
│   │   ├── shreddit.test.ts # Shreddit comment parsing
│   │   └── arctic.test.ts  # Arctic-shift score backfill
│   ├── techmeme/
│   │   └── index.test.ts   # Techmeme CLI provider
│   ├── perplexity/
│   │   └── index.test.ts   # Perplexity Sonar/Search/Deep
│   └── xai/
│       └── index.test.ts   # XAI live X search
├── utils/
│   ├── http.test.ts        # HTTP client, retries, classification
│   └── logger.test.ts      # Source-labeled logging
├── integration.test.ts     # Cross-provider integration tests
└── setup.ts                # Global test setup & mocks
```

```bash
# Run all tests
npm test

# Run in watch mode
npm run test:watch

# Check coverage
npm test -- --coverage
```

## DeepAgentsJS Design

The agentic runtime follows DeepAgentsJS best practices from
[deepwiki.com/langchain-ai/deepagentsjs](https://deepwiki.com/langchain-ai/deepagentsjs):

- **Structured output** via Zod schemas for each provider tool
- **Sub-agent delegation** — each provider gets an isolated sub-agent with its own system prompt and tool set
- **Parent agent synthesis** — the top-level agent orchestrates sub-agents and merges results
- **Sub-agent isolation** — failures in one provider don't affect others

## Key Design Decisions

- **No eager imports** in `skills/last30days/scripts/index.ts` — the agentic runtime uses dynamic `import()` for provider dispatch
- **tty_only=False** on all log calls (never silently drops output in non-TTY contexts)
- **Error resilience** — every provider returns empty results rather than throwing
- **CLI-gated sources** (Techmeme) checked via `which` equivalent at runtime
