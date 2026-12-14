export default {
  worker: { format: "es" },
  build: { chunkSizeWarningLimit: 800 },
  optimizeDeps: { exclude: ["@jitl/quickjs-wasmfile-release-sync"] },
};
