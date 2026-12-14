# NOTES.md — Step 01: Hello World

**Live `/mcp` URL:** https://learn-mcp-step-01.qk-velox-mcp.workers.dev/mcp

| Detail | Value |
| --- | --- |
| Worker name | `learn-mcp-step-01` |
| Subdomain | `qk-velox-mcp` (account workers.dev subdomain, set 2026-12-14) |
| Deployed | 2026-12-14 with `npm run deploy` (`cf deploy`) |
| Typecheck | `npm run typecheck` — `cf workers types` + `tsc --noEmit`, passing |
| Tests | `npm test` — 2 tests passing in the Workers runtime |

## What this server does

A stateless remote MCP server on Cloudflare Workers, served over Streamable HTTP at `/mcp`:

- **`greet`** — returns a friendly greeting for a name. Input and output are validated with Zod 4 schemas.
- **`get_time`** — returns the current date and time for an optional IANA timezone (defaults to UTC).

The handler is created once at module level, but every request builds a fresh `McpServer` through a factory, so no state is ever shared between requests. The test suite proves this by calling `greet` 20 times concurrently and checking every response.

## Running locally

```bash
cd step-01-hello-world
npm install        # once
npm run dev        # local Worker at http://localhost:8787/mcp
npm test           # tests in the Workers runtime
npm run typecheck  # cf workers types && tsc --noEmit
```

Test against `http://localhost:8787/mcp` with the MCP Inspector. If you call it by hand with curl, send the header `accept: application/json, text/event-stream` (the server answers with an SSE message) — without it you get a 406.

## Deploying

```bash
npx cf auth login   # once per machine
npm run deploy      # cf deploy — publishes the Worker
```

Deploy only when asked: a deploy publishes a public URL. The first deploy also registers the account's workers.dev subdomain.

## Screenshots

- `claude.png` — Claude calling `greet` through the added connector ("Loaded tools, used Qk-velox-mcp MCP integration").
- `chatgpt.png` — ChatGPT calling `greet` through the custom MCP server ("Success").

## Practice answers

Not graded — kept here for revision:

`1 B, 2 D, 3 A, 4 C, 5 A, 6 C, 7 B, 8 D, 9 B, 10 C, 11 D, 12 C, 13 A, 14 A, 15 D`

## Reflection

- **What I learned:** How to build a stateless remote MCP server on Cloudflare Workers with Streamable HTTP, Cloudflare's `createMcpHandler` and MCP SDK v2 — and why a fresh server per request matters so that nothing leaks between calls.
- **What was hard:** Matching the 2026-07-28 spec (which removed protocol sessions) with the stateless module layout, plus getting the Zod 4 input/output schemas and the test's `accept` header right. I got past it by testing each request by hand with curl and reading the error codes the server returned.
- **What I will learn next on my own:** Designing tighter tool schemas and clearer tool descriptions, then resources and prompts in Steps 02 and 03.
