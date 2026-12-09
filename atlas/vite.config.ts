import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Relative base so the static build works from any path (GitHub Pages, S3, file server).
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  build: { outDir: "dist", target: "es2022" },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
