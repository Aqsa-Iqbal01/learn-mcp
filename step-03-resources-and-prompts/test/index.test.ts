import { env, exports } from "cloudflare:workers";
import { expect, it } from "vite-plus/test";

interface ToolCallResult {
	result?: {
		content: Array<{ type: string; text: string }>;
		structuredContent?: unknown;
		isError?: boolean;
	};
	error?: { message: string };
}

// Sends one tools/call as raw JSON-RPC and reads the answer. The spec makes
// the client accept both JSON and SSE; the server answers with an SSE frame
// that stays open for keep-alive, so we read one complete frame and close it.
async function callTool(
	name: string,
	args: Record<string, unknown>,
): Promise<ToolCallResult> {
	const response = await exports.default.fetch("https://example.com/mcp", {
		method: "POST",
		headers: {
			"content-type": "application/json",
			accept: "application/json, text/event-stream",
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id: 1,
			method: "tools/call",
			params: { name, arguments: args },
		}),
	});
	const reader = response.body!.getReader();
	const decoder = new TextDecoder();
	let buffer = "";
	// An SSE frame ends with a blank line; everything we need is in it.
	while (!buffer.includes("\n\n")) {
		const { done, value } = await reader.read();
		if (done) break;
		buffer += decoder.decode(value, { stream: true });
	}
	await reader.cancel(); // close the keep-alive stream, we have our answer

	const payload = buffer.startsWith("{")
		? JSON.parse(buffer) // plain JSON reply
		: JSON.parse(
				buffer.split("\n").find((line) => line.startsWith("data: "))!.slice(6),
			);
	return payload as ToolCallResult;
}

// 10 notes created at the same time. Each caller must get its own id back
// and its own text stored: a shared server object would bleed one call's
// text into another call's note.
it("keeps 10 concurrent create_note calls apart", async () => {
	const texts = Array.from(
		{ length: 10 },
		(_, i) => `concurrent-note-${i + 1} called Ali at Karachi Foods`,
	);

	const created = await Promise.all(
		texts.map((text) => callTool("create_note", { text })),
	);

	const ids = created.map((result, i) => {
		expect(result.error).toBeUndefined();
		const match = result.result?.content[0]?.text.match(
			/Saved note ([0-9a-f-]{36}):/,
		);
		expect(match, `answer ${i} should contain a note id`).toBeTruthy();
		return match![1];
	});
	// Distinct ids: a retried or concurrent call must not overwrite another.
	expect(new Set(ids).size).toBe(texts.length);

	// Each note reads back with its own text, not a neighbour's.
	for (let i = 0; i < ids.length; i++) {
		const read = await callTool("get_note", { id: ids[i] });
		expect(read.error).toBeUndefined();
		expect(read.result?.content[0]?.text).toContain(texts[i]);
	}

	// The list shows all of them, then clean up so the namespace stays small.
	const listed = await callTool("list_notes", {});
	for (const id of ids) {
		expect(listed.result?.content[0]?.text).toContain(id);
	}
	await Promise.all(ids.map((id) => callTool("delete_note", { id })));
});

// A note that was never saved: the tool must answer with a recoverable
// error the model can act on, not throw and break the transport.
it("answers an unknown note id with a recoverable error", async () => {	const missing = "00000000-0000-4000-8000-000000000000";

	const read = await callTool("get_note", { id: missing });

	expect(read.error).toBeUndefined(); // the call itself succeeded
	expect(read.result?.isError).toBe(true);
	expect(read.result?.content[0]?.text).toContain("list_notes"); // the next step
});

// The schema is the single place the 500-character limit lives, so an
// over-long note is refused before it reaches KV.
it("refuses a note longer than 500 characters", async () => {
	const tooLong = "x".repeat(501);

	const created = await callTool("create_note", { text: tooLong });

	expect(created.error).toBeUndefined();
	expect(created.result?.isError).toBe(true);
});

// Text is for people, structuredContent for programs: a widget reading
// list_notes must get { id, preview, createdAt }, not a formatted string
// it would have to parse.
it("returns structured content beside the text summary", async () => {
	const created = await callTool("create_note", {
		text: "structured-output-check called Karachi Foods",
	});
	const id = created.result?.content[0]?.text.match(
		/Saved note ([0-9a-f-]{36}):/,
	)![1];

	const listed = await callTool("list_notes", {});
	const structured = (
		listed.result as
			| { structuredContent?: { notes?: Array<{ id: string; preview: string }> } }
			| undefined
	)?.structuredContent;
	expect(structured).toBeTruthy();
	const entry = structured?.notes?.find((note) => note.id === id);
	expect(entry).toBeTruthy();
	expect(entry?.preview).toContain("structured-output-check");

	await callTool("delete_note", { id });
});

// One damaged value in KV must not take the whole list down: the handler
// reads with allSettled, counts the failures and still returns the rest.
it("lists the readable notes when one stored note is corrupt", async () => {
	// Plant a value that is not valid JSON, under a key the tools will read.
	const corruptId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
	await env.NOTES.put(`note:${corruptId}`, "{not json at all");

	const listed = await callTool("list_notes", {});

	expect(listed.error).toBeUndefined();
	expect(listed.result?.isError).toBeUndefined(); // the list still succeeds
	const structured = (
		listed.result as
			| {
					structuredContent?: {
						notes?: Array<{ id: string }>;
						count?: number;
						unreadable?: number;
					};
			  }
			| undefined
	)?.structuredContent;
	expect(structured?.unreadable).toBeGreaterThanOrEqual(1);
	expect(structured?.notes?.some((note) => note.id === corruptId)).toBe(false);
	expect(listed.result?.content[0]?.text).toContain("could not be read");

	// The corrupt note names its own way forward when read directly.
	const read = await callTool("get_note", { id: corruptId });
	expect(read.result?.isError).toBe(true);
	expect(read.result?.content[0]?.text).toContain("list_notes");

	await env.NOTES.delete(`note:${corruptId}`);
});

// Valid JSON in the wrong shape is the failure real storage produces:
// KV keeps notes written by an older version of the code, and a parse
// succeeds while the fields the server reads are simply absent. The old
// code crashed on note.text.length; the list must skip these instead.
it("skips a note stored in an older shape without text", async () => {
	const legacyId = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";
	await env.NOTES.put(
		`note:${legacyId}`,
		JSON.stringify({
			id: legacyId,
			title: "Karachi Foods",
			body: "Ali wants a price list on Friday",
			tags: ["client"],
			createdAt: "2026-12-15T11:10:24.349Z",
		}),
	);

	const listed = await callTool("list_notes", {});

	expect(listed.error).toBeUndefined();
	expect(listed.result?.isError).toBeUndefined(); // the list still succeeds
	const structured = (
		listed.result as
			| {
					structuredContent?: {
						notes?: Array<{ id: string }>;
						unreadable?: number;
					};
			  }
			| undefined
	)?.structuredContent;
	expect(structured?.unreadable).toBeGreaterThanOrEqual(1);
	expect(structured?.notes?.some((note) => note.id === legacyId)).toBe(false);
	expect(listed.result?.content[0]?.text).toContain("could not be read");

	// Reading it directly names the problem instead of throwing TypeError.
	const read = await callTool("get_note", { id: legacyId });
	expect(read.result?.isError).toBe(true);
	expect(read.result?.content[0]?.text).toContain("list_notes");

	await env.NOTES.delete(`note:${legacyId}`);
});
