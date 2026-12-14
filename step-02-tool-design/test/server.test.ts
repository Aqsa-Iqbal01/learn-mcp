import { describe, it, expect } from "vitest";
import worker from "../src/index";

type RpcResponse = {
  result?: {
    structuredContent?: Record<string, unknown>;
    content?: Array<{ type: string; text?: string }>;
    tools?: Array<{
      name: string;
      description?: string;
      annotations?: Record<string, unknown>;
    }>;
    isError?: boolean;
  };
  error?: { message: string };
};

// The Streamable HTTP transport answers with a JSON body or a server-sent
// event stream, depending on the client's Accept header. Parse either shape
// the way a real MCP client would.
async function readRpcBody(response: Response): Promise<RpcResponse> {
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("text/event-stream")) {
    const text = await response.text();
    const dataLine = text.split(/\r?\n/).find((line) => line.startsWith("data:"));
    if (dataLine === undefined) throw new Error(`SSE response had no data line: ${text}`);
    return JSON.parse(dataLine.slice("data:".length).trim()) as RpcResponse;
  }
  return (await response.json()) as RpcResponse;
}

async function rpc(method: string, params?: Record<string, unknown>): Promise<RpcResponse> {
  const request = new Request("https://example.com/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: "test", method, params }),
  });
  const response = await worker.fetch(request, {} as never, {} as ExecutionContext);
  expect(response.status).toBe(200);
  return readRpcBody(response);
}

describe("step-02 notes tools", () => {
  it("lists nothing helpful before any note exists", async () => {
    const body = await rpc("tools/call", { name: "list_notes", arguments: {} });
    const text = body.result?.content?.[0]?.text ?? "";
    expect(text).toContain("No notes yet");
    expect(body.result?.structuredContent?.count).toBe(0);
  });

  it("creates a note and reads it back in full", async () => {
    const created = await rpc("tools/call", {
      name: "create_note",
      arguments: {
        title: "Price list for Karachi Foods",
        body: "Ali wants the price list on Friday.",
        tags: ["client", "follow-up"],
      },
    });
    const id = created.result?.structuredContent?.id as string;
    expect(id).toBeTruthy();

    const read = await rpc("tools/call", { name: "get_note", arguments: { id } });
    expect(read.result?.structuredContent?.title).toBe("Price list for Karachi Foods");
    expect(read.result?.structuredContent?.body).toContain("Friday");
    expect(read.result?.structuredContent?.tags).toEqual(["client", "follow-up"]);
  });

  it("keeps 20 concurrent creates apart (no shared server state)", async () => {
    const titles = Array.from({ length: 20 }, (_, i) => `Concurrent note ${i}`);
    const results = await Promise.all(
      titles.map((title) =>
        rpc("tools/call", { name: "create_note", arguments: { title, body: `body ${title}` } })
      )
    );
    const ids = results.map((r) => r.result?.structuredContent?.id as string);
    expect(ids).toHaveLength(20);
    expect(new Set(ids).size).toBe(20);

    const listed = await rpc("tools/call", { name: "list_notes", arguments: { limit: 50 } });
    const notes = listed.result?.structuredContent?.notes as Array<{ title: string }>;
    const found = notes.filter((note) => titles.includes(note.title));
    expect(found).toHaveLength(20);
  });

  it("answers a missing id with a recoverable error, not a crash", async () => {
    const body = await rpc("tools/call", {
      name: "get_note",
      arguments: { id: "no-such-note" },
    });
    expect(body.result?.isError).toBe(true);
    expect(body.result?.content?.[0]?.text).toContain("list_notes");
    expect(body.error).toBeUndefined();
  });

  it("deletes a note, then reports the second delete as a no-op error", async () => {
    const created = await rpc("tools/call", {
      name: "create_note",
      arguments: { title: "Temporary", body: "to be deleted" },
    });
    const id = created.result?.structuredContent?.id as string;

    const deleted = await rpc("tools/call", { name: "delete_note", arguments: { id } });
    expect(deleted.result?.structuredContent?.deleted).toBe(true);

    const again = await rpc("tools/call", { name: "delete_note", arguments: { id } });
    expect(again.result?.isError).toBe(true);
    expect(again.result?.content?.[0]?.text).toContain("nothing was deleted");
  });

  it("announces read-only and destructive tools to the host", async () => {
    const body = await rpc("tools/list");
    const tools = body.result?.tools ?? [];
    const byName = new Map(tools.map((tool) => [tool.name, tool]));

    expect([...byName.keys()].sort()).toEqual([
      "create_note",
      "delete_note",
      "get_note",
      "list_notes",
    ]);
    expect(byName.get("list_notes")?.annotations?.readOnlyHint).toBe(true);
    expect(byName.get("delete_note")?.annotations?.destructiveHint).toBe(true);
    expect(byName.get("create_note")?.annotations?.destructiveHint).toBe(false);
  });
});
