import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: process.env.VITE_BASE || "/interactive-cosmic-login/",
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          three: ["three"],
          "star-catalog": ["./src/sky/stars.json", "./src/sky/figures.json"],
        },
      },
    },
  },
  plugins: [
    react(),
    {
      name: "cosmos-page-fallback",
      apply: "build",
      transformIndexHtml(html) {
        if (process.env.VITE_BASE !== "/cosmos/") return html;
        return html.replace(
          "</body>",
          '<noscript><img hidden alt="" referrerpolicy="no-referrer" src="/cosmos/api/visit"></noscript></body>',
        );
      },
    },
  ],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:5000",
    },
  },
});
