import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "learn-mcp-step-03",
    compatibilityDate: "2026-12-14",
    entrypoint,
    env: {
      // The notes live in Workers KV, not in the Worker's memory: Cloudflare
      // runs many copies of this Worker and any copy may answer the next call
      // (book lesson 17.4). Step 3 gets its own namespace so a later step
      // never breaks an earlier one that is still being graded.
      NOTES: bindings.kv({ id: "aa7be7c4445144fb8d2a17773158f85c" }),
    },
  },
});
