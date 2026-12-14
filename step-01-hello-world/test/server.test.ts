import { describe, it, expect } from "vitest";
import worker from "../src/index";

type RpcBody = {
  result?: { structuredContent?: { greeting?: string } };
};

// The Streamable HTTP transport answers with a JSON body or a server-sent
// event stream, depending on the client's Accept header. Parse either shape
// the way a real MCP client would.
async function readRpcBody(response: Response): Promise<RpcBody> {
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("text/event-stream")) {
    const text = await response.text();
    const dataLine = text.split(/\r?\n/).find((line) => line.startsWith("data:"));
    if (dataLine === undefined) throw new Error(`SSE response had no data line: ${text}`);
    return JSON.parse(dataLine.slice("data:".length).trim()) as RpcBody;
  }
  return (await response.json()) as RpcBody;
}

// The step asks for proof that the server keeps no state between requests:
// 20 concurrent tools/call requests with different names, each checked for
// its own name. If the McpServer were created once at module level, these
// calls could share request state and mix the greetings up.
describe("stateless server under concurrency", () => {
  it("answers 20 concurrent greet calls with each caller's own name", async () => {
    // Zero-padded so no name is a substring of another (User-01 vs User-10).
    const names = Array.from({ length: 20 }, (_, i) => `User-${String(i + 1).padStart(2, "0")}`);

    const bodies = await Promise.all(
      names.map(async (name) => {
        const request = new Request("https://example.com/mcp", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            // The Streamable HTTP transport requires a client to accept both
            // JSON and server-sent events (MCP spec 2026-07-28).
            accept: "application/json, text/event-stream",
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: name,
            method: "tools/call",
            params: { name: "greet", arguments: { name } },
          }),
        });
        const response = await worker.fetch(request, {}, {} as ExecutionContext);
        expect(response.status).toBe(200);
        return readRpcBody(response);
      })
    );

    bodies.forEach((body, i) => {
      const greeting = body.result?.structuredContent?.greeting;
      expect(greeting).toBeDefined();
      // Each reply must greet exactly the name its own request sent.
      expect(greeting).toContain(names[i]);
      for (const other of names) {
        if (other !== names[i]) expect(greeting).not.toContain(other);
      }
    });
  });

  it("serves the MCP endpoint and 404s anything else", async () => {
    const notFound = await worker.fetch(
      new Request("https://example.com/anything-else"),
      {},
      {} as ExecutionContext
    );
    expect(notFound.status).toBe(404);
  });
});
