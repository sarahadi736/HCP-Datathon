import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const allowedHosts = [".style.dev", "localhost", "127.0.0.1"];
for (const extra of (process.env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS ?? "").split(",")) {
  if (extra.trim()) allowedHosts.push(extra.trim());
}

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: false,
    allowedHosts,
    proxy: {
      "/api": {
        target: process.env.ATNM_API ?? "http://127.0.0.1:8787",
        changeOrigin: false,
      },
    },
  },
  preview: { host: "0.0.0.0" },
});
