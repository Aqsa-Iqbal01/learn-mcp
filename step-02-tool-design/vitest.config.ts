import { defineConfig } from "vitest/config";
import { cloudflareTest } from "@cloudflare/vitest-plugin";

// Tests run inside the Workers runtime (workerd), the same runtime the server
// deploys to, reading bindings from cloudflare.config.ts — so a passing test
// means the server works on Cloudflare.
export default defineConfig({
  plugins: [cloudflareTest({ config: true })],
});
