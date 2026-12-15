// Step 03: the notes server now speaks all three MCP primitives.
//
//  - tools    — the model chooses: list_notes, get_note, create_note, delete_note
//  - resources — the app or user chooses: every note at note://{id}, listed
//                with resources/list and read with resources/read
//  - prompts  — the user chooses: summarize_notes, picked from a menu
//
// Design rules from step 2 still apply (tight schemas, structured content,
// annotations, recoverable errors). Notes stay in Workers KV: Cloudflare runs
// many copies of this Worker, and memory would lose them (book lesson 17.4).
import { createMcpHandler } from "agents/mcp/server";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { z } from "zod";

// One note as stored in KV (JSON under the key `note:<id>`).
type Note = {
  id: string;
  title: string;
  body: string;
  tags: string[];
  createdAt: string;
};

const KEY_PREFIX = "note:";

function noteKey(id: string): string {
  return `${KEY_PREFIX}${id}`;
}

async function readNote(id: string): Promise<Note | null> {
  const raw = await env.NOTES.get(noteKey(id));
  if (raw === null) return null;
  return JSON.parse(raw) as Note;
}

// KV lists keys in lexicographic order, not by creation date, so we read the
// values and sort them ourselves. That is fine at notes scale; a product with
// thousands of rows would keep a time-ordered index instead.
async function readAllNotes(): Promise<Note[]> {
  const notes: Note[] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = await env.NOTES.list({ prefix: KEY_PREFIX, limit: 100, cursor });
    const values = await Promise.all(
      page.keys.map((key) => readNote(key.name.slice(KEY_PREFIX.length)))
    );
    for (const note of values) if (note !== null) notes.push(note);
    if (page.list_complete) break;
    cursor = page.cursor;
  }
  return notes.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// A tool failure is a result the model reads, not an exception: the message
// says what happened and what to do next (book lesson 17.3).
function toolError(message: string) {
  return {
    content: [{ type: "text" as const, text: message }],
    isError: true as const,
  };
}

// note://{id} -> id. The URL parser puts the id in `host` for this scheme;
// decoding here keeps ids with spaces or slashes readable in the URI.
function noteIdFromUri(href: string): string {
  return decodeURIComponent(href.replace(/^note:\/\//, ""));
}

function noteUri(id: string): string {
  return `note://${id}`;
}

// The template covers every note without listing them all in the protocol:
// its list callback feeds resources/list, and resources/read matches any
// note:// URI against the template.
const notesResource = new ResourceTemplate("note://{id}", {
  list: async () => {
    const notes = await readAllNotes();
    return {
      resources: notes.map((note) => ({
        uri: noteUri(note.id),
        name: note.title,
        description: `Stockroom note: ${note.title}`,
        mimeType: "text/plain",
      })),
    };
  },
});

const mcpHandler = createMcpHandler(() => {
  const server = new McpServer({
    name: "learn-mcp-step-03",
    version: "1.0.0",
  });

  // list_notes: short summaries only, so a long list never fills the
  // model's context; get_note reads one note in full.
  server.registerTool(
    "list_notes",
    {
      description:
        "List the notes saved in this workspace, newest first. Returns short summaries (id, title, tags, created date) — use get_note to read one note's full text. Use when the user asks to see, show, list or find their notes.",
      inputSchema: z.object({
        limit: z
          .number()
          .int()
          .min(1)
          .max(50)
          .default(20)
          .describe("Maximum number of notes to return, 1-50. Defaults to 20."),
      }),
      outputSchema: z.object({
        notes: z.array(
          z.object({
            id: z.string().describe("Note id, for use with get_note or delete_note"),
            title: z.string(),
            tags: z.array(z.string()),
            createdAt: z.string().describe("ISO timestamp of when the note was created"),
          })
        ),
        count: z.number().describe("Number of notes returned"),
        hasMore: z.boolean().describe("True if more notes exist beyond this page"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async ({ limit }) => {
      const all = await readAllNotes();
      const notes = all.slice(0, limit).map((note) => ({
        id: note.id,
        title: note.title,
        tags: note.tags,
        createdAt: note.createdAt,
      }));
      const summary =
        notes.length === 0
          ? "No notes yet. Create one with create_note."
          : `Found ${notes.length} note(s):\n${notes
              .map((note) => `- ${note.id}: ${note.title}`)
              .join("\n")}`;
      return {
        content: [{ type: "text", text: summary }],
        structuredContent: { notes, count: notes.length, hasMore: all.length > limit },
      };
    }
  );

  // get_note: one id in, one note out. A missing id is an error result that
  // names the next step, so the model can recover instead of telling the
  // user the server is broken.
  server.registerTool(
    "get_note",
    {
      description:
        "Read the full text of one note by its id. Use when the user asks about the details or content of a specific note, or after list_notes when a note id is known.",
      inputSchema: z.object({
        id: z.string().min(1).max(128).describe("The note id returned by list_notes"),
      }),
      outputSchema: z.object({
        id: z.string(),
        title: z.string(),
        body: z.string(),
        tags: z.array(z.string()),
        createdAt: z.string(),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async ({ id }) => {
      const note = await readNote(id);
      if (note === null) {
        return toolError(`No note with id "${id}". Call list_notes to see the ids that exist.`);
      }
      return {
        content: [{ type: "text", text: `${note.title}\n\n${note.body}` }],
        structuredContent: note,
      };
    }
  );

  // create_note: writes one note, then tells listening clients the resource
  // list changed, so their note list refreshes without re-adding the
  // connector. notify is safe with no listener open (it is a no-op).
  server.registerTool(
    "create_note",
    {
      description:
        "Create a new note with a title and body. Use when the user wants to save, write down, remember or add a note.",
      inputSchema: z.object({
        title: z
          .string()
          .min(1)
          .max(120)
          .describe("Short title, e.g. 'Price list for Karachi Foods'"),
        body: z.string().min(1).max(5000).describe("The full text of the note"),
        tags: z
          .array(z.string().min(1).max(30))
          .max(10)
          .optional()
          .describe("Optional labels, up to 10, e.g. ['client', 'follow-up']"),
      }),
      outputSchema: z.object({
        id: z.string().describe("The new note's id, for use with get_note"),
        title: z.string(),
        tags: z.array(z.string()),
        createdAt: z.string(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ title, body, tags }) => {
      const note: Note = {
        id: crypto.randomUUID(),
        title,
        body,
        tags: tags ?? [],
        createdAt: new Date().toISOString(),
      };
      await env.NOTES.put(noteKey(note.id), JSON.stringify(note));
      mcpHandler.notify.resourcesChanged();
      return {
        content: [{ type: "text", text: `Created note ${note.id}: "${note.title}"` }],
        structuredContent: {
          id: note.id,
          title: note.title,
          tags: note.tags,
          createdAt: note.createdAt,
        },
      };
    }
  );

  // delete_note: destructive, so destructiveHint: true lets the host ask the
  // user before it runs. The list-changed notification follows the delete
  // for the same reason it follows a create.
  server.registerTool(
    "delete_note",
    {
      description:
        "Permanently delete one note by its id. Use only when the user explicitly asks to delete or remove a note.",
      inputSchema: z.object({
        id: z.string().min(1).max(128).describe("The note id to delete, from list_notes"),
      }),
      outputSchema: z.object({
        deleted: z.boolean(),
        id: z.string(),
        title: z.string().describe("Title of the note that was deleted"),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ id }) => {
      const note = await readNote(id);
      if (note === null) {
        return toolError(
          `No note with id "${id}" — nothing was deleted. Call list_notes to see the ids that exist.`
        );
      }
      await env.NOTES.delete(noteKey(id));
      mcpHandler.notify.resourcesChanged();
      return {
        content: [{ type: "text", text: `Deleted note ${note.id} ("${note.title}").` }],
        structuredContent: { deleted: true, id: note.id, title: note.title },
      };
    }
  );

  // Resources: the host or user decides which notes to attach — the model
  // does not read them on its own. Reading is side-effect free: no view
  // counters, no "mark as read" (a change of state belongs in a tool).
  server.registerResource(
    "note",
    notesResource,
    {
      title: "Stockroom note",
      description: "One saved note, read-only. The host or user chooses which notes to attach.",
      mimeType: "text/plain",
    },
    async (uri) => {
      const note = await readNote(noteIdFromUri(uri.href));
      if (note === null) {
        // A URI is an address, not a permission: a missing note and a note
        // the caller may not see answer the same way.
        throw new Error(`No note at ${uri.href}. Call list_notes to see the notes that exist.`);
      }
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "text/plain",
            text: `${note.title}\n\n${note.body}\n\nTags: ${note.tags.join(", ") || "none"}`,
          },
        ],
      };
    }
  );

  // One prompt, picked by a person (often from a slash menu). It returns
  // messages, not an answer: the template tells the model to use the tools
  // and attach resources, and the model does the work in the chat. Prompts
  // are rarely used today — step 10 ships reusable procedures as skills
  // instead, which the model loads when the task needs them.
  server.registerPrompt(
    "summarize_notes",
    {
      title: "Summarize my notes",
      description:
        "Prepare a summary of the saved notes, optionally limited to one tag. Pick this when you want a ready-made summary request.",
      argsSchema: z.object({
        tag: z
          .string()
          .min(1)
          .max(30)
          .optional()
          .describe("Optional tag to filter the notes by, e.g. 'client'"),
      }),
    },
    ({ tag }) => ({
      description: tag ? `Summary of the "${tag}" notes` : "Summary of all notes",
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: tag
              ? `Summarize my notes tagged "${tag}". Call list_notes to find them, read the full text of any note you need with get_note, and attach any note you quote as a resource (note://…). Give me the key points and any follow-up actions.`
              : `Summarize all my notes. Call list_notes to find them, read the full text of any note you need with get_note, and attach any note you quote as a resource (note://…). Give me the key points and any follow-up actions.`,
          },
        },
      ],
    })
  );

  return server;
});

export default {
  async fetch(request: Request, env: unknown, ctx: ExecutionContext): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/mcp") {
      return mcpHandler(request, env, ctx);
    }
    return new Response("Not found. This Stockroom MCP server serves /mcp.", {
      status: 404,
      headers: { "content-type": "text/plain" },
    });
  },
};
