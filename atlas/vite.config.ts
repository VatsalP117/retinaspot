import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// base "./" keeps the build host-agnostic (GitHub Pages subpath, any static bucket).
export default defineConfig({
  base: "./",
  plugins: [tailwindcss()],
  build: { target: "es2022", outDir: "dist", assetsInlineLimit: 0 },
});
