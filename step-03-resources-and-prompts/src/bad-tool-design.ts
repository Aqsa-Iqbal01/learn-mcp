import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

// A specimen, not a product: this file exists only so DESIGN-COMPARISON.md
// can point at something real. Nothing in index.ts imports it, so it never
// reaches a deployment — the same way a rejected draft never ships.

// The three classic mistakes, all in one registration:
//
// 1. Vague name. "handle" says nothing about what happens, so a search for
//    "note", "save" or "delete" never matches it.
// 2. No description. On claude.ai a connector's tools are loaded on demand
//    by matching the user's words against name and description; with neither,
//    the model is guessing from the name alone.
// 3. Loose schema. z.any() accepts every value, so nothing tells the model
//    what a note even is — and every bad input fails at run time instead of
//    being refused up front with a message that says what was expected.
export function registerBadTool(server: McpServer): void {
	server.registerTool(
		"handle",
		{
			inputSchema: z.object({ input: z.any() }),
		},
		async ({ input }) => {
			return {
				content: [{ type: "text", text: String(input) }],
			};
		},
	);
}
