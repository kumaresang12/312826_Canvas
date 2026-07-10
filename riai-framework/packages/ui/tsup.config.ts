import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    styles: "src/styles/globals.css",
  },
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  sourcemap: true,
  // CSS is bundled separately and consumers import it explicitly.
  // ThemeProvider sets HTML attributes; CSS cascade handles the rest.
  injectStyle: false,
  external: ["react", "react-dom", "react/jsx-runtime"],
});
