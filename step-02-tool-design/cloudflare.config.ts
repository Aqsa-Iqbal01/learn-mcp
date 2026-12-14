import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "learn-mcp-step-02",
    compatibilityDate: "2026-12-14",
    entrypoint,
    env: {
      // The notes live in Workers KV, not in the Worker's memory: Cloudflare
      // runs many copies of this Worker and any copy may answer the next call
      // (book lesson 17.4). The namespace was created with
      // `cf kv namespaces create --title learn-mcp-step-02-notes`.
      NOTES: bindings.kv({ id: "5dc68f3bd48348c29d1d7cea8ca7d1c0" }),
    },
  },
});
