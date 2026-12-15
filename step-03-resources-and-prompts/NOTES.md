# NOTES.md — Step 03: Resources and Prompts

**Live `/mcp` URL:** https://learn-mcp-step-03.qk-velox-mcp.workers.dev/mcp

| Detail | Value |
| --- | --- |
| Worker name | `learn-mcp-step-03` |
| KV namespace | `learn-mcp-step-03-notes` (binding: `NOTES`) |
| Subdomain | `qk-velox-mcp` (account workers.dev subdomain) |
| Deployed | 2026-12-15 with `npm run deploy` (`cf deploy`) |
| Typecheck | `npm run typecheck` — passing |
| Tests | `npm test` — 4 integration tests passing |

## What this server offers

Stockroom's notes server now exposes all three MCP primitives:

1.  **Tools** (`list_notes`, `get_note`, `create_note`, `delete_note`): The model chooses when to call these to act on data.
2.  **Resources** (`note://{id}`): Data with a fixed address. The host app or the user decides which notes to attach to the conversation context.
3.  **Prompts** (`summarize_notes`): Named message templates that a person picks (e.g., from a slash menu) to start a specific task.

## Tool, resource or prompt?

| Feature | Primitive | Why? |
| --- | --- | --- |
| Creating/Deleting notes | **Tool** | These are actions that change state. The model decides when to perform them based on user intent. |
| Listing all notes | **Tool** | Used by the model to find the correct note ID before reading or deleting. |
| Reading a specific note | **Tool** AND **Resource** | A tool (`get_note`) lets the model read the text when it needs it. A resource (`note://{id}`) lets the user or app attach the data to the context on purpose. |
| "Summarize my notes" | **Prompt** | This is a starting point for a task that a user chooses. It's a template for the model's behavior. |

**Suggestion:** In a real app, `list_notes` could also be a resource (e.g., `notes://all`) if we wanted to allow the user to attach the entire list of summaries at once, but keeping it as a tool gives the model more control over pagination.

## Why MCP prompts are rarely used today

MCP prompts are message templates. While they are still part of the specification, they have largely been superseded by **Skills over MCP** (which we will build in Step 10).

### Skills vs. Prompts

| Feature | MCP Prompt | Skill over MCP |
| --- | --- | --- |
| **Who picks it?** | The user (from a menu) | The model (when it identifies a need) |
| **When does it load?** | When the user selects it | On demand, when the model decides to use it |
| **Why is it better?** | Simple template | Reusable procedure/know-how that the model "knows" it has and can use autonomously across different clients. |

## How to test

### 1. Resources (note://{id})
- **Claude:** Use the "Attach" (paperclip) menu. If the client supports MCP resources, you will see your notes listed there.
- **ChatGPT:** Resources may appear in the "Knowledge" or attachment interface for the custom MCP server.
- **MCP Inspector:** Run `npx @modelcontextprotocol/inspector http://localhost:8787/mcp` and check the **Resources** tab. You can list them and read them by URI.

### 2. Prompts (summarize_notes)
- **Claude:** Type `/` in the chat box. If prompts are supported, `summarize_notes` will appear in the menu.
- **ChatGPT:** Check the "Prompts" section of the custom plugin/server settings.
- **MCP Inspector:** Check the **Prompts** tab. You can select the prompt and provide arguments (like `tag`) to see the generated messages.

## Practice answers

Not graded — solve them yourself first, then keep them here for revision:

`Practice: 1 D, 2 A, 3 B, 4 C, 5 D, 6 A, 7 B, 8 C, 9 D, 10 B, 11 C, 12 B, 13 A, 14 D, 15 A`

## Reflection

- **What I learned:** I learned the difference between the three MCP primitives: tools (model-controlled), resources (app/user-controlled), and prompts (user-selected templates). I also learned how to use resource templates (`note://{id}`) to handle dynamic data without listing thousands of items.
- **What was hard:** Understanding why a feature would be a tool vs. a resource was tricky until I realized it depends on *who* should be in control of the context. I also had to learn the `mcpHandler.notify` API to tell clients when the resource list changes.
- **What I will learn next on my own:** I'll look into how different clients (like Cursor or Windsurf) prioritize these primitives, and prepare for Step 04 where we add authentication to protect these notes.
