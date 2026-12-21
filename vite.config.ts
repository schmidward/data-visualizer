import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  root: "src/editor",
  base: "./",
  build: {
    outDir: "../../dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        editor: resolve(__dirname, "src/editor/index.html"),
        gallery: resolve(__dirname, "src/editor/gallery.html"),
      },
    },
  },
  test: { root: ".", environment: "jsdom", include: ["test/**/*.test.ts"] },
} as any);
