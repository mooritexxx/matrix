import { coords, island } from "./config.js";
import { interval, slotFor } from "./quests.js";

// Publication is the claim. A second build never creates a second Scout.
export function scoutHomes(plots) {
  const homes = new Map();
  for (const p of plots) {
    if (!p.snapshot || p.id == null) continue;
    const id = String(p.id),
      first = homes.get(id);
    if (!first || (p.claimed ?? p.key) < (first.claimed ?? first.key))
      homes.set(id, p);
  }
  return homes;
}

export const flightSeconds = 75;
// Millisecond timestamps are assigned by the Worker. Both renderers and
// automatic redirects use this exact same straight-line trajectory.
export const secondsPerPlot = 3;
export function destination(to, built) {
  return coords(to).map((n) => n + (built ? 0.39 : 0));
}
export function launch(from, origin, { key: to, built }, started) {
  const target = destination(to, built);
  const distance = Math.hypot(target[0] - origin[0], target[1] - origin[1]);
  const arrives =
    (Math.round(started * 1000) + Math.ceil(distance * secondsPerPlot * 1000)) /
    1000;
  return { from, origin, to, built, started, arrives, gold: true, earned: 0 };
}
function travelFraction(flight, now) {
  const duration = flight.arrives - flight.started;
  return duration
    ? Math.min(1, Math.max(0, (now - flight.started) / duration))
    : 1;
}
export function positionAt(flight, now) {
  const t = travelFraction(flight, now);
  return destination(flight.to, flight.built).map(
    (v, i) => flight.origin[i] * (1 - t) + v * t,
  );
}
const celebrate = 4,
  returnSeconds = 12;
export function activeFlight(flight, now) {
  if (!flight || now < flight.started) return null;
  const end = flight.stopped
    ? (slotFor(flight.started) + 1) * interval
    : flight.arrives
      ? flight.arrives + celebrate + returnSeconds
      : flight.started + flightSeconds;
  return now < end ? flight : null;
}

// Coordinates are global in plot units. Use the same journey clock on the
// island, atlas and quest board, including for someone joining mid-flight.
export function scoutRoute(home, flight) {
  const [x, z] = coords(home.key);
  const [tx, tz] = flight ? coords(flight.to) : [x, z];
  const phase = parseInt(String(home.id).slice(-5), 16) * 0.013 || 0;
  return {
    home,
    flight,
    x,
    z,
    tx,
    tz,
    phase,
    zone: island(x),
    targetZone: island(tx),
  };
}
const smooth = (t) => t * t * (3 - 2 * t);
export function scoutPose(route, now) {
  const { flight, x, z, tx, tz, phase, zone, targetZone } = route;
  const elapsed = now - flight?.started;
  const active = activeFlight(flight, now);
  const age = active ? elapsed : 0;
  const orbit = now * 0.12 + phase;
  if (active && flight.arrives) {
    const held = flight.stopped;
    const since = now - flight.arrives;
    const back = flight.earned && since >= celebrate;
    const travel = back
      ? 1 - smooth((since - celebrate) / returnSeconds)
      : travelFraction(flight, held ?? now);
    const [atX, atZ] = positionAt(flight, held ?? now);
    const px = back ? x + 0.37 * Math.cos(orbit) : flight.origin[0];
    const pz = back ? z + 0.37 * Math.sin(orbit) : flight.origin[1];
    const [endX, endZ] = destination(flight.to, flight.built);
    const bonus = !back && since >= 0 ? flight.earned : 0;
    return {
      x: back ? px + (endX - px) * travel : atX,
      z: back ? pz + (endZ - pz) * travel : atZ,
      y:
        19 +
        (held ? 0 : Math.sin(Math.PI * travel) * 19) +
        Math.sin(now * 2 + phase),
      angle: Math.atan2(endX - px, endZ - pz) + (back ? Math.PI : 0),
      status: held
        ? "Retargeting"
        : back
          ? "Returning"
          : bonus
            ? "Collecting"
            : "Scouting",
      bonus,
      travel,
      zone:
        travel < 0.5 ? (back ? zone : island(flight.origin[0])) : targetZone,
    };
  }
  const scouting = active && age < 12;
  const landing = active && age >= 39 && age < 46;
  const returning = active && age >= 46;
  const travel =
    !active || scouting
      ? 0
      : landing
        ? 1
        : returning
          ? smooth((flightSeconds - age) / (flightSeconds - 46))
          : smooth((age - 12) / 27);
  const spread = 0.37 + (scouting ? 0.06 * Math.sin((Math.PI * age) / 12) : 0);
  const offset = flight?.built ? 0.39 : 0;
  const hx = x + spread * Math.cos(orbit),
    hz = z + spread * Math.sin(orbit);
  const dx = tx + offset - hx,
    dz = tz + offset - hz;
  const arc = Math.sin(Math.PI * travel);
  const bend = arc * 0.22;
  const heading = Math.atan2(dx, dz);
  const status = !active
    ? "Idle"
    : returning
      ? "Returning"
      : landing
        ? flight.earned
          ? "Collecting"
          : "Exploring"
        : flight.gold
          ? "Scouting"
          : "Exploring";
  return {
    x: hx + travel * dx + bend * Math.cos(heading),
    z: hz + travel * dz - bend * Math.sin(heading),
    y: 19 + travel * 3 + arc * 26 + Math.sin(now * 2 + phase),
    angle:
      !active || scouting || landing
        ? -orbit
        : heading + (returning ? Math.PI : 0),
    status,
    bonus: landing ? flight.earned : 0,
    travel,
    // Cross-island flights exit via the ocean and reappear at the opposite edge.
    zone: travel < 0.5 ? zone : targetZone,
  };
}
