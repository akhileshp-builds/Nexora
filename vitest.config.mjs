import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
const local = (path) => fileURLToPath(new URL(path, import.meta.url));
export default defineConfig({
  resolve: { alias: { "@": local("./src"), "server-only": local("./tests/server-only.js") } },
  test: { environment: "node", restoreMocks: true, unstubEnvs: true },
});
