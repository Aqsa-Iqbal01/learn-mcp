# Step 03: Resources and Prompts

Live MCP URL: https://learn-mcp-step-03.qk-velox-mcp.workers.dev/mcp

## What I built

Four notes tools on the same remote MCP server from step 01, backed by a Workers KV namespace (learn-mcp-step-03-notes, bound as NOTES):
- list_notes — newest first, 60-character previews plus ids and a count, with an unreadable count for stored notes the server cannot read
- get_note — one note's full text by id
- create_note — the server mints the id with crypto.randomUUID() and returns it; the model only carries the id back
- delete_note — reads first, so the confirmation echoes what was lost
Each tool has a tight Zod input schema, an outputSchema with structuredContent beside the human-readable text, and annotations (readOnlyHint on the two reads, destructiveHint: true on delete, idempotentHint: false on create). Failures return isError with a message that names the next step rather than a system error.
Resources: note://{id} template. Clients can list notes as resources and read one note's full text by URI. List-changed notification: after a successful create_note or delete_note, the server sends resources/list_changed (best-effort). It only reaches clients holding an open subscriptions/listen stream on the same handler.
Prompt: summarize_notes with optional tag, which returns messages telling the model to use list_notes/get_note (or note resources) to gather notes and summarize.

## What I tested

6 typecheck tests pass, plus manual testing:
- Claude: summarize my notes prompt runs, list_notes called, 1 readable note + 2 unreadable noted
- ChatGPT: same server URL, tools list, resources list, prompts list all work
- MCP Inspector: tools (4), resources (note://{id}), prompts (summarize_notes) all verified
Key production bug: two legacy notes with {title, body} shape instead of {text} caused list_notes to crash with TypeError: cannot read properties of undefined (reading 'length'). Fixed by adding shape check in readNote and deleting those notes.

## Tool vs resource vs prompt

- list_notes: tool — model controls it (model decides when to call it based on conversation context)
- get_note: tool — model controls it (model decides when to call it, usually when user asks about specific note)
- create_note: tool — model controls it (model decides when to call it based on user's intent like "remember," "note this down," etc.)
- delete_note: tool — model controls it (model decides when to call it based on user's intent to remove note)
- note://{id} resource: resource — person controls it (person attaches it to chat when they want to use it)
- summarize_notes prompt: prompt — person controls it (person picks it from menu, decides when to run it)

## Why prompts are rare today / skills over MCP

MCP prompts are rarely used today because they're static templates that the person must pick from a menu, but many clients don't show prompts in their UI. Skills over MCP (Step 10) are different because they're dynamic procedures that the model can load on-demand when the task needs it, rather than requiring the person to manually select them from a menu.

## My notes / decisions

- Kept note: 332b7522-7b95-4b3d-b6ce-278ee2273d41 ("Step 03 resource test note: Karachi Foods pays net-30") so note://332b7522-7b95-4b3d-b6ce-278ee2273d41 can be attached.
- Kept 2 unreadable notes (they demonstrate the shape-check lesson and are harmless).
- Created 3 Rawalpindi/Sialkot/Lahore notes for more realistic test data.

## Reflection

- What I learned: Resources are user-controlled (person attaches specific data), prompts are user-controlled (person picks ready-made task), and tools are model-controlled (model decides when to call). Also, prompts are rarely used today because many clients don't show them, and skills over MCP (Step 10) are more dynamic.
- What was hard and how I got past it: Understanding the distinction between tools, resources, and prompts, and why prompts are becoming obsolete. I got past it by thinking about who controls each one: model for tools, person for resources and prompts.
- What I will learn next on my own: How skills over MCP (Step 10) work differently from prompts, and why they're replacing prompts for reusable procedures.