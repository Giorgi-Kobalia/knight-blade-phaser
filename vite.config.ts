import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  server: {
    port: 3000,
  },
  preview: {
    port: 3000,
  },
  build: {
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks: {
          phaser: ["phaser"],
        },
      },
    },
  },
});
