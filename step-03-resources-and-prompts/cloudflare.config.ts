import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "learn-mcp-step-03",
		compatibilityDate: "2026-12-31",
		entrypoint,
		env: {
			// The notes store: every copy of the Worker reads the same
			// namespace, so a note saved by one copy is visible to the next.
			NOTES: bindings.kv({ id: "aa7be7c4445144fb8d2a17773158f85c" }),
		},
		observability: {
			enabled: true,
			logs: { enabled: true },
			traces: { enabled: true, headSamplingRate: 0.05 },
			issues: { enabled: true },
		},
	},
});
