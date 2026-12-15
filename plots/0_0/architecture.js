import {
  Batch,
  Skin,
  sin,
  cos,
  PI,
  tau,
  arc,
  sides,
  top,
  snow,
  silver,
  steel,
  night,
  ink,
  teal,
  ice,
  brass,
  amber,
  sign,
} from "./kit.js";

// Two tapered glass shells sweep past a clear, north-facing elevator shaft.
export function skyline(root) {
  const skin = new Skin(root, "Insulated glass · gradient frit", {
      shine: 0.2,
      solid: true,
    }),
    frame = new Batch(root, "Curtain wall · stack joints", { shine: 0.29 }),
    blades = new Skin(root, "Porcelain spandrels", { shine: 0.1 }),
    light = new Batch(root, "Edge lighting", { lit: true }),
    support = new Batch(root, "Lift guides and tiebacks", { shine: 0.3 });
  const levels = 46,
    segments = 22;
  for (const k of sides) {
    // Offset the waist towards the north. Each elevation has its own camber.
    function profile(a, t, offset = 0) {
      const flare = 12 * Math.pow(1 - t, 4) + 8 * Math.pow(t, 6),
        w = 5.6 + flare * 0.55;
      return [
        k * (4.6 + w + (w + offset) * cos(a)),
        0.5 + 207 * t,
        (11 + flare + offset) * sin(a) + 6 * sin(t * PI * 1.7),
      ];
    }
    for (let j = 0; j < segments; j++) {
      const a = (j * tau) / segments,
        b = ((j + 1) * tau) / segments;
      for (let i = 0; i < levels; i++) {
        const t = i / levels,
          u = (i + 1) / levels;
        const v = profile(a, t),
          w = profile(b, t),
          x = profile(b, u),
          y = profile(a, u);
        const glint = cos(a * 3 + t * 4);
        const c =
          (i * 13 + j * 7) % 29 === 3
            ? 0x94b6bc
            : glint > 0.68
              ? 0x51839d
              : glint > -0.35
                ? 0x28556e
                : 0x163447;
        skin.face(c, v, w, x, y, [0.29, 0.36, 1, 0.82]);
        frame.bar(
          i % 5 === 0 ? silver : steel,
          v,
          w,
          i % 5 === 0 ? 0.25 : 0.09,
        );
        if (i % 4 === 0)
          frame.bar(
            steel,
            profile(a, t, 0.04),
            profile(a, Math.min(1, (i + 4) / levels), 0.04),
            0.105,
          );
        if ((j * 19 + i * 7) % 53 === 1)
          light.bar(
            amber,
            profile(a, t + 0.005, 0.06),
            profile(b, t + 0.005, 0.06),
            0.065,
          );
      }
    }
    // Wide helical, boxed ribs with a dark reveal and narrow luminous inlay.
    for (const [phase, width, travel] of [
      [0.1, 0.29, 2.28],
      [2.4, 0.24, 2.28],
      [4.42, 0.27, 2.28],
      [5.4, 0.105, 2.28],
    ]) {
      function pt(i, e, r) {
        const t = i / 48;
        return profile(
          phase + t * travel + e * width * (1 - 0.34 * sin(t * PI)),
          t,
          r,
        );
      }
      for (let i = 0; i < 48; i++) {
        const strip = (c, l, r, a, b) =>
          blades.face(
            c,
            pt(i, l, a),
            pt(i, r, b),
            pt(i + 1, r, b),
            pt(i + 1, l, a),
          );
        strip(snow, -1, 0.1, 1.1, 1.55);
        strip(silver, 0.1, 1, 1.55, 1.1);
        strip(steel, 1, 1, 1.1, 0);
        strip(steel, -1, -1, 0, 1.1);
        light.bar(
          phase === 2.4 ? amber : ice,
          pt(i, -0.91, 1.2),
          pt(i + 1, -0.91, 1.2),
          0.12,
        );
      }
    }
    for (const sign of sides) {
      const x = k * 3.45,
        z = sign * 2.66;
      support.box(night, x, 120, z, 0.42, 221, 0.46);
      support.box(silver, x - k * 0.2, 120, z, 0.13, 221, 0.14);
      for (let i = 0; i < 24; i++)
        support.box(steel, k * 4.1, 12 + i * 9, z, 1.7, 0.26, 0.38);
    }
    for (let i = 0; i < 6; i++) {
      const z = (i - 2.5) * 0.32;
      support.drum(steel, k * 3.37, 121, z, 0.047, 218, 8);
    }
  }
  for (const batch of [skin, frame, blades, light, support]) batch.finish();
}

// Saucer-shaped upper floors. Split the annulus at the shaft all the way down.
export function crown(root) {
  const fascia = new Skin(root, "Sky lounge and cantilever", {
    shine: 0.14,
    solid: true,
  });
  const blades = new Skin(root, "Twin sail masts", { shine: 0.16 });
  const beams = new Batch(root, "Observation deck trusses", { shine: 0.22 });
  const trim = new Batch(root, "Observation deck lights", { lit: true });
  const deck = new Batch(root, "Observation floor", { solid: true });
  const ring = (r, y, r2, y2, c, n = 80) => {
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n,
        b = (tau * (i + 1)) / n;
      fascia.face(
        c,
        arc(a, r, y),
        arc(b, r, y),
        arc(b, r2, y2),
        arc(a, r2, y2),
        [0.72, 0.72, 1, 1],
      );
    }
  };
  for (const [r, y, u, h, c] of [
    [6, 188, 13, 191, night],
    [13, 191, 22, 201, silver],
    [22, 201, 24, 202, snow],
    [24, 202, 24, 203, ink],
    [24, 203, 22, 203, steel],
    [22, 203, 24, 210, 0x28506a],
    [24, 210, 29, 212, snow],
    [29, 212, 29, 212.8, silver],
    [29, 212.8, 25, 213, ink],
    [25, 213, 27.8, 222, 0x25536b],
    [27.8, 222, 30, 223, night],
    [30, 223, 31, 224.4, snow],
    [31, 224.4, 31, 225.4, silver],
    [31, 225.4, 30.75, 226, steel],
  ])
    ring(r, y, u, h, c);
  for (let i = 0; i < 80; i++) {
    const a = (tau * i) / 80;
    beams.bar(silver, arc(a, 25, 213), arc(a, 27.8, 222), 0.24);
    beams.bar(steel, arc(a, 22, 203), arc(a, 24, 210), 0.16);
    if (i % 2 === 0)
      beams.bar(snow, arc(a, 12.6, 190), arc(a, 23.7, 201.9), 0.5);
    if (i % 3 === 0)
      beams.bar(brass, arc(a, 25, 213), arc(a + 0.076, 27.8, 222), 0.18);
  }
  for (const [r, y, c, h] of [
    [24.07, 202.45, teal, 0.32],
    [29.05, 212.1, ice, 0.26],
    [27.96, 222, amber, 0.4],
    [31.05, 225, ice, 0.22],
  ])
    trim.ring(c, y, r, 0.12, h);
  // Deck has a precise, square opening. A ring of radial panels meets its corners.
  const floor = new Skin(root, "Terrazzo skywalk", { solid: true });
  for (let i = 0; i < 80; i++) {
    const a = (tau * i) / 80,
      b = (tau * (i + 1)) / 80;
    const inner = (t) =>
      arc(t, 3.02 / Math.max(Math.abs(sin(t)), Math.abs(cos(t))), top);
    floor.face(
      i % 2 ? 0xb0bfc2 : 0xbac8c9,
      inner(a),
      arc(a, 30.8, top),
      arc(b, 30.8, top),
      inner(b),
      [0.68, 1, 1, 0.68],
    );
  }
  for (const k of sides) {
    // Fins rise above the deck, leaving the outer promenade and views open.
    for (let i = 0; i < 26; i++) {
      function edge(n, side, r) {
        const u = n / 26;
        return [
          k * (17.4 - 11.2 * u * u + r * (1 - u * 0.88)),
          top + 27.5 * u,
          side * (6.8 - 6.5 * u) + 8 * u,
        ];
      }
      for (const side of sides) {
        blades.face(
          silver,
          edge(i, side, 0),
          edge(i, side, 2),
          edge(i + 1, side, 2),
          edge(i + 1, side, 0),
        );
        trim.bar(teal, edge(i, side, 2), edge(i + 1, side, 2), 0.13);
      }
      for (const r of [0, 2])
        blades.face(
          r ? snow : steel,
          edge(i, -1, r),
          edge(i, 1, r),
          edge(i + 1, 1, r),
          edge(i + 1, -1, r),
        );
    }
    // Recessed seams express the taper and scale of the two upper fins.
    for (let j = 1; j < 12; j++) {
      const u = j / 13;
      const x = k * (17.4 - 11.2 * u * u + 2.035 * (1 - u * 0.88));
      beams.box(steel, x, top + 27.5 * u, 8 * u, 0.055, 0.066, 13.54 - 13 * u);
    }
    trim.drum(0xff4325, k * 6.28, 253.7, 8, 0.17, 0.37, 12);
    deck.box(steel, 18.35 * k, 226.38, 0, 2.3, 0.76, 13.9);
  }
  for (const m of [fascia, beams, blades, trim, floor, deck]) m.finish();
}

export function plaza(root) {
  const steps = new Batch(root, "Entry stairs and terraces", { solid: true }),
    body = new Batch(root, "Pavilion · alabaster and basalt", { shine: 0.12 }),
    pool = new Batch(root, "Reflection pools", { shine: 0.25 }),
    plants = new Batch(root, "Coastal pine garden"),
    trim = new Batch(root, "Plaza wayfinding", { lit: true });
  let seed = 98;
  const rand = () =>
    ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Entry terrace and full-width intermediate landings.
  steps.box(steel, 0, 0.9, 41.05, 22, 1.8, 10.1);
  steps.box(silver, 0, 1.9, 41.05, 22, 0.2, 10.1);
  for (let i = 0; i < 10; i++)
    steps.box(steel, 0, 0.1 + i * 0.2, 49.805 - i * 0.39, 15, 0.2, 0.39);
  for (let i = 0; i < 40; i++) {
    const y = 2 + (i + 1) * 0.25,
      z = 36 - (i + 0.5) * 0.56;
    steps.box(i % 2 ? silver : 0xaebdc2, 0, y - 0.15, z, 11, 0.3, 0.562);
    body.box(night, 0, y - 0.13, z + 0.28, 11, 0.21, 0.014);
    if (i % 4 === 0) trim.box(ice, 0, y - 0.035, z + 0.293, 10.94, 0.03, 0.02);
  }
  steps.box(steel, 0, 6, 8.31, 15, 12, 10.58);
  for (const k of sides) {
    steps.box(night, k * 6.7, 6, 0, 7.35, 12, 9);
    body.box(ink, k * 13, 3.5, 2, 18, 7, 31);
    for (let j = 0; j < 7; j++) {
      body.box(
        j % 2 ? steel : night,
        k * 6.18,
        1.04 + j * 0.69,
        23 - j * 1.7,
        1.32,
        2 + j * 1.37,
        27 - j * 3.1,
      );
    }
    body.bar(snow, [k * 6.08, 2.32, 36.5], [k * 6.08, 12.63, 13.4], 1.09);
    for (let j = 0; j <= 10; j++) {
      body.box(steel, k * 5.27, 2.57 + j, 36 - j * 2.24, 0.074, 1.16, 0.095);
    }
    for (const [h, w, c] of [
      [1.17, 0.11, night],
      [1.08, 0.045, ice],
      [0.63, 0.04, silver],
    ])
      (c === ice ? trim : body).bar(
        c,
        [k * 5.27, 2 + h, 36],
        [k * 5.27, 12 + h, 13.6],
        w,
      );
    for (let i = 0; i < 3; i++) {
      body.box(
        i === 0 ? snow : night,
        k * (5.43 + i * 0.39),
        2.01,
        40,
        0.32,
        0.024,
        8,
      );
      trim.box(
        i === 1 ? teal : ice,
        k * (5.43 + i * 0.39),
        2.04,
        40,
        0.035,
        0.018,
        8,
      );
    }
    for (let j = 0; j < 8; j++) {
      body.box(steel, k * 4.2, 12.009, 3.66 + 1.31 * j, 2.5, 0.018, 1.27);
      body.box(0xa6b7b8, k * 1.47, 12.01, 3.66 + 1.31 * j, 2.88, 0.02, 1.27);
    }
    trim.box(ice, k * 2.95, 12.028, 8.23, 0.06, 0.035, 10.4);
    body.box(snow, k * 4.75, 15.6, 6.4, 1.02, 7.2, 2.2);
    body.box(ink, k * 4.68, 15.6, 7.53, 0.7, 7.2, 0.19);
    trim.box(teal, k * 4.68, 15.6, 7.64, 0.095, 6.61, 0.04);
    // Long reflecting pools, floating steps and a planted outer edge.
    for (const s of sides) {
      const x = k * 26,
        z = s * 31;
      steps.box(silver, x, 0.26, z, 29, 0.52, 30);
      pool.box(0x137485, x, 0.535, z, 28, 0.05, 29);
      for (let i = 0; i < 82; i++) {
        const xx = x + rand() * 25 - 12.5,
          zz = z + rand() * 28 - 14;
        pool.box(
          rand() < 0.28 ? 0x4196a2 : 0x28808b,
          xx,
          0.57,
          zz,
          0.35 + rand() * 2,
          0.01,
          0.05 + rand() * 0.16,
        );
      }
      for (let i = 0; i < 6; i++) {
        steps.box(
          snow,
          x + k * (4.2 + i * 0.5),
          0.42,
          z - 12 + i * 4,
          4.5,
          0.84,
          3.76,
        );
      }
    }
    for (let i = -4; i <= 4; i++) {
      const x = k * (43 + rand() * 1.2),
        z = i * 10;
      steps.box(steel, k * 44, 0.45, z, 6, 0.9, 10);
      plants.box(0x426055, k * 44, 0.99, z, 5.65, 0.22, 9.97);
      const h = 5 + rand() * 6;
      plants.drum(0x693e2a, x, h * 0.34, z, 0.21, h * 0.63, 9, 0.45);
      plants.drum(0x2b5343, x, 1.11, z, 2.7, 0.14, 12, 1, 2.24);
      for (let j = 0; j < 10; j++) {
        const a = j * 2.4,
          w = h * (0.218 - j * 0.012),
          q = w * 0.32;
        plants.stone(
          [0x1f5041, 0x2a614c, 0x33705a, 0x568263][j >> 2],
          x + q * sin(a),
          h * (0.46 + 0.057 * j),
          z + q * cos(a),
          w,
          h * 0.13,
          w * 0.78,
          a,
        );
      }
      for (let j = 0; j < 6; j++) {
        const x0 = k * (42 + rand() * 3),
          z0 = z + rand() * 7 - 3.5;
        plants.stone(
          j % 3 === 0 ? 0x778588 : 0x679259,
          x0,
          1.18,
          z0,
          0.5 + rand(),
          0.25 + rand() * 0.5,
          0.8,
          rand(),
        );
      }
    }
    steps.box(0x9dadaf, k * 28, 0.39, 0, 39, 0.78, 10);
    for (let j = 0; j < 9; j++) {
      body.box(0x6c7777, k * (15 + j * 3.82), 0.791, 0, 0.04, 0.022, 9.98);
      for (const s of sides)
        trim.box(ice, k * (15 + j * 3.82), 0.82, s * 4.62, 3.27, 0.04, 0.06);
    }
  }
  body.box(snow, 0, 19.48, 5.5, 14.2, 1.52, 4.88);
  body.box(ink, 0, 19.38, 7.99, 12.94, 1.36, 0.22);
  sign(trim, "SOVEREIGN", 0, 19.09, 8.125, 0.55);
  trim.box(amber, 0, 18.65, 7.74, 12.47, 0.084, 0.08);
  for (let i = 0; i < 3; i++)
    for (const k of sides)
      trim.bar(
        teal,
        [0, 12.055, 5.9 + i * 2],
        [k * 0.82, 12.055, 6.45 + i * 2],
        0.109,
      );
  for (const m of [steps, body, pool, plants, trim]) m.finish();
}
