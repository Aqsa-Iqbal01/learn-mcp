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
    resources?: Array<{ uri: string; name?: string; mimeType?: string }>;
    resourceTemplates?: Array<{ uriTemplate: string; name?: string }>;
    contents?: Array<{ uri: string; mimeType?: string; text?: string }>;
    messages?: Array<{ role: string; content: { type: string; text?: string } }>;
    description?: string;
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

describe("step-03 resources and prompts", () => {
  it("lists resources and resource templates", async () => {
    // Create a note so there is something to list in resources/list
    await rpc("tools/call", {
      name: "create_note",
      arguments: { title: "Test Resource Note", body: "Resource body text" },
    });

    const list = await rpc("resources/list");
    const resources = list.result?.resources ?? [];
    expect(resources.length).toBeGreaterThan(0);
    expect(resources.some((r) => r.uri.startsWith("note://"))).toBe(true);

    const templates = await rpc("resources/templates/list");
    const tList = templates.result?.resourceTemplates ?? [];
    expect(tList.some((t) => t.uriTemplate === "note://{id}")).toBe(true);
  });

  it("reads a note via resources/read", async () => {
    const created = await rpc("tools/call", {
      name: "create_note",
      arguments: { title: "Readable Note", body: "Full text content", tags: ["demo"] },
    });
    const id = created.result?.structuredContent?.id as string;

    const read = await rpc("resources/read", { uri: `note://${id}` });
    const text = read.result?.contents?.[0]?.text ?? "";
    expect(text).toContain("Readable Note");
    expect(text).toContain("Full text content");
    expect(text).toContain("demo");
  });

  it("gets the summarize_notes prompt with and without arguments", async () => {
    const promptWithoutTag = await rpc("prompts/get", {
      name: "summarize_notes",
      arguments: {},
    });
    expect(promptWithoutTag.result?.messages?.length).toBe(1);
    expect(promptWithoutTag.result?.messages?.[0]?.content?.text).toContain("Summarize all my notes");

    const promptWithTag = await rpc("prompts/get", {
      name: "summarize_notes",
      arguments: { tag: "client" },
    });
    expect(promptWithTag.result?.messages?.[0]?.content?.text).toContain('tagged "client"');
  });

  it("keeps tools working alongside resources", async () => {
    const listed = await rpc("tools/call", { name: "list_notes", arguments: {} });
    expect(listed.result?.structuredContent?.count).toBeDefined();
  });
});
