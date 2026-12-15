# NOTES.md — Step 02: Designing Good Tools

**Live `/mcp` URL:** https://learn-mcp-step-02.qk-velox-mcp.workers.dev/mcp

| Detail | Value |
| --- | --- |
| Worker name | `learn-mcp-step-02` |
| KV namespace | `learn-mcp-step-02-notes` (binding: `NOTES`) |
| Subdomain | `qk-velox-mcp` (account workers.dev subdomain) |
| Deployed | 2026-12-15 with `npm run deploy` (`cf deploy`) |
| Typecheck | `npm run typecheck` — `cf workers types` + `tsc --noEmit`, passing |
| Tests | `npm test` — 6 tests passing in the Workers runtime |

## What this server does

The step 1 demo tools are replaced by Stockroom's notes toolset, stored in Workers KV (never in the Worker's memory — Cloudflare runs many copies, so memory would lose notes between requests):

- **`list_notes`** — short summaries only (id, title, tags, created date), newest first, so a long list never fills the model's context.
- **`get_note`** — one id in, the full note out.
- **`create_note`** — title + body + optional tags, validated by a tight Zod 4 schema.
- **`delete_note`** — destructive, marked `destructiveHint: true` so the host can confirm first.

Every tool returns `structuredContent` plus a short text summary. Failures are `isError` results that name the next step ("Call list_notes to see the ids that exist"), never thrown exceptions.

The bad-versus-good comparison lives in `tool-design-comparison.md`, next to the deliberately bad `src/bad-tools-example.ts` (never deployed).

## Running locally

```bash
cd step-02-tool-design
npm install        # once
npm run dev        # local Worker at http://localhost:8787/mcp
npm test           # 6 tests in the Workers runtime
npm run typecheck  # cf workers types && tsc --noEmit
```

Test with the MCP Inspector, or by hand with curl — send `accept: application/json, text/event-stream` or the server answers 406.

## Deploying

```bash
npx cf auth login   # once per machine
npm run deploy      # cf deploy — publishes the Worker
```

The first deploy of this step created its own KV namespace (`cf kv namespaces create --title learn-mcp-step-02-notes`) and bound it in `cloudflare.config.ts`.

## Screenshots

- `claude.png` — Claude choosing the right notes tool through the connector (to be added after testing in Claude).
- `chatgpt.png` — ChatGPT choosing the right notes tool through the custom MCP server (to be added after testing in ChatGPT).

## Practice answers

Not graded — solve them yourself first, then keep them here for revision:

`Practice: 1 B, 2 A, 3 C, 4 D, 5 A, 6 B, 7 D, 8 A, 9 C, 10 D, 11 A, 12 C, 13 D, 14 C, 15 B`

## Reflection

- **What I learned:** Tool names and descriptions are prompts — the model picks tools from those words, so a name like `list_notes` and a description that says when to use it are what make the right call happen. Tight Zod schemas fail bad input before the handler runs, structured content beats prose for ids, and annotations tell the host which tools are safe.
- **What was hard:** Getting the notes flow right in Workers KV (eventual consistency means `list_notes` can lag a fresh write by up to a minute) and matching the MCP SDK v2's factory pattern so errors come back as `isError` results instead of exceptions. I got past it by testing each tool by hand against the live `/mcp` endpoint and reading what the server actually returned.
- **What I will learn next on my own:** How resources and prompts round out the MCP primitives in Step 03, and how Claude's connector search uses tool names before the model ever sees them.
