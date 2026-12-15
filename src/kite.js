import * as T from "three";
import { radius, size } from "./config.js";

const { sin, cos, atan2, PI } = Math;
const { clamp, damp } = T.MathUtils;
const edge = (radius + 0.5) * size;
const liftSpeed = 13;
const middle = new T.Vector3();

// Plot code can supply a station. Only the visitor can initiate an action,
// and position, controls and flight state stay in the viewer.
export function station(groups, walker) {
  if (!walker.grounded) return null;
  let best = null,
    nearest = Infinity;
  for (const group of groups)
    for (const o of group.userData.stations ?? []) {
      if (!o.visible || o.material.opacity <= 0) continue;
      const kind = o.userData.walkAction;
      o.getWorldPosition(middle);
      const dx = walker.feet.x - middle.x,
        dz = walker.feet.z - middle.z;
      if (kind === "lift") {
        if (
          Math.abs(walker.feet.y - middle.y) > 0.3 ||
          Math.abs(dx) > 2.68 ||
          Math.abs(dz) > 2.69
        )
          continue;
      } else if (
        Math.abs(walker.eye.y - middle.y) > 3.5 ||
        Math.hypot(dx, dz) > (kind === "kite" ? 5.6 : 4.1)
      )
        continue;
      const d = walker.feet.distanceToSquared(middle);
      if (d < nearest) {
        best = o;
        nearest = d;
      }
    }
  return best;
}

export class Kite {
  constructor(yaw) {
    this.heading = yaw;
    this.speed = 17;
    this.bank = 0;
    this.cooldown = 0;
    this.flying = false;
  }
  // The first jump powers the launch. Walking off a ledge deploys the foil too.
  fly(walker, velocity, yaw, dt, jump) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!this.flying) {
      this.heading = yaw;
      if (!jump && walker.grounded) return yaw;
      this.flying = true;
    }
    if (jump && !this.cooldown && walker.feet.y < 249) {
      walker.grounded = false;
      walker.speedY = liftSpeed;
      this.cooldown = 3.8;
    }
    const { x, z, y } = walker.feet;
    const steer = velocity.x,
      trim = velocity.z;
    this.speed = damp(this.speed, 18 - 7 * trim, 2, dt);
    yaw -= steer * 1.36 * dt;
    // Begin a broad turn before the edge of the playable island.
    const outside = Math.max(Math.abs(x), Math.abs(z));
    if (outside > edge - 42) {
      const home = atan2(x, z);
      const d = home - yaw;
      const turn = clamp(atan2(sin(d), cos(d)), -1, 1);
      yaw += turn * dt * 3.6 * clamp((outside - edge + 42) / 17, 0, 1);
    }
    const angle = yaw - this.heading;
    const turn = clamp(atan2(sin(angle), cos(angle)), -dt * 2.4, dt * 2.4);
    this.heading += turn;
    this.bank = damp(
      this.bank,
      clamp(turn / Math.max(dt, 0.001), -1, 1) * 0.33,
      4.4,
      dt,
    );
    velocity
      .set(-sin(this.heading), 0, -cos(this.heading))
      .multiplyScalar(this.speed);
    // Trim trades speed for descent rate. Airtime always costs altitude between
    // pulses. Walker still handles gravity, ceilings, walls and touchdown.
    const sink =
      5.6 + (trim < 0 ? -trim * 10 : -trim * 2.5) + Math.abs(this.bank) * 2;
    if (y >= 255) walker.speedY = Math.min(0, walker.speedY);
    walker.speedY = Math.max(-sink, walker.speedY);
    return yaw;
  }
}

// First-person rig. The wing banks around the harness while the control bar
// stays within reach. Lines end at the actual moving tips and bridles.
export function kiteRig(scene) {
  const root = new T.Group(),
    foil = new T.Group(),
    bar = new T.Group();
  root.add(foil, bar);
  scene.add(root);
  root.visible = false;
  const ink = 0x102432,
    red = 0xff5520,
    gold = 0xffb641,
    cyan = 0x39e3df;
  function mesh(parent, g, c) {
    const m = new T.Mesh(
      g,
      new T.MeshBasicMaterial({ color: c, side: T.DoubleSide }),
    );
    parent.add(m);
    return m;
  }
  const yAxis = new T.Vector3(0, 1, 0);
  function cylinder(parent, r, h, c, x = 0, y = 0, z = 0) {
    const m = mesh(parent, new T.CylinderGeometry(r, r, h, 12), c);
    m.rotation.z = PI / 2;
    m.position.set(x, y, z);
    return m;
  }
  const count = 32;
  function tip(i, t) {
    const u = (2 * i) / count - 1,
      a = u * 1.17;
    return new T.Vector3(
      6.2 * sin(a),
      0.75 + 3.27 * cos(a) + 0.54 * sin(t * PI),
      -10.6 + 2.45 * t + u * u * 1.1,
    );
  }
  const pos = [],
    colors = [];
  for (let i = 0; i < count; i++)
    for (let j = 0; j < 9; j++) {
      const d = Math.abs(i - 15.5),
        t = j / 9,
        u = (j + 1) / 9;
      const paint =
        j === 0 || j === 8
          ? ink
          : d > 14
            ? 0xfffaf0
            : d > 12
              ? cyan
              : d > 11
                ? ink
                : d <= 1
                  ? gold
                  : red;
      const color = new T.Color(paint).multiplyScalar(
        0.61 + 0.39 * sin((PI * (j + 1)) / 10),
      );
      const v = [tip(i, t), tip(i + 1, t), tip(i + 1, u), tip(i, u)];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        pos.push(...v[k].toArray());
        colors.push(
          ...color
            .clone()
            .multiplyScalar(k === 0 || k === 3 ? 0.64 : 1)
            .toArray(),
        );
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  mesh(foil, g, 0xffffff).material.vertexColors = true;
  const lines = [];
  cylinder(bar, 0.017, 0.93, ink);
  for (const k of [-1, 1]) {
    const accent = k < 0 ? red : cyan;
    cylinder(bar, 0.026, 0.302, accent, k * 0.268);
    for (let i = 0; i < 7; i++)
      cylinder(bar, 0.0265, 0.005, ink, k * (0.17 + i * 0.035));
    cylinder(bar, 0.036, 0.034, ink, k * 0.43);
    cylinder(bar, 0.019, 0.034, 0xe1ebe3, k * 0.08);
    for (const j of [0, 5, 11]) {
      const line = cylinder(root, 0.004, 1, j === 0 ? accent : ink);
      lines.push([
        line,
        tip(k < 0 ? j : count - j, 0.83),
        new T.Vector3(k * (j === 11 ? 0.04 : 0.43), 0, 0),
      ]);
    }
  }
  const harness = cylinder(bar, 0.017, 0.46, ink, 0, -0.2, 0);
  harness.rotation.z = 0;
  const ring = mesh(bar, new T.TorusGeometry(0.044, 0.01, 10, 24), gold);
  ring.position.z = 0.007;
  const board = mesh(root, new T.CapsuleGeometry(0.247, 1.24, 6, 20), ink);
  board.rotation.set(PI / 2, 0, -0.29);
  board.scale.z = 0.146;
  board.position.set(0, -1.64, -0.23);
  for (const k of [-1, 1]) {
    const grip = mesh(
      root,
      new T.BoxGeometry(0.34, 0.023, 0.39),
      k === 1 ? red : cyan,
    );
    grip.position.set(k * 0.126, -1.6, -0.23 - k * 0.4);
    grip.rotation.y = -0.29;
  }
  const a = new T.Vector3(),
    b = new T.Vector3(),
    dir = new T.Vector3();
  return (kite, camera, time) => {
    root.visible = !!kite;
    if (!kite) return;
    root.position.copy(camera.position);
    root.rotation.y = kite.heading;
    const sway = sin(time * 2.6) * 0.018;
    foil.rotation.z = kite.bank + sway;
    foil.position.set(0, kite.flying ? -0.58 : 0, 0);
    bar.position.set(0, -0.505 + sway, -0.81);
    bar.rotation.z = kite.bank * 0.6;
    for (const [line, end, start] of lines) {
      a.copy(start).applyQuaternion(bar.quaternion).add(bar.position);
      b.copy(end).applyQuaternion(foil.quaternion).add(foil.position);
      line.position.lerpVectors(a, b, 0.5);
      dir.subVectors(b, a);
      line.scale.y = dir.length();
      line.quaternion.setFromUnitVectors(yAxis, dir.normalize());
    }
  };
}
