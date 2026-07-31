import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["skills/last30days/scripts/**/*.test.ts", "skills/last30days/tests/**/*.test.ts"],
    exclude: ["node_modules", "dist"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json"],
      exclude: ["skills/last30days/scripts/**/types.ts", "skills/last30days/scripts/framework/agent.ts"],
    },
  },
});
