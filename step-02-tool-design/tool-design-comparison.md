# Bad design vs. good design: the same notes tools twice

Two files, one job each:

- `src/index.ts` — the version we ship. Tight names, real schemas, structured output, annotations, recoverable errors, notes in Workers KV.
- `src/bad-tools-example.ts` — the same four tools, deliberately written badly, never deployed. Read it next to the good version.

## Why the good version gets called correctly more often

| Decision | Bad version | Good version | Why it changes the call |
| --- | --- | --- | --- |
| Tool names | `d1`, `d2`, `d3` | `list_notes`, `get_note`, `create_note`, `delete_note` | The model picks tools from words in the name. Some clients even search tool names against the user's request before the model sees them, so a name like `d1` can be filtered out entirely (book lesson 17.2). |
| Descriptions | "Manages data." (all three) | Says what it does **and when to use it** ("Use when the user asks to see, show, list or find their notes") | Descriptions are prompts. With three identical ones, the model guesses between them; with usage words, the match is obvious. |
| Input schema | `{}` — anything goes | Required fields, `min`/`max` lengths, `limit` capped at 50 | A tight schema fails a bad call *before* the handler runs, with a message that names the field. The bad version either crashes or writes garbage. |
| Output | `"done, id is <uuid>"` prose | `structuredContent` with typed fields plus a short text summary | The model reads the id out of structured content reliably; parsing prose is where ids get lost, and a UI can never render prose safely. |
| Annotations | none | `readOnlyHint` on reads, `destructiveHint: true` on delete | The host uses these to decide what to confirm. Without them, a delete can run with no warning — and a read-only tool gets needlessly gated. |
| Failure | `throw new Error("not found")` | `isError: true` with "No note with id X. Call list_notes to see the ids that exist." | An exception surfaces as an opaque client error the model can't act on. A recoverable error tells the model the next step, so it retries instead of giving up (book lesson 17.3). |
| State | `Map` in memory | Workers KV (`env.NOTES`) | Cloudflare runs many copies of the Worker; the next request may hit a different copy and not see the note (book lesson 17.4). KV is readable by every copy. |

## The one-line version

The bad version makes the model guess and the host guess; the good version makes the right call the easy call — and when a call goes wrong, the error itself tells the model how to recover.
