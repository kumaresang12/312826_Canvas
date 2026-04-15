import { resolve } from "path";
import { fileURLToPath } from "url";

import { defineConfig } from "vitest/config";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
    },
  },
  test: {
    passWithNoTests: true,
    globals: true,
    environment: "jsdom",
  },
});
