// The stateless MCP handler comes from Cloudflare's `agents` SDK (agents/mcp/server).
// The handler is created once at module level; its factory builds a fresh
// McpServer for every request, so nothing about a request can leak between
// concurrent users (book lesson 17.4).
import { createMcpHandler } from "agents/mcp/server";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

const mcpHandler = createMcpHandler(() => {
  const server = new McpServer({
    name: "learn-mcp-step-01",
    version: "1.0.0",
  });

  // greet: a friendly greeting for a named person. Read-only, so the model
  // can call it freely.
  server.registerTool(
    "greet",
    {
      description:
        "Greet a user by name with a friendly message. Use this when the user asks to be greeted or says hello.",
      inputSchema: z.object({
        name: z.string().min(1).max(200).describe("The name of the person to greet"),
      }),
      outputSchema: z.object({
        greeting: z.string().describe("The greeting message that was sent"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ name }) => {
      const greeting = `Hello, ${name}! Welcome to Stockroom's remote MCP server.`;
      return {
        content: [{ type: "text", text: greeting }],
        structuredContent: { greeting },
      };
    }
  );

  // get_time: the current time, optionally in an IANA timezone. Read-only.
  server.registerTool(
    "get_time",
    {
      description:
        "Get the current date and time, optionally for an IANA timezone such as Asia/Karachi. Use this for any question about what time or date it is.",
      inputSchema: z.object({
        timezone: z
          .string()
          .max(64)
          .optional()
          .describe("Optional IANA timezone, e.g. Asia/Karachi or America/New_York. Defaults to UTC."),
      }),
      outputSchema: z.object({
        time: z.string().describe("The current time, formatted for the requested timezone"),
        timezone: z.string().describe("The timezone the time is reported in"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ timezone }) => {
      const zone = timezone ?? "UTC";
      let time: string;
      try {
        time = new Date().toLocaleString("en-US", { timeZone: zone });
      } catch {
        // An invalid timezone should not crash the tool: fall back to UTC
        // and say so, so the model can correct its input.
        time = `${new Date().toISOString()} (invalid timezone "${zone}", showing UTC)`;
      }
      return {
        content: [{ type: "text", text: `Current time in ${zone}: ${time}` }],
        structuredContent: { time, timezone: zone },
      };
    }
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
