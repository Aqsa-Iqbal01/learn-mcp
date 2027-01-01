# Step 02 notes: Designing Good Tools

Live server: https://learn-mcp-step-02.qk-velox-mcp.workers.dev/mcp
Route: On my own
Hours: in class ___ · at home ___ · total ___
Defence video: (not required at this step)

## What I built and how to run it

Four notes tools on the same remote MCP server from step 01, backed by a
Workers KV namespace (`learn-mcp-step-02-notes`, bound as `NOTES`):

- `list_notes` — newest first, 60-character previews plus ids and a count,
  with an `unreadable` count for stored notes the server cannot read
- `get_note` — one note's full text by id
- `create_note` — the server mints the id with `crypto.randomUUID()` and
  returns it; the model only carries the id back
- `delete_note` — reads first, so the confirmation echoes what was lost

Each tool has a tight Zod input schema, an `outputSchema` with
`structuredContent` beside the human-readable text, and annotations
(`readOnlyHint` on the two reads, `destructiveHint: true` on delete,
`idempotentHint: false` on create). Failures return `isError` with a
message that names the next step rather than a stack trace.

Run it from inside `step-02-tool-design/`:

```bash
npm install
npm test            # 6 tests in the Workers runtime
npm run dev         # local server on cf dev
npm run deploy      # cf deploy, publishes the /mcp URL above
```

The deliberately bad tool lives in `src/bad-tool-design.ts` and is imported
by nothing, so it never deploys; `DESIGN-COMPARISON.md` compares it with the
real `create_note`.

## What I tested

Automated (6 passing): 10 concurrent `create_note` calls stay separate; an
unknown id returns a recoverable error pointing at `list_notes`; a
501-character note is refused before reaching KV; `list_notes` returns
structured content beside the text; a corrupt (non-JSON) note is skipped and
counted; a note stored in an older shape without `text` is skipped and
counted.

By hand in Claude and ChatGPT: five prompts worded the way a user talks,
with no tool named — remember something, what have I got saved, read me a
note, get rid of a note, list everything. Each picked the right tool in
both clients. Screenshots: `claude.png`, `chatgpt.png`.

Two production failures found and fixed during testing:

1. Prompt 1 ("Remember that Karachi Foods pays net-30") did not call
   `create_note`. A diagnostic showed the tool was loaded but not chosen,
   so the fix went into the description's first words, not the name.
2. `list_notes` returned "Cannot read properties of undefined (reading
   'length')" in production: two notes written on 15 December by an older
   `{title, body, tags}` shape were valid JSON but had no `text` field.
   `readNote` now checks the shape after `JSON.parse`, and the two legacy
   notes were deleted from the namespace.

## My decisions

1. Previews over full texts in list_notes — keeps responses small and makes get_note actually useful. If list returned full texts, the model would never need get_note.
2. Promise.allSettled instead of Promise.all in list_notes — one damaged note doesn't break the whole list. It gets skipped and counted as unreadable.
3. Kept the name create_note — the server mints the ID via crypto.randomUUID(), the model just carries it back. The model never has to invent anything.
4. Front-loaded "Remember" in create_note's description — the first word is what the model weighs most. The old description started with "Save a new note" and the model didn't connect it to "remember."
5. Added a shape check in readNote — KV doesn't enforce a schema, so valid JSON with the wrong shape ({title, body} instead of {text}) crashed list_notes. The check catches it and shows a friendly error.

## Reflection

- What I learned:
  KV doesn't enforce a schema — data written by old code is still there, so readNote needs a shape check after JSON.parse. Also, descriptions must front-load the user's words ("Remember") so the model picks the right tool.
- What was hard, and how I got past it:
  list_notes crashed because two legacy notes had a different shape ({title, body} instead of {text}). We fixed it by adding a shape check in readNote and deleting the old notes.
- What I will learn next on my own:
  How tool loading differs between Claude and ChatGPT — they search and display tools differently, so one description doesn't fit both perfectly.
