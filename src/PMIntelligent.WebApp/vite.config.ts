import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const api = process.env.services__api__http__0 ?? "http://localhost:5080";
export default defineConfig({
  cacheDir: process.env.TEST_ASPIRE === "1" ? "node_modules/.vite-aspire-test" : undefined,
  plugins: [react()],
  build: { manifest: true },
  server: {
    port: Number(process.env.PORT ?? 5173),
    strictPort: true,
    proxy: { "/health": api, "/api": api, "/auth": { target: api, changeOrigin: false } },
  },
});
