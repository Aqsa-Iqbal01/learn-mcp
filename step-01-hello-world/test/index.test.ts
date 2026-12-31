import { exports } from "cloudflare:workers";
import { expect, it } from "vite-plus/test";

// 20 different callers, all greeting at the same time.
const names = Array.from({ length: 20 }, (_, i) => `caller-${i + 1}`);

interface ToolCallResult {
	result?: {
		content: Array<{ type: string; text: string }>;
		structuredContent?: { greeting: string };
	};
	error?: { message: string };
}

// Sends one tools/call as raw JSON-RPC and reads the answer. The spec makes
// the client accept both JSON and SSE; the server answers with an SSE frame
// that stays open for keep-alive, so we read one complete frame and close it.
async function callGreet(name: string): Promise<ToolCallResult> {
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
			params: { name: "greet", arguments: { name } },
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
		: JSON.parse(buffer.split("\n").find((line) => line.startsWith("data: "))!.slice(6));
	return payload as ToolCallResult;
}

it("answers 20 concurrent greet calls, each with its own name", async () => {
	const results = await Promise.all(names.map(callGreet));

	results.forEach((result, i) => {
		const ownName = names[i];
		const expected = `Hello, ${ownName}! Welcome to Stockroom.`;
		// Each caller must get exactly its own greeting back: a shared
		// server object would bleed one call's name into another's reply.
		expect(result.error).toBeUndefined();
		expect(result.result?.structuredContent?.greeting).toBe(expected);
		expect(result.result?.content[0]?.text).toBe(expected);
	});
});
