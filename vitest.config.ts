import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

export default defineConfig({
  resolve: {
    alias: [
      {
        find: "@scripts/",
        replacement: `${resolve(import.meta.dirname, "skills/last30days/scripts")}/`,
      },
      {
        find: "@framework/",
        replacement: `${resolve(import.meta.dirname, "skills/last30days/scripts/framework")}/`,
      },
      {
        find: "@providers/",
        replacement: `${resolve(import.meta.dirname, "skills/last30days/scripts/providers")}/`,
      },
      {
        find: "@utils/",
        replacement: `${resolve(import.meta.dirname, "skills/last30days/scripts/utils")}/`,
      },
    ],
  },
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: ["node_modules", "dist"],
    setupFiles: ["tests/setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json"],
      exclude: [
        "skills/last30days/scripts/**/types.ts",
        "skills/last30days/scripts/framework/agent.ts",
      ],
    },
  },
});
