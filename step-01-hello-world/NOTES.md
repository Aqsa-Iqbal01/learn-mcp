# Step 01 notes: Hello World: A Minimal Remote MCP Server on Cloudflare

Live server: https://learn-mcp-step-01.qk-velox-mcp.workers.dev/mcp
Route: On my own
Hours: in class 4 · at home 0 · total 4   (adjust at home after the practice questions)

## What I built and how to run it

It went from a hello-world Worker to a live MCP server: /mcp endpoint, two tools with schemas, stateless per request, deployed and connected to Claude and ChatGPT.

Commands: `npm run dev` (local server on localhost:5173), `npm test` (the 20-concurrent-calls test), `npm run typecheck`, `npm run deploy` (publish to Cloudflare).

## My decisions

1. I chose to keep both tools in src/index.ts instead of a separate tools.ts, to keep step 01 readable in one screen.
2. I chose UTC as the get_time default, because the Worker's clock is UTC and the model passes the caller's zone.
3. After testing showed an empty timezone string slipped past `??`, I added `.min(1)` so the schema rejects it.

## Reflection

- What I learned: 
  how a message travels from a chat to my Worker and back — host, client, server, tool — and that the server keeps nothing between calls, which I know from a 20-concurrent-call test rather than from believing it.
- What was hard, and how I got past it: 
  the Inspector sent timezone: "" when I left the field empty, and ?? "UTC" didn't catch it — I fixed it by making the schema reject empty strings with .min(1).
- What I will learn next on my own: 
  why the model picks one tool over another from the name, description and schema alone — that's step 02 and book lesson 17.2.
