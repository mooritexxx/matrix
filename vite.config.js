export default {
  worker: { format: "es" },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: { input: ["index.html", "quests/index.html", "plot.html"] },
  },
  optimizeDeps: { exclude: ["@jitl/quickjs-wasmfile-release-sync"] },
};
