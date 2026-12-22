import { resolve } from "node:path";
import { defineConfig } from "vite";

// Builds the embed runtime (engine + bootstrap) as one script that exports inline.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: "src/editor/public",
    emptyOutDir: false,
    lib: { entry: resolve(import.meta.dirname, "src/embed/runtime.ts"), formats: ["iife"], name: "dvEmbed", fileName: () => "embed-runtime.js" },
  },
});
