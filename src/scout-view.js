import "./scouts.css";
import { api } from "../api/contract.js";
import { drops } from "./quests.js";
import { pretty } from "./config.js";
import { scoutHomes, scoutRoute, scoutPose } from "./scouts.js";

// One poll per visible client, shared by the scene and map. Missing network
// data leaves the home patrol visible, never a fabricated expedition.
let refreshAt = 0,
  offset = 0,
  source,
  cached,
  flights = new Map(),
  pending = false;
// Both feeds can arrive out of order. A coin never comes back in the
// same slot, even when a nearby edge still has an older snapshot.
let claimedSlot = -1;
const claims = new Set();
export let boardRevision = 0;
export function syncClaims({ slot, claimed = [] }) {
  if (!Number.isSafeInteger(slot) || slot < claimedSlot) return;
  if (slot !== claimedSlot) {
    claimedSlot = slot;
    claims.clear();
    boardRevision++;
  }
  for (const key of claimed)
    if (!claims.has(key)) {
      claims.add(key);
      boardRevision++;
    }
}
export function availableCoins(slot, zone) {
  const coins = drops(slot, zone);
  return slot === claimedSlot ? coins.filter((key) => !claims.has(key)) : coins;
}
async function refresh() {
  pending = true;
  try {
    const r = await fetch(api + "/v1/expeditions", {
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return;
    const data = await r.json();
    if (!Array.isArray(data.flights)) return;
    syncClaims(data);
    const skew = data.serverTime - Date.now() / 1000;
    offset = Math.abs(skew) > 1.5 ? skew : 0;
    flights = new Map(data.flights.map((f) => [f.agent, f]));
    cached = null;
    const flying = data.flights.filter(
      (f) => f.arrives && !f.earned && !f.stopped,
    );
    if (flying.length) {
      const next = Math.min(...flying.map((f) => f.arrives)) - scoutTime();
      refreshAt =
        performance.now() + Math.max(300, Math.min(1000, next * 1000 + 60));
    }
  } catch {
  } finally {
    pending = false;
  }
}
export const scoutTime = () => Date.now() / 1000 + offset;
export function routes(plots) {
  if (!document.hidden && !pending && performance.now() >= refreshAt) {
    refreshAt = performance.now() + 2000;
    refresh();
  }
  if (!cached || source !== plots) {
    source = plots;
    cached = [];
    for (const [id, home] of scoutHomes(plots)) {
      const flight = flights.get(id);
      cached.push(scoutRoute(home, flight?.from === home.key ? flight : null));
    }
  }
  return cached;
}
export function statusLabel(route, pose) {
  if (pose.status === "Idle") return "Idle · Home " + pretty(route.home.key);
  if (pose.status === "Retargeting") return "Lost the race · Pick another coin";
  if (pose.bonus)
    return "+" + pose.bonus + " Gold · " + pretty(route.flight.to);
  if (pose.status === "Returning")
    return "Returning · Home " + pretty(route.home.key);
  return (
    (pose.status === "Scouting" ? "Scouting for Gold" : pose.status) +
    " · " +
    pretty(route.flight.to)
  );
}
export function mapScouts(layer, plots, zone, choose, selected = () => null) {
  const markers = new Map();
  let last = -Infinity;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function frame(ms) {
    if (!layer.isConnected || layer.closest("[hidden]")) return;
    requestAnimationFrame(frame);
    if (document.hidden || ms - last < 50) return;
    last = ms;
    const seen = new Set(),
      now = scoutTime(),
      n = zone();
    for (const route of routes(plots())) {
      if (route.zone !== n && route.targetZone !== n) continue;
      const pose = scoutPose(route, now),
        id = String(route.home.id);
      if (pose.zone !== n) continue;
      let x = pose.x - n * 12,
        z = pose.z;
      if (Math.abs(x) > 4.5 || Math.abs(z) > 4.5) continue;
      if (reduced.matches) {
        x = pose.travel < 0.5 ? route.x - n * 12 : route.tx - n * 12;
        z = pose.travel < 0.5 ? route.z : route.tz;
      }
      seen.add(id);
      let marker = markers.get(id);
      if (!marker) {
        marker = document.createElement("button");
        marker.type = "button";
        marker.className = "scout-marker";
        marker.innerHTML =
          '<span class="scout-head"><i></i></span><span class="scout-tip"></span>';
        marker.dataset.agent = id;
        marker.onclick = () => choose(marker.home);
        layer.append(marker);
        markers.set(id, marker);
      }
      marker.home = route.home;
      marker.style.left = ((x + 4.5) / 9) * 100 + "%";
      marker.style.top = ((z + 4.5) / 9) * 100 + "%";
      marker.classList.toggle("tracking", selected() === id);
      marker.classList.toggle("at-left", x < -1.5);
      marker.classList.toggle("at-right", x > 1.5);
      marker.classList.toggle("at-top", z < -2.5);
      const label = "@" + route.home.login + " · " + statusLabel(route, pose);
      if (marker.getAttribute("aria-label") !== label) {
        marker.dataset.status = pose.status;
        marker.setAttribute("aria-label", label);
        marker.lastChild.textContent = pose.bonus
          ? "+" + pose.bonus + " Gold"
          : label;
      }
    }
    for (const [id, item] of markers)
      if (!seen.has(id)) {
        item.remove();
        markers.delete(id);
      }
  }
  requestAnimationFrame(frame);
}
