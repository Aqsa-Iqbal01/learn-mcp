import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
	plugins: [cloudflareTest({ config: true })],
	// The concurrency test holds 20 SSE streams open, which takes longer
	// than the 5s default on slower machines.
	test: { testTimeout: 60_000 },
});
