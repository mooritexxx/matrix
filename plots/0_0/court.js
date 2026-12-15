// Royal Citadel · the throne hall, crown lift and open-air observatory.
import * as T from "three";

const { sin, cos, PI } = Math,
  turn = 2 * PI,
  D = PI / 4,
  sides = [-1, 1];
const hall = 11.85,
  roof = 101,
  liftX = 8.6,
  liftZ = -8.6,
  half = 2.9;
const aqua = 0x55fff0,
  teal = 0x106583,
  glacier = 0xe4fffa;

// The Spire was founded on world day one. Record the directions in which
// a neighbouring simulation has ever answered, even if it later goes quiet.
export function advance({ day = 1, state, neighbours = {} } = {}) {
  let beacons = (state?.beacons ?? 0) & 255;
  for (let i = 0; i < 8; i++) {
    const key = Math.round(sin(i * D)) + "_" + Math.round(cos(i * D));
    if (neighbours[key] != null) beacons |= 1 << i;
  }
  return { reign: Math.max(day, state?.reign ?? 1), beacons };
}

// A small engraved alphabet. Coordinates in an em are measured from its foot.
const glyphs = {
  A: "00 24 40/12 32",
  C: "44 14 03 01 10 40",
  D: "00 04 24 43 41 20 00",
  E: "44 04 00 40/02 32",
  F: "44 04 00/02 32",
  G: "44 14 03 01 10 40 42 22",
  H: "00 04/40 44/02 42",
  I: "10 30/20 24/14 34",
  L: "04 00 40",
  N: "00 04 40 44",
  O: "10 01 03 14 34 43 41 30 10",
  P: "00 04 34 43 32 02",
  R: "00 04 34 43 32 02/22 40",
  S: "43 34 14 03 12 32 41 30 10 01",
  T: "04 44/24 20",
  U: "04 01 10 30 41 44",
  V: "04 20 44",
  W: "04 10 22 30 44",
  Y: "04 22 44/22 20",
  0: "10 01 03 14 34 43 41 30 10",
  1: "13 24 20/10 30",
  2: "03 14 34 43 00 40",
  3: "04 44 22 41 30 00",
  4: "34 02 42/34 30",
  5: "44 04 02 32 41 30 00",
  6: "44 14 03 01 10 30 41 32 02",
  7: "04 44 10",
  8: "12 03 14 34 43 32 12 01 10 30 41 32",
  9: "34 43 32 12 03 14 34 43 40",
};

export function court(root, world, pieces) {
  const {
    Surface,
    basis,
    p,
    polar,
    drum,
    block,
    panel,
    strip,
    lozenge,
    ink,
    night,
    basalt,
    slate,
    edge,
    copper,
    bronze,
    amber,
    gold,
    silk,
    light,
    wine,
    red,
    scarlet,
    rose,
    gilt,
    ruby,
  } = pieces;
  const day = world.state?.reign ?? world.day ?? 1;
  const signals = world.state?.beacons ?? 0;
  const stone = new Surface(),
    paint = new Surface(),
    inlay = new Surface(),
    lamps = new Surface();
  // Local +Z faces the main entrance. Rotating each feature before batching
  // preserves the original sightline through both pairs of wings.
  function frame(x = 0, z = 0, a = 0) {
    basis(D + a, (x + z) * Math.SQRT1_2, (z - x) * Math.SQRT1_2);
  }
  function type(s, word, y, z, unit, c, x = 0) {
    const left = x - ((word.length * 6 - 2) * unit) / 2;
    for (let i = 0; i < word.length; i++) {
      if (word[i] === " ") continue;
      for (const path of glyphs[word[i]].split("/")) {
        strip(
          s,
          c,
          z,
          0.62 * unit,
          ...path
            .split(" ")
            .map(([u, v]) => [left + (6 * i + Number(u)) * unit, y + v * unit]),
        );
      }
    }
  }
  function tile(s, c, l, r, b, f, y) {
    s.face(c, p(l, y, b), p(l, y, f), p(r, y, f), p(r, y, b));
  }
  function floorBand(s, c, r, w, y, n = 40) {
    for (let i = 0; i < n; i++) {
      const a = (i * turn) / n,
        b = ((i + 1) * turn) / n;
      s.face(
        c,
        polar(r, y, a),
        polar(r, y, b),
        polar(r - w, y, b),
        polar(r - w, y, a),
      );
    }
  }
  function star(s, n, r, u, v, y) {
    for (let i = 0; i < n; i++) {
      const a = (turn * i) / n;
      const tip = polar(i % 2 ? u : r, y, a),
        mid = polar(v * 0.4, y, a);
      for (const k of sides)
        s.face(k > 0 ? bronze : silk, tip, mid, polar(v, y, a + (k * PI) / n));
    }
  }
  // Four rectangles leave a true aperture in both the ceiling and upper
  // floor. The two corner points of each octant lie on the same circle.
  function deck(r, y, c) {
    const w = r * Math.tan(PI / 8);
    const inner = liftX + half,
      start = liftX - half;
    tile(stone, c, -inner, start, -inner, inner, y);
    tile(stone, c, start, inner, -start, inner, y);
    for (let i = 0; i < 4; i++) {
      frame(0, 0, (i * PI) / 2);
      stone.face(
        c,
        p(-inner, y, inner),
        p(-w, y, r),
        p(w, y, r),
        p(inner, y, inner),
      );
      stone.face(c, p(inner, y, inner), p(w, y, r), p(r, y, w));
    }
    frame();
  }

  function palace() {
    frame();
    deck(18.8, 31.4, night);
    // Inlaid pavement and a cross of red velvet guiding all four entrances.
    for (let j = -6; j < 6; j++)
      for (let i = -6; i < 6; i++) {
        if (Math.abs(i + 0.5) + Math.abs(j + 0.5) > 8.5) continue;
        const c = (i + j) % 2 ? 0x242440 : 0x17192f;
        tile(
          paint,
          [c, c, basalt, night],
          i * 2.7,
          i * 2.7 + 2.66,
          j * 2.7,
          j * 2.7 + 2.66,
          11.79,
        );
      }
    for (let i = 0; i < 4; i++) {
      frame(0, 0, (i * PI) / 2);
      tile(paint, [wine, red, red, wine], -3.8, 3.8, 3.8, 21.26, hall);
      for (const k of sides) {
        for (const [x, w, c] of [
          [3.37, 0.105, gold],
          [3.1, 0.034, amber],
          [3.67, 0.045, silk],
        ])
          tile(inlay, c, k * x - w, k * x + w, 3.8, 21.24, 11.87);
        for (let j = 0; j < 11; j++) {
          const x = k * 2.73,
            z = 4.6 + 1.54 * j;
          inlay.face(
            amber,
            p(x, 11.88, z + 0.48),
            p(x + 0.15, 11.88, z),
            p(x, 11.88, z - 0.48),
            p(x - 0.15, 11.88, z),
          );
        }
      }
      for (const k of sides) {
        block(stone, 5.82 * k, 16.19, 1.62, 0.55, 11.76, 31.4, slate);
        panel(paint, amber, 5.82 * k, 15.88, 0.18, 11.85, 31.4);
      }
      block(stone, 0, 16.1, 10, 0.42, lintelHeight, 31.4, basalt);
      for (let n = 0; n < 3; n++) {
        block(
          paint,
          0,
          16.04,
          10.8,
          0.48,
          25.8 + n * 0.44,
          26.04 + n * 0.44,
          n % 2 ? bronze : gold,
        );
      }
    }
    frame();
    tile(paint, wine, -3.8, 3.8, -3.8, 3.8, hall);
    frame(0, 8.2);
    floorBand(inlay, gold, 2.4, 0.073, 11.87);
    floorBand(inlay, amber, 2.21, 0.036, 11.87);
    star(inlay, 16, 2.95, 1.94, 1.28, 11.89);
    floorBand(inlay, light, 0.65, 0.12, 11.9, 12);

    // Gilded stained-glass lancets on the diagonal faces.
    for (let i = 0; i < 4; i++) {
      frame(0, 0, D + (i * PI) / 2);
      panel(stone, basalt, 0, 16.38, 13.6, 11.75, 31.5);
      if (i !== 1)
        for (const x of [-4.2, 0, 4.2]) {
          for (const [w, h, z, c] of [
            [1.93, 29.6, 16.31, ink],
            [1.72, 29.1, 16.27, amber],
            [1.53, 28.5, 16.2, 0x203354],
          ]) {
            paint.face(
              c,
              p(x - w, 13, z),
              p(x + w, 13, z),
              p(x + w, 25, z),
              p(x, h, z),
              p(x - w, 25, z),
            );
          }
          for (let j = 0; j < 4; j++) {
            const y = 15.05 + j * 3.1;
            lozenge(inlay, x, y, 16.14, 1.46, 1.89, -0.08, [
              gold,
              amber,
              bronze,
              silk,
            ]);
            lozenge(
              lamps,
              x,
              y,
              16.02,
              1.25,
              1.6,
              -0.08,
              j % 2
                ? [rose, scarlet, wine, red]
                : [aqua, teal, 0x1c5184, glacier],
            );
          }
          lozenge(inlay, x, 26.32, 16.08, 0.8, 1.55, -0.17, gilt);
        }
      for (const x of sides) {
        const a = D + (i * PI) / 2;
        frame(
          5.91 * x * cos(a) + 14.95 * sin(a),
          14.95 * cos(a) - 5.91 * x * sin(a),
        );
        drum(stone, 8, 1.13, 1.13, 11.76, 13, night, slate);
        drum(paint, 8, 1.05, 0.84, 13, 13.68, bronze, gold);
        drum(stone, 8, 0.84, 0.78, 13.68, 28, slate);
        drum(paint, 8, 0.85, 1.48, 28, 29, [bronze, amber, silk, gold], gold);
        drum(stone, 8, 1.42, 1.9, 29, 31.45, basalt);
        for (const y of [14, 26.8, 27.52])
          drum(paint, 8, 0.91, 0.91, y, y + 0.19, gold);
      }
    }
    frame();
    for (const [r, w] of [
      [4.4, 0.2],
      [6.4, 0.08],
      [7.5, 0.23],
    ])
      floorBand(inlay, amber, r, w, 31.3);
    star(inlay, 24, 7.5, 6.2, 3.5, 31.25);
    drum(paint, 16, 2.25, 1.35, 30.85, 31.39, amber);
    drum(lamps, 16, 1.1, 2.25, 29.6, 30.85, [light, silk, gold, amber], light);
    for (let i = 0; i < 16; i++) {
      const a = (turn * i) / 16;
      frame(0, 0, a);
      panel(inlay, amber, 0, 6.35, 0.066, 26.47, 31.3);
      lozenge(lamps, 0, 26.12, 6.35, 0.35, 1.21, 0.26, [
        light,
        gold,
        amber,
        silk,
      ]);
    }
  }
  const lintelHeight = 26;

  function throne() {
    // Shallow octagonal dais, with the throne deliberately off the crossing.
    frame(0, -2.75);
    for (let i = 0; i < 4; i++) {
      const r = 5.65 - i * 0.6,
        y = hall + i * 0.35;
      drum(stone, 8, r, r, y - 0.12, y + 0.3, night);
      drum(
        paint,
        8,
        r + 0.025,
        r + 0.025,
        y + 0.3,
        y + 0.35,
        amber,
        i === 3 ? 0x28132c : basalt,
      );
      tile(inlay, red, -1.44, 1.44, r - 0.62, r + 0.03, y + 0.37);
    }
    // The sun behind the seat rises in alternating lengths of burnished gold.
    for (let i = 0; i <= 32; i++) {
      const a = ((i - 16) * PI) / 30,
        h = i % 4 === 0 ? 7.9 : i % 2 ? 5.86 : 6.86;
      const at = (r, t, z) => p(r * sin(t), 19 + r * cos(t), z);
      const end = at(h * (1 - 0.34 * sin(a) ** 2), a, -1.9),
        base = at(3.5, a, -1.45);
      for (const k of sides) {
        const l = at(4.2, a + 0.086 * k, -2.2);
        paint.face(
          k > 0 ? [silk, gold, amber] : [gold, bronze, copper],
          end,
          base,
          l,
        );
        paint.face(k > 0 ? bronze : amber, base, l, at(1.1, a, -2.1));
      }
    }
    for (let j = 0; j < 32; j++) {
      const a = (turn * j) / 32,
        b = (turn * (j + 1)) / 32;
      const at = (r, t) => p(r * sin(t), 19 + r * cos(t), -2.36);
      paint.face(amber, at(4.84, a), at(4.84, b), at(4.69, b), at(4.69, a));
    }
    block(stone, 0, 0, 4.69, 3.76, 13.25, 14.13, ink);
    block(paint, 0, 0, 4.85, 3.82, 14.12, 14.37, amber, silk);
    block(paint, 0, -0.04, 3.5, 3.49, 14.37, 14.91, wine, red);
    block(stone, 0, -1.46, 4.99, 0.69, 14.37, 20.92, night);
    for (const [w, h, z, c] of [
      [2.57, 24.22, -1.1, bronze],
      [2.35, 23.87, -1.01, silk],
      [2.17, 23.38, -0.95, ink],
      [1.89, 22.92, -0.93, gold],
      [1.75, 22.55, -0.88, wine],
    ]) {
      paint.face(
        c,
        p(-w, 14.74, z),
        p(w, 14.74, z),
        p(w, h - 3.4, z),
        p(0, h, z),
        p(-w, h - 3.4, z),
      );
    }
    for (let i = -4; i <= 4; i++) {
      const x = i * 0.36;
      panel(
        paint,
        [wine, wine, red, 0x890d35],
        x,
        -0.85,
        0.34,
        14.92,
        20.66 - Math.abs(x) * 0.91,
      );
      for (let j = 0; j < 4; j++)
        lozenge(
          inlay,
          x,
          15.62 + j * 0.83 + (i % 2) * 0.26,
          -0.82,
          0.062,
          0.095,
          0.045,
          gilt,
        );
    }
    lozenge(paint, 0, 20.09, -0.73, 1.15, 2, 0.35, gilt);
    lozenge(lamps, 0, 20.09, -0.34, 0.73, 1.48, 0.3, ruby, 0.42);
    for (const k of sides) {
      block(paint, k * 1.94, 0, 0.82, 3.5, 14.36, 15.6, bronze, gold);
      block(paint, k * 1.94, 0.04, 0.94, 3.61, 15.6, 15.82, gold, silk);
      block(paint, k * 1.94, 1.66, 0.97, 0.84, 13.45, 16.08, amber, gold);
      lozenge(inlay, k * 1.94, 14.91, 2.13, 0.42, 1.18, 0.19, [
        silk,
        bronze,
        copper,
        gold,
      ]);
      lozenge(inlay, k * 1.94, 14.91, 2.36, 0.22, 0.68, 0.18, ruby);
      for (let j = 0; j < 3; j++) {
        const x = k * (2.42 + 0.44 * j),
          h = 22.8 - j * 1.76;
        block(paint, x, -1.04, 0.39, 0.77, 13.35, h - 1.1, bronze, gold);
        panel(inlay, gold, x, -0.63, 0.2, 14.7, h - 1.1);
        lozenge(inlay, x, h - 1, -0.56, 0.52, 1.85, 0.39, gilt);
      }
      // Twin standards against the sun wheel.
      const x = k * 4.52;
      block(paint, x, -2.59, 2.28, 0.22, 21.55, 21.79, gold, silk);
      paint.face(
        [wine, wine, scarlet, red, red],
        p(x, 14.42, -2.6),
        p(x + 0.94, 15.68, -2.6),
        p(x + 0.94, 21.5, -2.6),
        p(x - 0.94, 21.5, -2.6),
        p(x - 0.94, 15.68, -2.6),
      );
      lozenge(inlay, x, 18.24, -2.56, 0.69, 2.25, 0.21, gilt);
    }
    // The reign is visible on the seat plinth and upstairs.
    panel(paint, ink, 0, 1.922, 2.98, 13.37, 14.08);
    type(
      inlay,
      "DAY " + String(day).padStart(3, "0"),
      13.57,
      1.951,
      0.067,
      silk,
    );
  }

  function brazier(x, z) {
    frame(x, z);
    drum(stone, 8, 0.79, 0.79, 11.78, 12.27, night, slate);
    drum(paint, 8, 0.72, 0.39, 12.27, 12.67, bronze, gold);
    drum(stone, 8, 0.37, 0.33, 12.67, 14.54, slate);
    drum(paint, 8, 0.42, 1.02, 14.52, 15.17, bronze, gold);
    drum(paint, 8, 1, 1, 15.17, 15.29, silk, ink);
    for (let i = 0; i < 8; i++) {
      frame(x, z, i * D);
      const h = 16.6 + 0.48 * sin(4 * i);
      lamps.face(
        [scarlet, silk, amber],
        p(-0.43, 15.3, 0.57),
        p(0.43, 15.3, 0.57),
        p(0.24, h, 0.69),
      );
      lamps.face(
        [amber, light, light],
        p(-0.33, 15.31, 0.35),
        p(0.33, 15.31, 0.35),
        p(-0.12, h + 0.54, 0.02),
      );
      lozenge(inlay, 0, 14.98, 0.96, 0.16, 0.44, 0.12, gilt);
    }
    // Radial colour gradients stand in for reflected amber on the tiles.
    for (let i = 0; i < 12; i++) {
      const a = (i * turn) / 12,
        b = ((i + 1) * turn) / 12;
      inlay.face(
        [0x8f4121, 0x29213c, 0x29213c],
        p(0, 11.804, 0),
        polar(1.83, 11.804, a),
        polar(1.83, 11.804, b),
      );
    }
  }

  function observatory() {
    frame();
    deck(22.5, roof, basalt);
    // Eight astronomical stations look out over Genesis. Their crest gems
    // light permanently as neighbouring plots publish their first state.
    for (let i = 0; i < 8; i++) {
      const a = i * D;
      basis(a);
      block(stone, 0, 21.4, 17.8, 0.95, 101, 101.63, night, slate);
      block(paint, 0, 21.4, 17.88, 0.98, 101.63, 101.74, amber, silk);
      block(paint, 0, 21.4, 17.88, 0.31, 102.19, 102.31, bronze, gold);
      const lit = signals & (1 << i);
      for (const k of sides) {
        block(stone, k * 4.1, 21.4, 0.56, 0.74, 101.5, 102.52, night, slate);
        block(paint, k * 4.1, 21.4, 0.65, 0.78, 102.52, 102.65, gold, silk);
      }
      for (const k of sides) {
        const x = sin(a) * 18.53 + k * 4 * cos(a),
          z = cos(a) * 18.53 - k * 4 * sin(a);
        basis(a, x, z);
        drum(stone, 8, 0.86, 0.78, 101, 102, night, slate);
        drum(paint, 8, 0.8, 0.51, 102, 102.38, bronze, gold);
        drum(stone, 8, 0.49, 0.49, 102.38, 108, slate);
        drum(paint, 8, 0.53, 1.13, 108, 108.88, amber, silk);
        drum(lamps, 8, 0.73, 0.46, 108.88, 110.5, lit ? aqua : light);
        drum(paint, 8, 0.81, 0.03, 110.5, 112.5, [bronze, amber, silk, gold]);
        for (const y of [102.8, 107.48])
          drum(inlay, 8, 0.54, 0.54, y, y + 0.2, gold);
        lozenge(inlay, 0, 105, -0.56, 0.44, 1.65, -0.28, gilt);
      }
      basis(a);
      block(paint, 0, 18.53, 8.7, 0.74, 108.9, 109.35, bronze, gold);
      for (const k of sides) {
        strip(
          inlay,
          gold,
          18.27,
          0.23,
          [k * 4, 106.8],
          [k * 2.1, 108.8],
          [0, 109.1],
        );
        strip(
          inlay,
          amber,
          18.27,
          0.14,
          [k * 4, 106.1],
          [k * 1.6, 108.53],
          [0, 108.81],
        );
      }
      lozenge(inlay, 0, 108.42, 18.12, 0.9, 1.5, -0.4, gilt);
      lozenge(
        lamps,
        0,
        108.42,
        17.67,
        0.61,
        1.08,
        -0.28,
        lit ? [aqua, teal, teal, glacier] : ruby,
      );
    }
    frame();
    // Calendrical motif beneath the Heart, with a growing circuit
    // of thirty gold ticks and a new petal every week for the first 180 days.
    drum(stone, 32, 7.66, 7.66, 101, 101.29, night, night);
    drum(paint, 32, 7.7, 7.7, 101.29, 101.38, gold, ink);
    floorBand(inlay, amber, 7.17, 0.09, 101.39);
    floorBand(inlay, silk, 5.3, 0.08, 101.39);
    for (let i = 0; i < 30; i++) {
      const a = (i * turn) / 30;
      frame(0, 0, a);
      const c = i < 1 + ((day - 1) % 30) ? light : slate;
      inlay.face(
        c,
        p(-0.38, 101.41, 6.26),
        p(0, 101.41, 6.95),
        p(0.38, 101.41, 6.26),
        p(0, 101.41, 5.57),
      );
    }
    frame();
    star(inlay, 16, 5.28, 4.2, 2.68, 101.42);
    drum(paint, 16, 2.34, 2.34, 101.38, 101.8, bronze, gold);
    drum(stone, 16, 2.18, 1.21, 101.8, 103.09, basalt);
    drum(paint, 16, 1.28, 2.06, 103.09, 103.58, amber, silk);
    drum(lamps, 16, 1.82, 1.82, 103.58, 103.8, scarlet, light);
    for (let i = 0; i < Math.min(26, Math.ceil(day / 7)); i++) {
      frame(0, 0, (i * turn) / 26);
      lozenge(inlay, 0, 104, 2.03, 0.25, 1.32, 0.2, gilt);
    }
    frame();
    for (const k of sides) {
      const x = k * 3.98;
      block(paint, x, -5, 0.46, 0.46, 101, 107.2, bronze, gold);
      lozenge(inlay, x, 107, -4.74, 0.42, 1.15, 0.32, gilt);
    }
    block(stone, 0, -5, 8, 0.37, 105.8, 107.25, night);
    for (const y of [105.82, 107.22])
      panel(inlay, gold, 0, -4.77, 8, y, y + 0.054);
    type(
      inlay,
      "REIGN  " + String(day).padStart(3, "0"),
      106.24,
      -4.75,
      0.122,
      silk,
    );
  }

  // A caged lift is driven by the same local simulation as the doors. One
  // update never raises the floor as far as the 0.74 m automatic step.
  function elevator() {
    frame(liftX, liftZ);
    const cab = new Surface(),
      gate = new Surface(),
      screen = new Surface(),
      lower = new Surface();
    const frameWidth = half + 0.13;
    for (const k of sides) {
      block(stone, k * frameWidth, 0, 0.24, 6.15, hall, 103.44, night, slate);
      block(paint, k * frameWidth, 0, 0.29, 6.2, 103.44, 103.57, amber, silk);
      for (const z of [-2.76, 0, 2.76])
        block(paint, k * 2.88, z, 0.16, 0.18, hall, 103.44, bronze);
    }
    block(stone, 0, -frameWidth, 6.3, 0.26, hall, 103.44, basalt);
    block(stone, 0, frameWidth, 6.29, 0.23, 19.4, roof, night);
    for (const k of sides) {
      panel(inlay, gold, k * 2.7, -2.87, 0.11, 11.88, 103.4);
      panel(lamps, teal, k * 2.41, -2.87, 0.16, 11.88, 103.4);
      block(paint, k * 2.96, 3, 0.4, 0.63, hall, 19.55, bronze, gold);
      panel(lamps, aqua, k * 2.96, 3.34, 0.09, 12, 19.41);
    }
    for (let i = 0; i < 12; i++) {
      const y = 15.2 + 7.25 * i;
      for (const k of sides) {
        strip(inlay, amber, -2.83, 0.12, [k * 2.31, y], [0, y + 2.95]);
        strip(inlay, gold, -2.83, 0.12, [k * 2.31, y + 0.49], [0, y + 3.44]);
      }
      lozenge(lamps, 0, y + 1.01, -2.78, 0.68, 1.36, 0.16, [
        aqua,
        teal,
        teal,
        glacier,
      ]);
      panel(inlay, bronze, 0, 2.88, 5.77, y + 4.8, y + 5.17);
    }
    panel(paint, ink, 0, 3.17, 6.1, 17.07, 19.55);
    type(inlay, "CROWN", 18.4, 3.23, 0.169, silk);
    type(lamps, "LIFT", 17.38, 3.23, 0.173, aqua);
    for (const k of sides)
      strip(
        inlay,
        gold,
        3.25,
        0.065,
        [k * 2.33, 17.3],
        [k * 2.33, 18.26],
        [k * 2.75, 18.68],
      );
    // Blue guide from the right-hand aisle.
    frame();
    for (let i = 0; i < 5; i++) {
      const z = -4.9 + 2.3 * i;
      for (const k of sides) {
        const x = liftX + k * 1.01;
        inlay.face(
          aqua,
          p(liftX, 11.905, z - 0.57),
          p(x, 11.905, z + 0.22),
          p(x, 11.905, z + 0.52),
          p(liftX, 11.905, z - 0.27),
        );
      }
    }
    frame(liftX, liftZ);
    block(cab, 0, 0, 5.77, 5.77, -0.32, 0, amber, ink);
    floorBand(cab, gold, 2.59, 0.11, 0.015, 16);
    floorBand(cab, aqua, 2.35, 0.036, 0.015, 16);
    star(cab, 12, 2.17, 1.56, 0.86, 0.021);
    for (const k of sides) {
      block(cab, k * 2.52, -2.43, 0.31, 0.31, 0, 2.14, amber, gold);
      block(cab, k * 2.52, 0, 0.12, 4.91, 0.93, 1.05, bronze, gold);
      lozenge(cab, k * 2.52, 2.23, -2.43, 0.23, 0.56, 0.19, gilt);
    }
    block(cab, 0, -2.51, 4.74, 0.22, 0, 2.67, night, amber);
    for (const k of sides) panel(cab, gold, k * 2.26, -2.36, 0.054, 0.08, 2.6);
    lozenge(cab, 0, 1.45, -2.32, 0.52, 0.56, 0.13, gilt);
    lozenge(
      cab,
      0,
      1.45,
      -2.16,
      0.35,
      0.42,
      0.25,
      [aqua, teal, teal, glacier],
      0.15,
    );
    type(cab, "TAP TO RIDE", 2.16, -2.35, 0.055, light);

    for (const bar of [gate, screen, lower]) {
      block(bar, 0, 2.69, 5.65, 0.26, 0.02, 1.26, night, gold);
      for (const y of [0.1, 1.11])
        block(bar, 0, 2.69, 5.67, 0.28, y, y + 0.06, amber, gold);
      for (const k of sides)
        lozenge(bar, 0, 0.65, 2.69 + k * 0.16, 0.38, 0.47, k * 0.15, [
          aqua,
          teal,
          teal,
          glacier,
        ]);
    }
    for (const target of [lower, screen]) {
      type(target, "CALL", 0.49, 2.86, 0.069, light, -1.45);
      type(target, "LIFT", 0.49, 2.86, 0.069, light, 1.45);
    }
    const cabin = cab.finish(root, false, "Crown lift");
    const barrier = gate.finish(root, false, "Carriage rail");
    const rail = screen.finish(root, false, "Upper landing rail");
    const sill = lower.finish(root, false, "Lower landing rail");
    // Landing barriers sit just outside the lip, separate from the cab.
    for (const [mesh, y] of [
      [rail, roof],
      [sill, hall],
    ]) {
      mesh.position.set(0.41, y, 0.41);
    }
    let height = hall,
      target = hall;
    return {
      activate(u, y, v) {
        if (
          Math.abs(u - liftX) > 3.21 ||
          Math.abs(v - liftZ) > 3.58 ||
          y < 11.8
        )
          return false;
        if (target !== height) return true;
        const atTop = height === roof;
        const local = Math.abs(y - height) < 2.64;
        const call = atTop ? y < 14 : y > 100;
        if (local || call) target = atTop ? hall : roof;
        return true;
      },
      update(dt) {
        const delta = target - height;
        height += Math.sign(delta) * Math.min(Math.abs(delta), dt * 4.35, 0.52);
        cabin.position.y = barrier.position.y = height;
        barrier.visible = height !== target;
        rail.visible = height !== roof;
        sill.visible = height !== hall;
      },
    };
  }

  palace();
  throne();
  for (const k of sides) {
    brazier(4.8 * k, 4.98);
    brazier(5.26 * k, 11.88);
  }
  observatory();
  const car = elevator();
  stone.finish(root, true, "Palace walls, stairs and crown terrace");
  paint.finish(root, false, "Enamel, throne and bronze");
  inlay.finish(root, false, "Mosaics and inscriptions", true);
  const sparks = new Surface();
  for (let j = 0; j < 66; j++) {
    const a = j * 2.4;
    frame((2.5 + sin(j)) * sin(a), -2.1 + 2.4 * cos(a), a);
    const y = (j * 1.7) % 6.3;
    lozenge(sparks, 0, y, 0, 0.042, 0.15, 0.04, [light, amber, silk, gold]);
  }
  const motes = sparks.finish(root, false, "Throne sparks", true);
  const flames = lamps.finish(root, false, "Fire and glass", true);
  for (const [x, y, z, hue, power, radius] of [
    [0, 16.3, 2.35, 0xff9b45, 175, 18],
    [0, 106.2, 0, 0xff4762, 232, 24],
  ]) {
    frame();
    const light = new T.PointLight(hue, power, radius);
    light.position.set(...p(x, y, z));
    root.add(light);
  }
  return {
    activate: car.activate,
    update(t, dt, power) {
      car.update(dt);
      motes.visible = power > 0;
      motes.material.opacity = power;
      motes.position.y = 13.7 + 4.7 * power;
      flames.material.color.setRGB(
        0.96 + 0.04 * power,
        0.9 + 0.05 * sin(6 * t) + 0.05 * power,
        0.88 + 0.08 * cos(4 * t),
      );
    },
  };
}
