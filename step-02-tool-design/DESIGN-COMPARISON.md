# Bad design vs. good design: one tool, two outcomes

Both files register a "save a note" tool. `src/bad-tool-design.ts` is the
specimen (nothing imports it, so it never ships); `src/index.ts` has the
real `create_note`. The question is simple: which one gets called correctly
more often, and why?

## The two registrations

| | Bad: `handle` | Good: `create_note` |
| --- | --- | --- |
| Name | `handle` | `create_note` |
| Description | none | "Remember something for the user by saving it as a new note: use when the user says remember, note this down, jot down…" |
| Input schema | `{ input: any }` | `{ text: string }`, 1–500 characters, with a JSON Schema description |
| Output | a bare text string | `structuredContent` + `outputSchema` |
| Annotations | none | `readOnlyHint: false`, `destructiveHint: false`, `idempotentHint: false` |

## What happens when a rep says "remember that Karachi Foods pays net-30"

**1. Tool selection.** claude.ai searches a connector's tools on demand,
matching the user's words against each tool's name and description, and
shows the model only the matches. "remember … pays net-30" matches
`create_note` (name: *create*; description: *remember something*). It does
not match `handle` — the word "handle" appears in no request anyone makes.
The bad tool is not merely chosen late; it is often never loaded at all.

**2. Argument shape.** Once chosen, `create_note`'s schema says the payload
is `text`, a string of at most 500 characters, and the model fills it in
from the sentence. `handle`'s `input: any` says nothing: the model must guess
whether to pass the raw sentence, a JSON object, or a note structure. Guess
wrong and the tool still "succeeds" — `String(input)` on an object gives
`[object Object]`, and nobody finds out until a human reads the garbage.

**3. Failure quality.** With a tight schema, a 600-character note is refused
before it reaches KV, with a message naming the limit — the model shortens
and retries. With `any`, nothing is refused up front; failures surface
later, as opaque run-time errors the model has no rule for.

**4. What the host can promise.** `create_note`'s annotations tell the host
it writes but destroys nothing and must not be auto-retried. `handle` says
nothing, so the host treats it as unknown: worst case no confirmation when
one is needed, worst case a needless confirmation when none is.

## Why the ranking holds

The learner's ordering, argued back:

1. **No description costs the most.** It removes the only text the model
   matches the user's words against. A vague name can be rescued by a good
   description; a loose schema produces input errors the model can read and
   correct. With no description the model is guessing before it has even
   chosen the tool — and on claude.ai's on-demand loading, a vague name
   *plus* no description means the tool is never loaded, so nothing can
   rescue it.
2. **Vague name is second.** Outside the on-demand loading path it is
   survivable: a good description names the tool's job in words that do
   match. Inside that path it is close to first, because the name is half
   of what the search matches on.
3. **Loose schema is third — but not free.** It fails late instead of
   early, and its failures don't teach the model what was expected. It
   costs retries and garbage data, not tool selection.

## The one-line version

Descriptions and names are what the model *reads*; schemas are what the
model *obeys*; annotations are what the host *promises*. The bad tool
provides none of the three.
