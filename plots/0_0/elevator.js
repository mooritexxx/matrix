import * as T from "three";
import {
  Batch,
  sign,
  sides,
  top,
  lobby,
  snow,
  silver,
  steel,
  night,
  ink,
  teal,
  ice,
  brass,
  amber,
} from "./kit.js";

function panel(group, name, x, y, z, w, h, d, opacity, action, color = teal) {
  const o = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    new T.MeshBasicMaterial({ opacity, color }),
  );
  o.name = name;
  o.position.set(x, y, z);
  o.userData.collision = "passable";
  if (action) o.userData.walkAction = action;
  group.add(o);
  return o;
}

// Open south onto the plaza and north onto the flight deck. The visitor can
// walk straight through. Call stations stay at the landings while the car moves.
export function elevator(root) {
  const car = new T.Group();
  root.add(car);
  const shell = new Batch(car, "Panoramic lift · capsule", { solid: true }),
    glazing = new Batch(car, "Tinted side glazing", {
      alpha: 0.18,
      solid: true,
    }),
    trim = new Batch(car, "Cabin · satin chrome", { shine: 0.27 }),
    light = new Batch(car, "Cabin illumination", { lit: true });
  shell.box(steel, 0, -0.21, 0, 6, 0.42, 6);
  trim.box(snow, 0, 4.2, 0, 6, 0.37, 6);
  trim.box(ink, 0, 0.01, 0, 5.96, 0.018, 5.96);
  trim.box(night, 0, 4, 0, 5.91, 0.07, 5.91);
  light.ring(ice, 3.948, 2.26, 0.105, 0.042, 48);
  light.ring(teal, 0.029, 2.19, 0.044, 0.018, 48);
  trim.ring(brass, 0.034, 2.3, 0.093, 0.019, 48);
  for (let i = 0; i < 60; i++) {
    const a = (i * Math.PI) / 30;
    trim.box(
      i % 5 === 0 ? brass : steel,
      Math.sin(a) * 1.98,
      0.026,
      Math.cos(a) * 1.98,
      0.044,
      0.012,
      i % 5 === 0 ? 0.25 : 0.11,
      a,
    );
  }
  const button = panel(
    car,
    "Express lift",
    0,
    0.035,
    0,
    3.02,
    0.98,
    0.02,
    0.01,
    "lift",
  );
  // Keep the station origin at the passenger's feet. The actual touch
  // surface covers the destination display, including the lettering.
  button.geometry.translate(0, 2.045, -2.74);
  for (const k of sides) {
    glazing.box(0x90d3df, k * 2.91, 2, 0, 0.075, 4, 5.84);
    for (const z of [-2.86, 2.86]) {
      shell.box(silver, k * 2.86, 2, z, 0.28, 4, 0.28);
      trim.box(ink, k * 2.67, 2, z, 0.12, 4, 0.14);
      light.box(ice, k * 2.59, 2, z, 0.038, 3.84, 0.069);
    }
    for (const y of [0.18, 1.02, 3.77])
      trim.box(
        y === 1.02 ? brass : steel,
        k * 2.75,
        y,
        0,
        0.126,
        y === 1.02 ? 0.076 : 0.27,
        5.7,
      );
    light.box(amber, k * 2.73, 0.325, 0, 0.08, 0.044, 5.7);
    trim.box(ink, k * 2.69, 1.66, -1.45, 0.31, 2.33, 0.92);
    for (const j of [-1, 0, 1])
      light.box(
        j ? ice : teal,
        k * 2.53,
        1.57 + j * 0.22,
        -1.45,
        0.046,
        0.09,
        0.34,
      );
  }
  for (const part of [glazing, trim, light, shell]) part.finish();
  const displays = [];
  function door(k) {
    const g = new T.Group();
    car.add(g);
    const glass = new Batch(g, "Sliding glass doors", {
      solid: true,
      alpha: 0.14,
    });
    const brace = new Batch(g, "Door frame", { shine: 0.24 });
    const display = new T.Group();
    g.add(display);
    displays.push(display);
    const screen = new Batch(display, "Destination panel");
    const inked = new Batch(display, "Lift destination", { lit: true });
    const z = k * 2.86;
    for (const i of sides) {
      glass.box(0x97eafa, i * 1.34, 2, z, 2.68, 3.99, 0.055);
      brace.box(silver, i * 0.028, 2, z, 0.041, 4, 0.083);
    }
    for (const h of [0.18, 0.95, 3.76])
      brace.box(steel, 0, h, z, 5.39, 0.084, 0.085);
    screen.box(ink, 0, 2.08, z, 2.94, 0.89, 0.108);
    const a = k > 0 ? Math.PI : 0;
    sign(
      inked,
      k < 0 ? "226 M" : "012 M",
      0,
      2.032,
      z - k * 0.069,
      0.322,
      ice,
      a,
    );
    sign(inked, "TAP TO RIDE", 0, 1.774, z - k * 0.07, 0.113, teal, a);
    inked.box(teal, 0, 1.632, z - k * 0.071, 2.94, 0.042, 0.035);
    for (const m of [glass, brace, screen, inked]) m.finish();
    return g;
  }
  const north = door(-1),
    south = door(1);
  const calls = [];
  for (const y of [lobby, top]) {
    const k = y === lobby ? 1 : -1;
    const post = new Batch(root, "Portal frame", { solid: true });
    const lamps = new Batch(root, "Landing markers", { lit: true });
    for (const x of sides) {
      post.box(steel, 3.23 * x, y + 2.36, k * 3.34, 0.55, 4.72, 0.61);
      lamps.box(ice, 3.23 * x, y + 2.36, k * 3.663, 0.13, 4.52, 0.035);
    }
    post.box(night, 0, y + 4.63, k * 3.34, 7.07, 0.7, 0.67);
    sign(
      lamps,
      y === lobby ? "SKY LIFT" : "PLAZA",
      0,
      y + 4.46,
      k * 3.698,
      0.34,
      ice,
      k === 1 ? 0 : Math.PI,
    );
    post.finish();
    lamps.finish();
    const barrier = new T.Group();
    root.add(barrier);
    const bars = new Batch(barrier, "Call lift · sliding barrier", {
      solid: true,
    });
    const callLight = new Batch(barrier, "Call station", { lit: true });
    bars.box(steel, 0, y + 0.61, k * 3.18, 6, 1.22, 0.11);
    bars.box(ink, 0, y + 1.4, k * 3.18, 3, 0.83, 0.18);
    callLight.box(amber, 0, y + 1.96, k * 3.18, 5.82, 0.062, 0.14);
    sign(
      callLight,
      "CALL LIFT",
      0,
      y + 1.3,
      k * 3.301,
      0.204,
      ice,
      k === 1 ? 0 : Math.PI,
    );
    bars.finish();
    callLight.finish();
    panel(
      barrier,
      "Call lift",
      0,
      y + 1.4,
      k * 3.315,
      3,
      0.84,
      0.04,
      0.03,
      "call",
      amber,
    );
    calls.push(barrier);
  }
  // Protect the three closed sides of the upper shaft.
  const surround = new Batch(root, "Upper machine room", { solid: true });
  const stripes = new Batch(root, "Hoist fascia", { lit: true });
  for (const k of sides) {
    surround.box(night, k * 3.57, top + 2.74, 0.17, 0.98, 5.48, 6.98);
    for (let i = 0; i < 16; i++)
      surround.box(
        steel,
        k * 4.08,
        top + 2.83,
        i * 0.407 - 2.93,
        0.097,
        4.94,
        0.082,
      );
    stripes.box(amber, k * 4.15, top + 0.36, 0.17, 0.048, 0.16, 6.84);
  }
  surround.box(steel, 0, top + 2.71, 3.55, 8.22, 5.42, 0.94);
  surround.box(snow, 0, top + 5.71, 0, 8.93, 0.57, 8.93);
  stripes.box(ice, 0, top + 5.24, 4.02, 8.3, 0.08, 0.11);
  surround.box(ink, 0, top + 2.7, 4.052, 7.39, 2.08, 0.17);
  sign(stripes, "SOVEREIGN", 0, top + 2.5, 4.15, 0.47, ice);
  surround.finish();
  stripes.finish();
  let y = lobby,
    speed = 0,
    target = lobby,
    open = 1;
  function pose() {
    car.position.y = y;
    const atBottom = y === lobby,
      atTop = y === top;
    // Recess each glazed gate into the roof before opening its landing.
    north.position.y = atTop ? open * 4.11 : 0;
    south.position.y = atBottom ? open * 4.11 : 0;
    north.visible = !(atTop && open === 1);
    south.visible = !(atBottom && open === 1);
    calls[0].visible = !atBottom;
    calls[1].visible = !atTop;
    // Slide the destination panels into the header for a clear view in transit.
    for (const display of displays) {
      display.position.y = 1.46 * (1 - open);
      display.visible = open > 0;
    }
    button.visible = open === 1;
    button.rotation.y = atTop ? Math.PI : 0;
  }
  pose();
  return {
    click(x, h, z) {
      if (Math.abs(x) > 3.65 || Math.abs(z) > 3.95 || target !== y || open < 1)
        return;
      if (
        Math.abs(h - y) < 4.42 ||
        Math.abs(h - (y === lobby ? top : lobby)) < 3.1
      )
        target = y === lobby ? top : lobby;
    },
    step(delta) {
      const dt = Math.min(0.062, delta);
      if (y !== target) {
        if (open > 0) open = Math.max(0, open - 1.5 * dt);
        else {
          // Stay below the viewer step height even if the worker misses a frame.
          const remaining = Math.abs(target - y);
          speed = Math.min(10.7, speed + 7 * dt, Math.sqrt(12 * remaining));
          if (remaining <= Math.max(0.001, dt * speed)) {
            y = target;
            speed = 0;
          } else y += Math.sign(target - y) * dt * speed;
        }
      } else open = Math.min(1, open + dt * 1.5);
      pose();
    },
  };
}
