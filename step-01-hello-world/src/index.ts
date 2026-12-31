import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

// Builds a fresh MCP server for every request. Nothing about a request is
// kept in module scope, so any copy of this Worker can answer any request.
function createServer(): McpServer {
	const server = new McpServer({
		name: "learn-mcp-step-01",
		version: "1.0.0",
	});

	server.registerTool(
		"greet",
		{
			title: "Greet",
			description:
				"Return a friendly greeting addressed to a named person. Use when the user wants a welcome, a hello, or a greeting for someone by name.",
			inputSchema: z.object({
				name: z
					.string()
					.min(1)
					.max(100)
					.describe("The name of the person to greet"),
			}),
			outputSchema: z.object({
				greeting: z.string().describe("The greeting text"),
			}),
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
			},
		},
		async ({ name }) => {
			const greeting = `Hello, ${name}! Welcome to Stockroom.`;
			return {
				content: [{ type: "text", text: greeting }],
				structuredContent: { greeting },
			};
		},
	);

	server.registerTool(
		"get_time",
		{
			title: "Get time",
			description:
				"Return the current date and time. Use for any question about what time it is now or today's date. Pass the caller's IANA time zone (for example Asia/Tashkent) when the user asks for their local time; omit it for UTC.",
			inputSchema: z.object({
				timezone: z
					.string()
					.min(1)
					.max(64)
					.optional()
					.describe(
						"An IANA time zone name such as Asia/Tashkent or America/Toronto. Defaults to UTC when omitted.",
					),
			}),
			outputSchema: z.object({
				iso: z.string().describe("The current moment in ISO 8601, UTC"),
				timezone: z.string().describe("The zone the formatted time is in"),
				formatted: z.string().describe("The current date and time, human readable"),
			}),
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
			},
		},
		async ({ timezone }) => {
			const zone = timezone ?? "UTC";
			const now = new Date();
			let formatted: string;
			try {
				// Throws a RangeError for an unknown zone, which we turn into a
				// recoverable tool error instead of an opaque crash.
				formatted = new Intl.DateTimeFormat("en-GB", {
					timeZone: zone,
					dateStyle: "full",
					timeStyle: "long",
				}).format(now);
			} catch {
				return {
					content: [
						{
							type: "text",
							text: `Unknown IANA time zone "${zone}". Use a name such as Asia/Tashkent, America/Toronto, or omit the timezone for UTC.`,
						},
					],
					isError: true,
				};
			}
			return {
				content: [{ type: "text", text: `${formatted} (${zone})` }],
				structuredContent: {
					iso: now.toISOString(),
					timezone: zone,
					formatted,
				},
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
