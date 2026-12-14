// Step 02: the same four notes tools, deliberately badly designed.
//
// This file is never deployed. It exists so a reader can compare it with
// src/index.ts side by side and see what each design rule prevents:
//
//  bad rule                         what goes wrong
//  -------------------------------- ------------------------------------------
//  vague names (d1, d2, d3)         the model picks by name, so it calls the
//                                   wrong one (book lesson 17.2)
//  description: "manages data"      the model cannot tell the four apart
//  loose inputs (anything)          a missing title reaches the handler, and
//                                   the model only finds out after the call
//  text-only output                 the model must parse prose to get an id
//  no annotations                   the host cannot tell a read from a delete
//  thrown exceptions                the client sees an opaque failure instead
//                                   of a message it can act on (17.3)
//
// The good version fixes every row of that table. Read them in order.

import { createMcpHandler } from "agents/mcp/server";
import { McpServer } from "@modelcontextprotocol/server";

const notes = new Map<string, { title: string; body: string }>();

const mcpHandler = createMcpHandler(() => {
  const server = new McpServer({ name: "step-02-bad-tools", version: "1.0.0" });

  // BAD: the name says nothing, the description says less, and the input is
  // an unvalidated object — the model can send anything.
  server.registerTool(
    "d1",
    {
      description: "Manages data.",
      inputSchema: {},
    },
    async (args) => {
      // BAD: state in memory, so every Cloudflare copy has its own notes and
      // the next request may hit a different copy (book lesson 17.4).
      const id = String(Math.random());
      notes.set(id, args as unknown as { title: string; body: string });
      // BAD: prose only — the model has to parse the id out of a sentence,
      // and a throw here would surface as an opaque client error.
      return { content: [{ type: "text", text: `done, id is ${id}` }] };
    }
  );

  server.registerTool(
    "d2",
    {
      description: "Manages data.",
      inputSchema: {},
    },
    async (args) => {
      const { id } = args as unknown as { id: string };
      // BAD: no "not found" message, no hint of what to do next.
      const note = notes.get(id);
      if (!note) throw new Error("not found");
      return { content: [{ type: "text", text: note.body }] };
    }
  );

  server.registerTool(
    "d3",
    {
      description: "Manages data.",
      inputSchema: {},
    },
    async (args) => {
      // BAD: a destructive tool with no annotations, so the host has no way
      // to know it should confirm with the user first.
      notes.delete((args as unknown as { id: string }).id);
      return { content: [{ type: "text", text: "ok" }] };
    }
  );

  return server;
});

export default {
  async fetch(request: Request, env: unknown, ctx: ExecutionContext): Promise<Response> {
    return mcpHandler(request, env, ctx);
  },
};
