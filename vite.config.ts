import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "client-dist",
    emptyOutDir: true,
    // the site has three pages
    rollupOptions: {
      input: {
        main: "index.html",
        profile: "profile.html",
        read: "read.html",
      },
    },
  },
  server: {
    proxy: {
      "/api": "http://localhost:3000",
      "/auth": "http://localhost:3000",
    },
  },
});
