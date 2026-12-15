// The Sovereign Spire · third chapter, plot (0, 0).
import * as T from "three";
import {
  Batch,
  Skin,
  sides,
  sin,
  cos,
  PI,
  tau,
  top,
  arc,
  night,
  ink,
  steel,
  silver,
  snow,
  teal,
  ice,
  brass,
  amber,
  orange,
  sign,
} from "./kit.js";
import { elevator } from "./elevator.js";
import { plaza, skyline, crown } from "./architecture.js";

const D = PI / 4;
let lift, wing, beacons;
export const clickTone = 528;

// Carry forward the Citadel's reign and the first contact with each neighbour.
export function advance({ day = 1, state, neighbours = {} } = {}) {
  let beacons = (state?.beacons ?? 0) & 255;
  for (let i = 0; i < 8; i++) {
    const key = Math.round(sin(i * D)) + "_" + Math.round(cos(i * D));
    if (neighbours[key] != null) beacons |= 1 << i;
  }
  return { reign: Math.max(day, state?.reign ?? 1), beacons };
}

function observatory(root, world) {
  const glass = new Batch(root, "Laminated windbreak", {
      solid: true,
      alpha: 0.17,
    }),
    fixtures = new Batch(root, "Promenade fittings", { shine: 0.28 }),
    rail = new Batch(root, "Balcony handrail", { solid: true, shine: 0.2 }),
    marker = new Batch(root, "Compass lights", { lit: true });
  const a0 = -PI + 0.139,
    a1 = PI - 0.139;
  glass.ring(0x69cadc, top + 0.57, 30.37, 0.062, 1.14, 78, a0, a1);
  for (const [h, w, c] of [
    [0.08, 0.19, steel],
    [1.125, 0.064, night],
  ])
    rail.ring(c, top + h, 30.37, 0.121, w, 78, a0, a1);
  for (let i = 0; i <= 78; i++) {
    const a = a0 + ((a1 - a0) * i) / 78;
    fixtures.box(silver, ...arc(a, 30.37, top + 0.556), 0.055, 1.118, 0.128, a);
  }
  for (const [r, w, c] of [
    [6.67, 0.25, night],
    [7.01, 0.067, brass],
    [9.7, 0.03, steel],
    [22, 0.16, steel],
    [22.24, 0.063, brass],
    [27.91, 0.32, night],
    [28.28, 0.047, brass],
    [29.67, 0.039, steel],
  ]) {
    fixtures.ring(c, top + 0.008, r, w, 0.016, 96);
  }
  for (let i = 0; i < 120; i++) {
    const a = (tau * i) / 120;
    fixtures.box(
      i % 5 ? steel : night,
      ...arc(a, 27.37, top + 0.023),
      i % 5 ? 0.039 : 0.105,
      0.026,
      i % 5 ? 0.42 : 1.04,
      a,
    );
    if (i % 5 === 0)
      fixtures.box(steel, ...arc(a, 15.83, top + 0.012), 0.027, 0.02, 11.94, a);
  }
  for (let i = 0; i < 8; i++) {
    const a = D * i,
      signal = (world.state?.beacons ?? 0) & (1 << i);
    if (i !== 4) {
      const [x, , z] = arc(a, 24.5, top);
      // Low, angled map cabinets recess the lights of the previous observatory.
      rail.box(night, x, top + 0.41, z, 3.5, 0.82, 0.8, a);
      fixtures.box(silver, x, top + 0.86, z, 3.65, 0.115, 0.98, a, -0.18);
      fixtures.box(ink, x, top + 0.938, z, 3.5, 0.074, 0.86, a, -0.18);
      // An engraved plan of the island with the centre and current bearing.
      const grid = (dx, dz, w, d, c) => {
        const u = dx - 0.99;
        marker.box(
          c,
          x + u * cos(a) + dz * sin(a),
          top + 0.989 + dz * 0.182,
          z - u * sin(a) + dz * cos(a),
          w,
          0.009,
          d,
          a,
          -0.18,
        );
      };
      for (let n = 0; n <= 9; n++) {
        const u = (n - 4.5) * 0.072;
        grid(u, 0, 0.005, 0.65, steel);
        grid(0, u, 0.005 + 0.65, 0.005, steel);
      }
      grid(0, 0, 0.065, 0.065, amber);
      grid(sin(a) * 0.288, cos(a) * 0.288, 0.055, 0.055, teal);
      for (let j = 0; j < 17; j++) {
        const dx = 0.65 + j * 0.115,
          len = j % 4 ? 0.11 : 0.25;
        grid(dx, 0, 0.015, len, j % 4 ? steel : ice);
      }
      grid(1.57, -0.17, 0.035, 0.09, orange);
      sign(
        marker,
        ["S", "SE", "E", "NE", "N", "NW", "W", "SW"][i],
        x - 0.45 * sin(a),
        top + 0.33,
        z - 0.45 * cos(a),
        0.32,
        ice,
        a + PI,
      );
    }
    marker.box(
      signal ? teal : amber,
      ...arc(a, 28.84, top + 0.033),
      0.36,
      0.03,
      0.83,
      a,
    );
  }
  for (const k of sides) {
    // Cedar seating and coin-operated spotting scopes.
    for (const s of sides) {
      const x = k * 11.44,
        z = s * 13.08;
      for (let j = -2; j <= 2; j++)
        fixtures.box(
          j % 2 ? 0xb67544 : 0x995733,
          x,
          top + 0.533,
          z + j * 0.172,
          4.15,
          0.123,
          0.15,
        );
      for (const d of sides)
        rail.box(steel, x + d * 1.56, top + 0.244, z, 0.21, 0.49, 0.83);
      const u = k * 15,
        v = s * 23.97;
      rail.drum(night, u, top + 0.09, v, 0.48, 0.18, 20);
      fixtures.drum(steel, u, top + 0.77, v, 0.108, 1.38, 12);
      fixtures.drum(brass, u, top + 1.31, v, 0.142, 0.081, 12);
      fixtures.bar(
        silver,
        [u - k * 0.12, top + 1.39, v - s * 0.28],
        [u + k * 0.17, top + 1.5, v + s * 0.32],
        0.154,
        0.154,
        true,
      );
      for (const d of sides)
        fixtures.bar(
          ink,
          [u - k * 0.1 + d * 0.071, top + 1.39, v - s * 0.29],
          [u - k * 0.135 + d * 0.071, top + 1.37, v - s * 0.4],
          0.052,
          0.052,
          true,
        );
    }
    for (let j = 0; j < 4; j++) {
      fixtures.box(
        0x945e3d,
        k * (3.36 + j * 1.017),
        top + 0.019,
        -15.38,
        1,
        0.034,
        16.3,
      );
      for (let s = 0; s < 3; s++)
        fixtures.box(
          ink,
          k * (3.36 + j * 1.017),
          top + 0.038,
          -10 + j * 0.46 - s * 5,
          1,
          0.01,
          0.027,
        );
    }
    marker.box(teal, k * 2.64, top + 0.06, -18.85, 0.078, 0.03, 29);
    for (let j = 0; j < 6; j++) {
      marker.bar(
        ice,
        [0, top + 0.058, -7 - j * 3.3],
        [k * 0.78, top + 0.058, -6.46 - j * 3.3],
        0.113,
      );
    }
  }
  const day = String(world.state?.reign ?? world.day ?? 1).padStart(3, "0");
  sign(marker, "DAY " + day, 0, top + 1.93, 4.152, 0.25, amber);
  // The lift machinery sits under a layered canopy. Radial louvres shade
  // the inner promenade, leaving the northern runway clear.
  fixtures.drum(ink, 0, top + 5.91, 0, 6.33, 0.56, 64, 1.07);
  fixtures.drum(snow, 0, top + 6.37, 0, 7.54, 0.49, 64, 0.89);
  fixtures.drum(steel, 0, top + 6.79, 0, 5.87, 0.41, 64, 0.93);
  fixtures.drum(ink, 0, top + 7.02, 0, 4.8, 0.073, 64);
  marker.ring(ice, top + 6.14, 7.52, 0.085, 0.107, 64);
  marker.ring(teal, top + 7.092, 4.04, 0.21, 0.05, 64);
  for (let j = 0; j < 32; j++) {
    const a = (tau * j) / 32;
    fixtures.box(brass, ...arc(a, 2.75, top + 7.09), 0.16, 0.05, 1.68, a);
  }
  for (const k of sides) {
    for (let j = 0; j < 22; j++) {
      const a = k * (0.53 + j * 0.087);
      const r = 11.9 + 4.3 * sin((PI * j) / 21);
      const from = arc(a, 6.49, top + 6.27),
        to = arc(a, r, top + 4.63);
      fixtures.bar(j % 4 ? brass : snow, from, to, 0.285);
      if (j % 4 === 0)
        marker.bar(ice, arc(a, 6.4, top + 6.09), arc(a, r, top + 4.45), 0.066);
      if (j < 21) {
        const next = arc(
          a + k * 0.087,
          11.9 + 4.3 * sin((PI * (j + 1)) / 21),
          top + 4.63,
        );
        fixtures.bar(snow, to, next, 0.4);
      }
    }
    for (const a of [k * 0.53, k * 2.357]) {
      rail.bar(
        steel,
        arc(a, 10.55, top),
        arc(a, 11.9, top + 4.63),
        0.148,
        0.148,
        true,
      );
    }
  }
  // A cantilever projecting beyond the balcony has a separate, open jump lip.
  rail.box(steel, 0, top - 0.23, -33.9, 8.64, 0.46, 9.8);
  fixtures.box(ink, 0, top + 0.024, -31.4, 8.3, 0.047, 14.6);
  for (let i = -5; i <= 5; i++)
    fixtures.box(
      i % 2 ? steel : 0x3c5669,
      i * 0.702,
      top + 0.065,
      -31.38,
      0.68,
      0.044,
      14.51,
    );
  for (const k of sides) {
    const x = k * 4.18;
    glass.box(0x74c9d7, x, top + 0.55, -33.57, 0.076, 1.1, 7.22);
    rail.box(silver, x, top + 1.107, -33.57, 0.12, 0.08, 7.22);
    fixtures.bar(snow, [x, top - 7, -24], [x, top - 0.15, -38], 0.53);
    for (let i = 0; i < 6; i++)
      marker.box(
        orange,
        k * 3.67,
        top + 0.096,
        -25.4 - i * 2.39,
        0.18,
        0.022,
        1.36,
      );
  }
  for (let j = 0; j < 3; j++)
    for (const k of sides)
      marker.bar(
        orange,
        [0, top + 0.117, -36 - j * 0.92],
        [k * 1.26, top + 0.117, -35.43 - j * 0.92],
        0.171,
      );
  for (const part of [glass, fixtures, rail, marker]) part.finish();
}

function flightRack(root) {
  const base = new Batch(root, "Kite dock", { shine: 0.21 }),
    label = new Batch(root, "Flight station", { lit: true });
  for (const k of sides) {
    base.box(ink, k * 3, top + 1.21, -32, 0.38, 2.42, 0.62);
    base.box(silver, k * 3, top + 2.47, -32, 0.46, 0.12, 0.69);
    label.box(orange, k * 3, top + 1.45, -31.68, 0.13, 1.85, 0.036);
  }
  base.box(night, 0, top + 0.58, -32.3, 3.6, 0.93, 0.23);
  sign(label, "GRAB KITE", 0, top + 0.463, -32.171, 0.248, ice);
  label.box(orange, 0, top + 0.954, -32.144, 3.49, 0.048, 0.046);
  base.finish();
  label.finish();
  // A ram-air foil in a tethered arch. The pickup is one mesh, so the
  // viewer can lift the entire assembly off its stand when a rider takes it.
  const sail = new Skin(root, "Kite · solar foil", {
    action: "kite",
    lit: true,
  });
  const count = 32;
  function point(i, t) {
    const u = (i / count) * 2 - 1,
      a = u * 1.23;
    return [
      4.83 * sin(a),
      1.76 + 3.63 * cos(a) + 0.47 * sin(PI * t),
      -0.76 + 1.77 * t + 0.77 * u * u,
    ];
  }
  for (let i = 0; i < count; i++) {
    const d = Math.abs(i - 15.5);
    for (let j = 0; j < 6; j++) {
      const c =
        j === 0 || j === 5
          ? ink
          : d > 14
            ? snow
            : d > 12
              ? teal
              : d > 11
                ? ink
                : d < 1
                  ? amber
                  : i % 2
                    ? orange
                    : 0xf4481e;
      sail.face(
        c,
        point(i, j / 6),
        point(i + 1, j / 6),
        point(i + 1, (j + 1) / 6),
        point(i, (j + 1) / 6),
        [0.72, 0.97, 1, 0.84],
      );
    }
  }
  for (const k of sides) {
    const x = k * 0.79;
    for (const f of [0, 4, 9]) {
      const [u, y, z] = point(k < 0 ? f : count - f, 0.75);
      sail.face(
        ink,
        [x, 1.48, 0.32],
        [x + 0.023, 1.48, 0.32],
        [u + 0.023, y, z],
        [u, y, z],
      );
    }
    for (const [l, r, c] of [
      [0, 0.29, steel],
      [0.29, 0.76, k < 0 ? orange : teal],
      [0.76, 0.83, night],
    ]) {
      const ll = k * l,
        rr = k * r;
      sail.face(
        c,
        [ll, 1.43, 0.38],
        [rr, 1.43, 0.38],
        [rr, 1.55, 0.38],
        [ll, 1.55, 0.38],
      );
    }
  }
  wing = sail.finish();
  wing.position.set(0, top, -32);
}
export function build(world = {}) {
  const root = new T.Group();
  plaza(root);
  skyline(root);
  crown(root);
  observatory(root, world);
  flightRack(root);
  lift = elevator(root);
  const trim = new Batch(root, "Mast strobes", { lit: true });
  for (const k of sides)
    trim.drum(0xff4828, k * 6.28, 253.92, 8, 0.224, 0.095, 12);
  trim.finish();
  beacons = root.children.at(-1);
  for (const [y, z] of [
    [16, 5],
    [229, -4],
  ]) {
    const l = new T.PointLight(0xffdfbf, 86, 15);
    l.position.set(0, y, z);
    root.add(l);
  }
  return root;
}
export function onClick(x, y, z) {
  lift.click(x, y, z);
}
export function update(t, dt) {
  lift.step(dt);
  wing.rotation.z = 0.029 * sin(t * 1.31);
  wing.position.y = top + 0.096 + 0.084 * sin(2.08 * t);
  beacons.visible = t % 2 < 0.19;
}
