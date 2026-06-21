import { fileURLToPath, URL } from "node:url";

import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// Dev server proxies API + health to the FastAPI backend on :8000 so the
// browser only ever talks to :5173 (same origin) — no CORS needed in dev.
// In production everything is served same-origin behind Caddy.
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      // Use 127.0.0.1 (not "localhost"): on Windows + Node 17+, "localhost"
      // can resolve to IPv6 ::1 first, but uvicorn binds IPv4 127.0.0.1 by
      // default — the mismatch makes the proxy fail with a 500.
      "/api": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/health": { target: "http://127.0.0.1:8000", changeOrigin: true },
    },
  },
});
