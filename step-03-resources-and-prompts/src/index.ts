import { McpServer, ResourceTemplate } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { env } from "cloudflare:workers";
import { z } from "zod";

// Notes live in Workers KV under a "note:" prefix, never in this Worker's
// memory: Cloudflare runs many copies of a Worker and retires them without
// telling us, so a note written to one copy has to be readable by whichever
// copy answers the next request (book lesson 17.4).
const NOTE_PREFIX = "note:";

// One field, one limit, one place: a rep dictates a line or two after a
// call, so there is no title to fill in, and the 500-character cap exists
// only here — the type, the runtime check and the JSON Schema all come
// from this schema, so they cannot drift apart.
const noteText = z
	.string()
	.min(1)
	.max(500)
	.describe("The note's text: one or two short lines, at most 500 characters");

// The id shape is shared by get_note and delete_note, so the two tools can
// never disagree about what counts as an id.
const noteId = z
	.string()
	.regex(
		/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
		"That is not a note id. Ids come back from create_note and list_notes.",
	)
	.describe("A note id exactly as create_note or list_notes returned it");

interface Note {
	id: string;
	text: string;
	createdAt: string;
}

// The SDK already turns a thrown error into isError with its raw message,
// so nothing here crashes the transport. We catch anyway: a model can act
// on "check list_notes before retrying" but not on a workerd KV stack line.
function toolError(text: string): {
	content: [{ type: "text"; text: string }];
	isError: true;
} {
	return { content: [{ type: "text", text }], isError: true };
}

// The reason a note is unreadable, in one place: damaged bytes and a
// shape written by an older version of this code both stop here.
function damagedNoteError(id: string): Error {
	return new Error(
		`Note ${id} is stored in a format this server cannot read, so it may be damaged. Call list_notes to see the notes that are readable.`,
	);
}

async function readNote(id: string): Promise<Note | null> {
	let raw: string | null;
	try {
		raw = await env.NOTES.get(`${NOTE_PREFIX}${id}`);
	} catch {
		throw new Error(
			`Could not read note ${id}: the notes service did not answer. Try the call again.`,
		);
	}
	if (raw === null) return null;

	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		throw damagedNoteError(id);
	}

	// Valid JSON is not enough: KV keeps whatever older versions of this
	// code wrote, and a storage layer enforces no schema of its own. Check
	// the fields this server needs before anything reads them.
	const note = parsed as Partial<Note>;
	if (
		typeof note.id !== "string" ||
		typeof note.text !== "string" ||
		typeof note.createdAt !== "string"
	) {
		throw damagedNoteError(id);
	}
	return note as Note;
}

// list_notes shows a preview so one call stays small; get_note is the tool
// that returns a full text.
function preview(text: string): string {
	return text.length > 60 ? `${text.slice(0, 60)}…` : text;
}

async function listReadableNotes(): Promise<{ notes: Note[]; unreadable: number }> {
	// KV returns up to 1,000 keys per page; a rep writes about 30
	// notes a week, so one page holds a long while of them.
	const { keys } = await env.NOTES.list({ prefix: NOTE_PREFIX });

	// allSettled, not all: one damaged or unreadable note must not
	// take the whole list down with it.
	const settled = await Promise.allSettled(
		keys.map((key) => readNote(key.name.slice(NOTE_PREFIX.length))),
	);
	const notes = settled
		.filter(
			(entry): entry is PromiseFulfilledResult<Note> =>
				entry.status === "fulfilled" && entry.value !== null,
		)
		.map((entry) => entry.value)
		.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
	const unreadable = settled.filter((entry) => entry.status === "rejected").length;
	return { notes, unreadable };
}

// Builds a fresh MCP server for every request. Nothing about a request is
// kept in module scope, so any copy of this Worker can answer any request.
function createServer(): McpServer {
	const server = new McpServer({
		name: "learn-mcp-step-03",
		version: "1.0.0",
	});

	server.registerTool(
		"list_notes",
		{
			title: "List notes",
			description:
				"List my saved notes, newest first. Returns each note's id, a one-line preview of its text and when it was saved, plus a count of notes that could not be read. Use when the user wants to see, review or find their notes. For one note's full text, use get_note with an id from here; to save a note, use create_note.",
			inputSchema: z.object({}),
			outputSchema: z.object({
				notes: z.array(
					z.object({
						id: z.string().describe("The note's id, for get_note or delete_note"),
						preview: z.string().describe("The first 60 characters of the text"),
						createdAt: z.string().describe("When the note was saved, ISO 8601"),
					}),
				),
				count: z.number().int().describe("How many readable notes there are"),
				unreadable: z
					.number()
					.int()
					.describe("How many stored notes could not be read and were skipped"),
			}),
			// Hints for the host, not rules for the model: reading changes
			// nothing, so Claude may auto-approve and never needs a confirm.
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
			},
		},
		async () => {
			let notes: Note[];
			let unreadable: number;
			try {
				({ notes, unreadable } = await listReadableNotes());
			} catch {
				return toolError(
					"Could not load the list of notes: the notes service did not answer. Try the call again.",
				);
			}

			const structuredContent = {
				notes: notes.map((note) => ({
					id: note.id,
					preview: preview(note.text),
					createdAt: note.createdAt,
				})),
				count: notes.length,
				unreadable,
			};

			if (notes.length === 0 && unreadable === 0) {
				return {
					content: [
						{
							type: "text",
							text: "No notes yet. Use create_note to save the first one.",
						},
					],
					structuredContent,
				};
			}
			const skipped =
				unreadable > 0
					? `\n${unreadable} stored note(s) could not be read and were skipped.`
					: "";
			return {
				content: [
					{
						type: "text",
						text: `${notes.length} note(s):\n${notes
							.map((note) => `- ${note.id} (${note.createdAt}): ${preview(note.text)}`)
							.join("\n")}${skipped}`,
					},
				],
				structuredContent,
			};
		},
	);

	server.registerTool(
		"get_note",
		{
			title: "Get note",
			description:
				"Get one saved note by its id and return its full text with the time it was saved. Use when the user asks about a specific note or quotes part of one. To see which notes exist, call list_notes.",
			inputSchema: z.object({ id: noteId }),
			outputSchema: z.object({
				id: z.string().describe("The note's id"),
				text: z.string().describe("The note's full text"),
				createdAt: z.string().describe("When the note was saved, ISO 8601"),
			}),
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
			},
		},
		async ({ id }) => {
			let note: Note | null;
			try {
				note = await readNote(id);
			} catch (error) {
				return toolError(
					error instanceof Error ? error.message : `Could not read note ${id}.`,
				);
			}
			if (note === null) {
				return toolError(
					`No note with id ${id}. Call list_notes to see the ids you have.`,
				);
			}
			return {
				content: [
					{
						type: "text",
						text: `${note.text}\n\nSaved ${note.createdAt} as ${note.id}`,
					},
				],
				structuredContent: {
					id: note.id,
					text: note.text,
					createdAt: note.createdAt,
				},
			};
		},
	);

	server.registerTool(
		"create_note",
		{
			title: "Create note",
			description:
				"Remember something for the user by saving it as a new note: use when the user says remember, note this down, jot down, keep track of or save this for later, such as a call with a customer. Returns the id it was saved under, and always creates a new note rather than changing one that already exists.",
			inputSchema: z.object({ text: noteText }),
			outputSchema: z.object({
				id: z.string().describe("The id the note was saved under"),
				text: z.string().describe("The note's text as saved"),
				createdAt: z.string().describe("When the note was saved, ISO 8601"),
			}),
			// It writes, but it destroys nothing: every call mints a fresh
			// id, so a retry makes a second note rather than overwriting one.
			// That is exactly what idempotentHint: false tells the host.
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				idempotentHint: false,
			},
		},
		async ({ text }) => {
			// The id is minted here, once: the model only carries it back, so
			// it can never invent one or overwrite a note by guessing.
			const note: Note = {
				id: crypto.randomUUID(),
				text,
				createdAt: new Date().toISOString(),
			};
			try {
				await env.NOTES.put(`${NOTE_PREFIX}${note.id}`, JSON.stringify(note));
			} catch {
				// A failed write is ambiguous: it may or may not have landed.
				// Since a blind retry would save the note twice (this tool is
				// not idempotent), the message says to check first.
				return toolError(
					`Could not save the note: the notes service did not accept the write. It may or may not have been saved — call list_notes to check before saving it again, because saving again could store it twice.`,
				);
			}
			// Tell connected clients the resource list changed. This only reaches
			// clients with an open subscriptions/listen stream on this handler.
			try {
				await server.sendResourceListChanged();
			} catch {
				// Best-effort: the note is already saved.
			}
			return {
				content: [{ type: "text", text: `Saved note ${note.id}: ${note.text}` }],
				structuredContent: {
					id: note.id,
					text: note.text,
					createdAt: note.createdAt,
				},
			};
		},
	);

	server.registerTool(
		"delete_note",
		{
			title: "Delete note",
			description:
				"Permanently delete one saved note by its id and return the text that was removed. Use when the user wants a note removed for good: deleting cannot be undone. Call list_notes first to see the ids you have.",
			inputSchema: z.object({ id: noteId }),
			outputSchema: z.object({
				id: z.string().describe("The id of the note that was deleted"),
				text: z.string().describe("The text that was removed, for the record"),
				deleted: z.boolean().describe("Always true when this tool succeeds"),
			}),
			// The host shows a confirm for destructiveHint: true. Repeating
			// the call changes nothing — the note is already gone — so a
			// retry after a lost response is safe.
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				idempotentHint: true,
			},
		},
		async ({ id }) => {
			// Read before deleting: the confirmation echoes what was lost,
			// which is what a person needs in order to judge the delete.
			let note: Note | null;
			try {
				note = await readNote(id);
			} catch (error) {
				return toolError(
					error instanceof Error ? error.message : `Could not read note ${id}.`,
				);
			}
			if (note === null) {
				return toolError(
					`No note with id ${id}. Nothing was deleted. Call list_notes to see the ids you have.`,
				);
			}
			try {
				await env.NOTES.delete(`${NOTE_PREFIX}${id}`);
			} catch {
				// Same ambiguity as create: the delete may or may not have
				// happened, so point at the tool that can tell.
				return toolError(
					`Could not delete note ${id}: the notes service did not answer. It may or may not still be saved — call get_note to check before deleting again.`,
				);
			}
			// Tell connected clients the resource list changed (best-effort).
			try {
				await server.sendResourceListChanged();
			} catch {
				// Best-effort: the note is already deleted.
			}
			return {
				content: [{ type: "text", text: `Deleted note ${id}: ${note.text}` }],
				structuredContent: {
					id: note.id,
					text: note.text,
					deleted: true,
				},
			};
		},
	);

	// Resources are app/user-controlled: the person picks which note to attach.
	// Each note is exposed at a stable URI (note://{id}) so a client can browse
	// the list and read one note's full text without the model choosing a tool.
	server.registerResource(
		"note",
		new ResourceTemplate("note://{id}", {
			list: async () => {
				const { notes } = await listReadableNotes();
				return {
					resources: notes.map((note) => ({
						uri: `note://${note.id}`,
						name: `Note ${note.id.slice(0, 8)}`,
						description: `Saved ${note.createdAt}: ${preview(note.text)}`,
						mimeType: "text/plain",
					})),
				};
			},
		}),
		{
			title: "Note",
			description:
				"A saved note. Browse the list or open one note by its note://{id} URI.",
			mimeType: "text/plain",
		},
		async (uri, variables) => {
			const id = Array.isArray(variables.id) ? variables.id[0] : variables.id;
			if (typeof id !== "string") {
				throw new Error("A note id is required in the note://{id} URI.");
			}
			const note = await readNote(id);
			if (note === null) {
				throw new Error(`No note with id ${id}.`);
			}
			return {
				contents: [
					{
						uri: uri.href,
						name: `Note ${note.id.slice(0, 8)}`,
						mimeType: "text/plain",
						text: note.text,
					},
				],
			};
		},
	);

	// Prompts are user-controlled: a person picks this template from a menu.
	// It has no side effects; it only builds messages that tell the model what to do.
	server.registerPrompt(
		"summarize_notes",
		{
			title: "Summarize my notes",
			description:
				"Summarize saved notes. Optionally focus on notes related to a tag or keyword.",
			argsSchema: z.object({
				tag: z
					.string()
					.optional()
					.describe("Optional keyword or tag to focus the summary on"),
			}),
		},
		({ tag }) => {
			const focus = tag
				? `Focus on notes related to "${tag}". If a note does not relate to "${tag}", skip it.`
				: "Cover all notes.";
			return {
				messages: [
					{
						role: "user",
						content: {
							type: "text",
							text:
								`Summarize my saved notes.\n\n${focus}\n\n` +
								"Use the list_notes tool to see what notes exist, then use get_note (or read note://{id} resources) to read the full text you need. " +
								"Return a short summary grouped by theme, and mention which note ids you used.",
						},
					},
				],
			};
		},
	);

	return server;
}

// The handler is created once, at module level: it holds no request data,
// only the factory that builds a new server per request.
const handler = createMcpHandler(createServer);

export default {
	fetch(request, env, ctx): Promise<Response> {
		return handler(request, env, ctx);
	},
} satisfies ExportedHandler;
