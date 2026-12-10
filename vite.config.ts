import { defineConfig } from "vite";

export default defineConfig({
  build: { outDir: "client-dist", emptyOutDir: true },
  server: {
    proxy: {
      "/api": "http://localhost:3000",
      "/auth": "http://localhost:3000",
    },
  },
});
