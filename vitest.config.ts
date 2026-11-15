import { defineConfig } from "vitest/config";

// Unit tests cover the logic that does not need a GPU or a headset.
// Kept apart from vite.config.ts so the dev-server plugins are not loaded.
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "server/**/*.test.ts", "scripts/**/*.test.mjs"],
  },
});
