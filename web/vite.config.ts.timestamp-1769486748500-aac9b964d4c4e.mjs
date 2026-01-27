// vite.config.ts
import { resolve } from "path";
import { fileURLToPath } from "url";
import react from "file:///C:/Users/pooja.b.manjunath/Reinvention-ai-react-web/312826_Reinvention.AI/node_modules/.pnpm/@vitejs+plugin-react@4.7.0_vite@5.4.21_@types+node@22.19.3_sass@1.97.2_/node_modules/@vitejs/plugin-react/dist/index.js";
import autoprefixer from "file:///C:/Users/pooja.b.manjunath/Reinvention-ai-react-web/312826_Reinvention.AI/node_modules/.pnpm/autoprefixer@10.4.23_postcss@8.5.6/node_modules/autoprefixer/lib/autoprefixer.js";
import tailwindcss from "file:///C:/Users/pooja.b.manjunath/Reinvention-ai-react-web/312826_Reinvention.AI/node_modules/.pnpm/tailwindcss@3.4.19_yaml@2.8.2/node_modules/tailwindcss/lib/index.js";
import { defineConfig } from "file:///C:/Users/pooja.b.manjunath/Reinvention-ai-react-web/312826_Reinvention.AI/node_modules/.pnpm/vite@5.4.21_@types+node@22.19.3_sass@1.97.2/node_modules/vite/dist/node/index.js";
var __vite_injected_original_import_meta_url = "file:///C:/Users/pooja.b.manjunath/Reinvention-ai-react-web/312826_Reinvention.AI/packages/canvas/web/vite.config.ts";
var __dirname = fileURLToPath(new URL(".", __vite_injected_original_import_meta_url));
var vite_config_default = defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
      // Use source files directly for canvas-core during development
      "@reinvention-ai/canvas-core": resolve(__dirname, "../library/index.ts"),
      // Resolve CSS imports from canvas-core
      "@reinvention-ai/canvas-core/styles": resolve(__dirname, "../library/styles/index.css")
    },
    dedupe: ["react", "react-dom"]
  },
  optimizeDeps: {
    exclude: ["@reinvention-ai/canvas-core"]
  },
  server: {
    port: 3e3,
    open: true
  },
  build: {
    outDir: "dist",
    sourcemap: true,
    commonjsOptions: {
      include: [/canvas-core/, /node_modules/]
    }
  },
  css: {
    postcss: {
      plugins: [tailwindcss, autoprefixer]
    },
    preprocessorOptions: {
      scss: {
        // Variables are imported directly in SCSS files using @use
      }
    }
  }
});
export {
  vite_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsidml0ZS5jb25maWcudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImNvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9kaXJuYW1lID0gXCJDOlxcXFxVc2Vyc1xcXFxwb29qYS5iLm1hbmp1bmF0aFxcXFxSZWludmVudGlvbi1haS1yZWFjdC13ZWJcXFxcMzEyODI2X1JlaW52ZW50aW9uLkFJXFxcXHBhY2thZ2VzXFxcXGNhbnZhc1xcXFx3ZWJcIjtjb25zdCBfX3ZpdGVfaW5qZWN0ZWRfb3JpZ2luYWxfZmlsZW5hbWUgPSBcIkM6XFxcXFVzZXJzXFxcXHBvb2phLmIubWFuanVuYXRoXFxcXFJlaW52ZW50aW9uLWFpLXJlYWN0LXdlYlxcXFwzMTI4MjZfUmVpbnZlbnRpb24uQUlcXFxccGFja2FnZXNcXFxcY2FudmFzXFxcXHdlYlxcXFx2aXRlLmNvbmZpZy50c1wiO2NvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9pbXBvcnRfbWV0YV91cmwgPSBcImZpbGU6Ly8vQzovVXNlcnMvcG9vamEuYi5tYW5qdW5hdGgvUmVpbnZlbnRpb24tYWktcmVhY3Qtd2ViLzMxMjgyNl9SZWludmVudGlvbi5BSS9wYWNrYWdlcy9jYW52YXMvd2ViL3ZpdGUuY29uZmlnLnRzXCI7aW1wb3J0IHsgcmVzb2x2ZSB9IGZyb20gJ3BhdGgnO1xuaW1wb3J0IHsgZmlsZVVSTFRvUGF0aCB9IGZyb20gJ3VybCc7XG5cbmltcG9ydCByZWFjdCBmcm9tICdAdml0ZWpzL3BsdWdpbi1yZWFjdCc7XG5pbXBvcnQgYXV0b3ByZWZpeGVyIGZyb20gJ2F1dG9wcmVmaXhlcic7XG5pbXBvcnQgdGFpbHdpbmRjc3MgZnJvbSAndGFpbHdpbmRjc3MnO1xuaW1wb3J0IHsgZGVmaW5lQ29uZmlnIH0gZnJvbSAndml0ZSc7XG5cbi8vIEhlbHBlciB0byByZXNvbHZlIHBhdGhzIGluIEVTIG1vZHVsZXNcblxuY29uc3QgX19kaXJuYW1lID0gZmlsZVVSTFRvUGF0aChuZXcgVVJMKCcuJywgaW1wb3J0Lm1ldGEudXJsKSk7XG5cbi8vIGh0dHBzOi8vdml0ZWpzLmRldi9jb25maWcvXG5leHBvcnQgZGVmYXVsdCBkZWZpbmVDb25maWcoe1xuICBwbHVnaW5zOiBbcmVhY3QoKV0sXG4gIHJlc29sdmU6IHtcbiAgICBhbGlhczoge1xuICAgICAgJ0AnOiByZXNvbHZlKF9fZGlybmFtZSwgJy4vc3JjJyksXG4gICAgICAvLyBVc2Ugc291cmNlIGZpbGVzIGRpcmVjdGx5IGZvciBjYW52YXMtY29yZSBkdXJpbmcgZGV2ZWxvcG1lbnRcbiAgICAgICdAcmVpbnZlbnRpb24tYWkvY2FudmFzLWNvcmUnOiByZXNvbHZlKF9fZGlybmFtZSwgJy4uL2xpYnJhcnkvaW5kZXgudHMnKSxcbiAgICAgIC8vIFJlc29sdmUgQ1NTIGltcG9ydHMgZnJvbSBjYW52YXMtY29yZVxuICAgICAgJ0ByZWludmVudGlvbi1haS9jYW52YXMtY29yZS9zdHlsZXMnOiByZXNvbHZlKF9fZGlybmFtZSwgJy4uL2xpYnJhcnkvc3R5bGVzL2luZGV4LmNzcycpLFxuICAgIH0sXG4gICAgZGVkdXBlOiBbJ3JlYWN0JywgJ3JlYWN0LWRvbSddLFxuICB9LFxuICBvcHRpbWl6ZURlcHM6IHtcbiAgICBleGNsdWRlOiBbJ0ByZWludmVudGlvbi1haS9jYW52YXMtY29yZSddLFxuICB9LFxuICBzZXJ2ZXI6IHtcbiAgICBwb3J0OiAzMDAwLFxuICAgIG9wZW46IHRydWUsXG4gIH0sXG4gIGJ1aWxkOiB7XG4gICAgb3V0RGlyOiAnZGlzdCcsXG4gICAgc291cmNlbWFwOiB0cnVlLFxuICAgIGNvbW1vbmpzT3B0aW9uczoge1xuICAgICAgaW5jbHVkZTogWy9jYW52YXMtY29yZS8sIC9ub2RlX21vZHVsZXMvXSxcbiAgICB9LFxuICB9LFxuICBjc3M6IHtcbiAgICBwb3N0Y3NzOiB7XG4gICAgICBwbHVnaW5zOiBbdGFpbHdpbmRjc3MsIGF1dG9wcmVmaXhlcl0sXG4gICAgfSxcbiAgICBwcmVwcm9jZXNzb3JPcHRpb25zOiB7XG4gICAgICBzY3NzOiB7XG4gICAgICAgIC8vIFZhcmlhYmxlcyBhcmUgaW1wb3J0ZWQgZGlyZWN0bHkgaW4gU0NTUyBmaWxlcyB1c2luZyBAdXNlXG4gICAgICB9LFxuICAgIH0sXG4gIH0sXG59KTtcbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBeWQsU0FBUyxlQUFlO0FBQ2pmLFNBQVMscUJBQXFCO0FBRTlCLE9BQU8sV0FBVztBQUNsQixPQUFPLGtCQUFrQjtBQUN6QixPQUFPLGlCQUFpQjtBQUN4QixTQUFTLG9CQUFvQjtBQU5vUixJQUFNLDJDQUEyQztBQVVsVyxJQUFNLFlBQVksY0FBYyxJQUFJLElBQUksS0FBSyx3Q0FBZSxDQUFDO0FBRzdELElBQU8sc0JBQVEsYUFBYTtBQUFBLEVBQzFCLFNBQVMsQ0FBQyxNQUFNLENBQUM7QUFBQSxFQUNqQixTQUFTO0FBQUEsSUFDUCxPQUFPO0FBQUEsTUFDTCxLQUFLLFFBQVEsV0FBVyxPQUFPO0FBQUE7QUFBQSxNQUUvQiwrQkFBK0IsUUFBUSxXQUFXLHFCQUFxQjtBQUFBO0FBQUEsTUFFdkUsc0NBQXNDLFFBQVEsV0FBVyw2QkFBNkI7QUFBQSxJQUN4RjtBQUFBLElBQ0EsUUFBUSxDQUFDLFNBQVMsV0FBVztBQUFBLEVBQy9CO0FBQUEsRUFDQSxjQUFjO0FBQUEsSUFDWixTQUFTLENBQUMsNkJBQTZCO0FBQUEsRUFDekM7QUFBQSxFQUNBLFFBQVE7QUFBQSxJQUNOLE1BQU07QUFBQSxJQUNOLE1BQU07QUFBQSxFQUNSO0FBQUEsRUFDQSxPQUFPO0FBQUEsSUFDTCxRQUFRO0FBQUEsSUFDUixXQUFXO0FBQUEsSUFDWCxpQkFBaUI7QUFBQSxNQUNmLFNBQVMsQ0FBQyxlQUFlLGNBQWM7QUFBQSxJQUN6QztBQUFBLEVBQ0Y7QUFBQSxFQUNBLEtBQUs7QUFBQSxJQUNILFNBQVM7QUFBQSxNQUNQLFNBQVMsQ0FBQyxhQUFhLFlBQVk7QUFBQSxJQUNyQztBQUFBLElBQ0EscUJBQXFCO0FBQUEsTUFDbkIsTUFBTTtBQUFBO0FBQUEsTUFFTjtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQ0YsQ0FBQzsiLAogICJuYW1lcyI6IFtdCn0K
