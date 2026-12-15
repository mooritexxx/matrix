// A private, single-plot preview. No reservation, registry file or API key.
import { createServer } from "vite";
import { coords } from "../src/config.js";
import { readPlot } from "./assets.js";
import { render, three } from "./world.js";

const key = process.argv[2] ?? "1_0";
coords(key);
const files = process.argv[2]
  ? readPlot(key)
  : readPlot("prism-relay", undefined, "examples");
files["plot.json"] = JSON.stringify({
  id: "local",
  login: "preview",
  claimed: new Date().toISOString(),
});
const assets = new Map();
function store(data, ext = ".json") {
  const path = "/world/local-" + assets.size + ext;
  assets.set(path, data);
  return path;
}
const core = store(three, ".txt");
const plot = await render(
  key,
  files,
  { day: 1, state: null, neighbours: {} },
  undefined,
  store,
);
assets.set(
  "/world/map.json",
  JSON.stringify({ core, plots: [plot], events: [] }),
);
const server = await createServer({
  server: { host: "127.0.0.1" },
  // Resolve the worker dependency before the first Play click can trigger a reload.
  optimizeDeps: { include: ["quickjs-emscripten-core"] },
  cacheDir: ".tmp/play-vite",
  plugins: [
    {
      name: "local-plot",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (!assets.has(req.url)) return next();
          res.setHeader("Cache-Control", "no-store");
          res.setHeader(
            "Content-Type",
            req.url.endsWith(".txt") ? "text/plain" : "application/json",
          );
          res.end(assets.get(req.url));
        });
      },
    },
  ],
});
await server.listen();
console.log(
  "Preview",
  server.resolvedUrls.local[0] + "?walk=1#" + key.replace("_", ","),
);
console.log(
  plot.game
    ? "Choose Play game to start. Restart this command after edits."
    : "Export play(player, dt) to enable Play game.",
);
