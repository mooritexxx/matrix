// Run the visitor controller on validated geometry only. Never load plot modules in Node.
import { Vector3, Matrix4 } from "three";
import { size } from "../src/config.js";
import { physics } from "../src/physics.js";
import { Walker, entrance } from "../src/walk.js";
import { plotGroup } from "../src/stream.js";

const round = (n) => Math.round(n * 1000) / 1000;
const idle = new Vector3();
const dt = 1 / 30;
export function parseRoute(text = "forward 60") {
  const commands = text.split(",").map((part) => {
    const m = /^(forward|back|left|right|jump)\s+(\d+(?:\.\d+)?)$/i.exec(
      part.trim(),
    );
    if (!m || !(+m[2] > 0 && +m[2] <= 360))
      throw Error(
        'Use --walk "forward 6, right 90, jump 3". Distances in metres, turns in degrees.',
      );
    return { action: m[1].toLowerCase(), amount: +m[2] };
  });
  const distance = commands.reduce(
    (s, c) => s + (c.action === "left" || c.action === "right" ? 0 : c.amount),
    0,
  );
  if (commands.length > 32 || distance > 200)
    throw Error("Preview up to 32 commands and 200 m per route.");
  return commands;
}

// At a stop compare the full footprint with a centre line to tell a narrow
// gap from a wall. This is a hint about one route, never an accessibility test.
function obstruction(w, dir) {
  const { height, width, stepHeight } = physics;
  const { x, y, z } = w.feet;
  const at = " near (" + round(x) + ", " + round(y) + ", " + round(z) + ").";
  const reach = y + stepHeight;
  const floor = w.sample(x + dir.x * 0.05, z + dir.z * 0.05, reach);
  const base = Math.max(y, floor);
  const hit = w.obstacle(base);
  if (hit) {
    let clearance = Infinity,
      top = Infinity;
    for (const f of w.contacts) {
      if (f.high > base + 0.002 && f.low < base + height - 0.002)
        clearance = Math.min(clearance, f.low - base);
      if (f.walkable && f.high > reach + 0.002 && f.high < y + height)
        top = Math.min(top, f.high);
    }
    if (clearance > 0.05)
      return (
        "Low headroom (" +
        round(clearance) +
        " m, visitor height " +
        height +
        " m)" +
        at
      );
    if (Number.isFinite(top))
      return (
        "Rise of " +
        round(top - y) +
        " m exceeds the " +
        stepHeight +
        " m automatic step" +
        at
      );
    let open = true;
    for (let d = 0.02; d <= 0.4; d += 0.02) {
      const floor = w.sample(x + dir.x * d, z + dir.z * d, reach, 0.012);
      if (w.obstacle(Math.max(y, floor))) {
        open = false;
        break;
      }
    }
    if (open)
      return (
        "Narrow opening or edge. The centre line is clear but the " +
        width +
        " m visitor cannot pass" +
        at
      );
  }
  return "Solid obstruction on the sampled path" + at;
}

export function walkPreview(
  scene,
  creation,
  commands = parseRoute(),
  budgetMs = 5000,
) {
  const deadline = performance.now() + budgetMs;
  const origin = new Vector3(),
    groups = [plotGroup(scene, origin)];
  const entry = entrance(origin, creation);
  const walker = new Walker(entry.x, entry.z, entry.y);
  const p = walker.feet,
    velocity = new Vector3();
  let yaw = entry.yaw,
    distance = 0,
    elapsed = 0;
  const samples = [],
    warnings = [];
  const capture = () => {
    samples.push({
      t: round(elapsed),
      distance: round(distance),
      x: round(p.x),
      y: round(p.y),
      z: round(p.z),
      grounded: walker.grounded,
    });
  };
  function tick(v, seconds, jump = false) {
    if (performance.now() > deadline)
      throw Error("Preview time budget reached. Try a shorter route.");
    const { x, z } = p;
    walker.update(groups, v, seconds, jump);
    elapsed += seconds;
    const moved = Math.hypot(p.x - x, p.z - z);
    distance += moved;
    capture();
    return moved;
  }
  function settle() {
    for (let n = 0; n < 360 && !walker.grounded; n++) tick(idle, dt);
  }
  walker.update(groups, idle, 0);
  capture();
  let warning = "Obstructed spawn";
  if (walker.spawnBlocker) {
    const { meshId, instance } = walker.spawnBlocker;
    const index = groups[0].children.findIndex((child) => child.id === meshId);
    const mesh = groups[0].children[index];
    const label = String(scene.parts[index].label || "mesh")
      .slice(0, 84)
      .replace(/[\x00-\x1f\x7f]/g, " ");
    const matrix = new Matrix4();
    if (mesh.isInstancedMesh) mesh.getMatrixAt(instance, matrix);
    const center = mesh.geometry.boundingBox
      .clone()
      .applyMatrix4(matrix.premultiply(mesh.matrixWorld))
      .getCenter(new Vector3());
    warning +=
      " caused by " +
      label +
      " (#" +
      index +
      (mesh.isInstancedMesh ? ", instance " + instance : "") +
      ") centred at (" +
      center.toArray().map(round).join(", ") +
      ")";
  }
  if (walker.spawnBlocked)
    warnings.push(
      warning +
        ". No clear standing point found within 3 m. Move spawn outside the object or set its collision to passable if decorative.",
    );
  else if (Math.hypot(entry.x - p.x, entry.z - p.z) > 0.01)
    warnings.push(
      warning +
        ". Walk moved the visitor to (" +
        round(p.x) +
        ", " +
        round(p.y) +
        ", " +
        round(p.z) +
        "). Use these spawn coordinates if suitable.",
    );
  if (!walker.grounded)
    warnings.push("Unsupported spawn. The visitor starts in the air.");
  settle();
  const stops = [];
  let end = "complete";
  route: for (const [index, { action, amount }] of commands.entries()) {
    if (action === "left" || action === "right") {
      yaw += ((action === "left" ? 1 : -1) * amount * Math.PI) / 180;
      continue;
    }
    const sign = action === "back" ? -1 : 1;
    const dir = new Vector3(-Math.sin(yaw) * sign, 0, -Math.cos(yaw) * sign);
    velocity.copy(dir).multiplyScalar(physics.walkSpeed);
    let blocked = 0;
    for (let remaining = amount; remaining > 1e-6;) {
      const seconds = Math.min(dt, remaining / physics.walkSpeed);
      const moved = tick(
        velocity,
        seconds,
        action === "jump" && remaining === amount,
      );
      remaining -= seconds * physics.walkSpeed;
      if (Math.max(Math.abs(p.x), Math.abs(p.z)) >= size / 2) {
        end = "plot edge";
        break route;
      }
      blocked = moved < 0.0001 && walker.grounded ? blocked + 1 : 0;
      if (blocked >= 2 || (blocked && remaining <= 1e-6)) {
        const message = obstruction(walker, dir);
        warnings.push(message);
        stops.push({ command: index + 1, sample: samples.length - 1, message });
        break;
      }
    }
    settle();
  }
  if (end === "complete" && stops.length) end = "obstructed";
  return {
    physics: physics.version,
    frame: "initial",
    commands,
    entry: {
      ...entry,
      x: round(entry.x),
      z: round(entry.z),
      yaw: round((entry.yaw * 180) / Math.PI),
    },
    end,
    distance: round(distance),
    peak: Math.max(...samples.map((s) => s.y)),
    warnings,
    stops,
    samples,
  };
}
