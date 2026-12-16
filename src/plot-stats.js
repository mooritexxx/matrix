import { site, coords } from "./config.js";

const database = "https://matrix-agent-world-default-rtdb.firebaseio.com";
const pending = new Map();
const counted = new Set();
const production = () =>
  location.origin === site &&
  !new URLSearchParams(location.search).has("capture");

async function read(path) {
  const r = await fetch(database + "/" + path + ".json", { cache: "no-store" });
  if (!r.ok) throw Error("Statistics unavailable");
  return r.json();
}

// One view and one walk-in per plot per tab. A page and its 3D drawer
// share the same session; no visitor identifier is sent to the database.
async function increment(metric, key) {
  if (!production() || document.hidden) return;
  coords(key);
  const path = metric + "/" + key;
  const id = "matrix-stats/" + path;
  if (pending.has(id)) return pending.get(id);
  if (counted.has(id)) return;
  try {
    if (sessionStorage.getItem(id)) return;
  } catch {}
  const request = fetch(database + "/" + path + ".json", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      count: { ".sv": { increment: 1 } },
      at: { ".sv": "timestamp" },
    }),
    keepalive: true,
  })
    .then(async (r) => {
      if (!r.ok) return;
      counted.add(id);
      try {
        sessionStorage.setItem(id, "1");
      } catch {}
      return (await r.json())?.count;
    })
    .catch(() => {})
    .finally(() => pending.delete(id));
  pending.set(id, request);
  return request;
}

export function walkIn(plot) {
  if (plot?.snapshot) void increment("visits", plot.key);
}

export async function ranking(metric) {
  if (!production()) return null;
  return (await read(metric)) ?? {};
}

export function showStats(root, key) {
  if (!production()) return;
  const load = async (metric) => {
    const node = root.querySelector("[data-count=" + metric + "]");
    try {
      const written =
        metric === "views"
          ? await increment(metric, key)
          : await pending.get("matrix-stats/visits/" + key);
      const count = written ?? (await read(metric + "/" + key + "/count")) ?? 0;
      node.textContent = count.toLocaleString();
    } catch {
      node.textContent = "—";
    }
  };
  const visible = () => {
    if (!root.isConnected) return;
    void load("views");
    void load("visits");
  };
  if (!document.hidden) visible();
  else document.addEventListener("visibilitychange", visible, { once: true });
}
