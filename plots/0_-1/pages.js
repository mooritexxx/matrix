import * as T from "three";
import { Batch } from "./draw.js";
import { wrap } from "./font.js";
import { banners, items, minutes } from "./corpus.js";
import { random } from "./graph.js";

const rng = random(1988);
export const TILE = 12.5; // eight of these cross the plot
export const LOW = 0.25;
// Every page is a group on the same ground. The floor takes its colour.
export function pages() {
  const out = [];
  function page(name, floor, make) {
    const group = new T.Group();
    group.name = name;
    const moving = [],
      variants = [],
      spots = [], // places a link can live: [x, height, z, heading, size, tilt]
      walls = [], // [x1, z1, x2, z2] of anything big enough to hide a link
      extra = { group }; // form: the only thing to press here. tiles: a moving floor.
    const add = (batch, px, x = 0, y = 0, z = 0, ry = 0, rx = 0) => {
      // Layers are a pixel apart, which is a metre or more on giant floor text.
      if (rx) for (const cell of batch.cells) cell[2] = 0;
      const m = batch.mesh(px);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, 0);
      group.add(m);
      return m;
    };
    make(add, moving, variants, walls, spots, extra);
    out.push({ name, group, floor, moving, variants, walls, spots, ...extra });
  }
  const flat = -Math.PI / 2;

  page("Stairs", "#008080", (add, moving, variants, walls, spots) => {
    spots.push([-29, 3, 18, 0.5, 1.6], [29, 3, 8, -0.6, 1.6], [0, 9, -29, 0, 2.2], [24, 33, -29, 0, 2.4], [-32, 2.5, -18, 0.6, 1.6], [14, 2, -12, -0.2, 1.2], [-22, 52, -29, 0, 2.4]);
    const say = (lines, color) => {
      const b = new Batch("Slogan", true);
      b.text(lines, 0, 30, color, { centre: true, depth: 2, z: 0 });
      return add(b, 2, 0, 14, -34);
    };
    variants.push(say(["WE HAVE", "ALREADY", "BEGUN"], "#ff99cc"), say(["THE", "STAIRS", "AGREE"], "#ffff00"), say(["PLEASE", "BE", "SEATED"], "#ff99cc"));
    const n = new Batch("Pensions notice");
    n.rect(-150, -34, 300, 68, "#ffffff");
    n.text(wrap("For enquiries about bannisters, write to Bannisters. All other enquiries about bannisters should be written to Other Bannisters, who are upstairs.", 46), -140, 26, "#000000");
    add(n, 1 / 8, -12, 4.5, -8);
    const again = new Batch("Slogan underfoot");
    again.text(["UPSTAIRS", "UPSTAIRS", "UPSTAIRS (2)"], 0, 15, "#00ffff", { centre: true });
    add(again, 1.25, 0, 0.16, 10, 0, flat);
    const dots = new Batch("Floor tiles");
    for (let x = -11; x <= 11; x++) for (let z = -11; z <= 11; z++) dots.rect(x * 4, z * 4, 1, 1, (x + z) % 2 ? "#006666" : "#33cccc");
    add(dots, 1, 0, 0.14, 0, 0, flat);
  });

  page("Table", "#c0c0c0", (add, moving, variants, walls, spots) => {
    const b = new Batch("Cells", true),
      t = new Batch("Cell contents");
    const words = ["n/a", "14", "yes", "14", "east", "0.6", "Pell", "-", "14", "(see 3)", "oats", "nil"];
    for (let r = 0; r < 7; r++)
      for (let c = 0; c < 7; c++) {
        const x = (c - 3) * 13,
          z = (r - 3) * 13,
          tall = rng() < 0.3 && !(c === 3 && r > 3) ? [4, 9, 30][(r + c) % 3] : 0;
        for (const [dx, dz, w, d] of [[0, -6, 12, 0.5], [0, 6, 12, 0.5], [-6, 0, 0.5, 12], [6, 0, 0.5, 12]])
          b.box(x + dx, tall / 2 + 0.375, z + dz, w, tall + 0.5, d, tall ? "#808080" : "#ffffff");
        // Links stand in the cells, or on top of the taller ones.
        if ((r * 7 + c) % 5 === 1 && Math.abs(c - 3) < 3) spots.push([x, tall + 2.5, z, -x / 40, 1.3]);
        if (tall) walls.push([x - 6, z - 6, x + 6, z + 6], [x - 6, z + 6, x + 6, z - 6]);
        t.text(words[(r * 5 + c * 3) % words.length], x * 8, -z * 8 + 4, r ? "#000000" : "#000080", { centre: true, size: 2 });
      }
    add(b, 1);
    add(t, 1 / 8, 0, 0.14, 0, 0, flat);
  });

  page("Rules", "#ffffff", (add, moving, variants, walls, spots) => {
    spots.push([0, 2.5, -34, 0, 1.1], [0, 2.5, 38, 0, 1.1], [0, 8, 2, 0, 1.1], [-27, 4, 6, 0.9, 2], [28, 5, -14, -0.9, 2], [-28, 12, -30, 0.6, 2.2]);
    const colours = ["#808080", "#000000", "#c0c0c0", "#ff0000", "#808080", "#0000ff"];
    for (const side of [-1, 1]) {
      const b = new Batch("Horizontal rules", true);
      for (let i = 0; i < 40; i++) b.box(0, 1 + i * 1.5, 0, 0.5, i % 7 === 3 ? 1 : 0.25, 88 - (i % 5) * 8, colours[i % 6]);
      add(b, 1, side * 7, 0, 0);
    }
    const g = new Batch("Rules across", true);
    for (let i = 0; i < 9; i++) g.box(0, 3.5 + (i % 3) * 2, -40 + i * 10, 13, 0.25, 0.25, colours[(i * 2) % 6]);
    moving.push({ mesh: add(g, 1), kind: "bob", by: 0.8 });
    const t = new Batch("End of section");
    t.text(["END OF SECTION", "START OF SECTION", "END OF SECTION"], 0, 15, "#000000", { centre: true });
    add(t, 1 / 8, 0, 6, -44);
  });

  page("Form", "#66cc33", (add, moving, variants, walls, spots, extra) => {
    const b = new Batch("A form");
    b.rect(-62, -52, 124, 104, "#c0c0c0");
    b.text(["FORM 9 (SHORT)", "", "[ ] left", "[x] other left", "[ ] both, in turn", "", "Reason: gravel", "", "       ( Send )"], -54, 46, "#000000");
    // The same again on the back, for anyone arriving from behind it.
    for (const [x, y, z, w, h, d, ink] of [...b.cells]) b.cells.push([z ? x : -x, y, -z - 0.1, -w, h, d, ink]);
    extra.form = { mesh: add(b, 1 / 16, 0, 3.6, -9), w: 7.75, h: 6.5 };
    const s = new Batch("Signpost", true);
    s.box(0, 9, 0, 0.25, 18, 0.25, "#ffffff").box(0, 18, 0, 3, 0.25, 0.25, "#ffffff");
    add(s, 1, 38, 0, -40);
    const t = new Batch("Mown grass");
    for (let i = -12; i < 12; i++) t.rect(i * 4, -48, 2, 96, "#339900");
    add(t, 1, 0, 0.14, 0, 0, flat);
  });

  page("Sentence", "#000080", (add, moving, variants, walls, spots) => {
    spots.push([-27, 3, -22, 0.6, 1.8], [27, 3, 14, -0.7, 1.8], [-26, 12, 18, 0.8, 2], [24, 4, -32, -0.4, 2], [0, 18, -40, 0, 2], [-2, 2, 30, 0, 1]);
    const say = (s, color) => {
      const b = new Batch("Sentence", true);
      b.text(s, 0, 7, color, { centre: true, depth: 1, z: 0 });
      const m = add(b, 0.875, 7, 1.125, 0, Math.PI / 2);
      return m;
    };
    variants.push(say("owing to the lake", "#ffffff"), say("which is why wool", "#00ff00"));
    const c = new Batch("Sentence, smaller", true);
    c.text("and that was only the porch", 0, 7, "#ffff00", { depth: 1, z: 0 });
    // Written upwards, from the floor.
    add(c, 0.75, -14, 0, -26).rotation.z = Math.PI / 2;
    const u = new Batch("Sentence, underneath");
    u.text(["see above", "see above", "see above", "see above", "see below"], 0, 24, "#3333cc", { centre: true });
    add(u, 1.5, 0, 0.16, 0, 0, flat);
    const d = new Batch("Sentence, continued", true);
    d.text("(porch not shown)", 0, 7, "#ff99cc", { centre: true, depth: 1, z: 0 });
    add(d, 0.875, 0, 24, -44);
  });

  page("List", "#ffffcc", (add, moving, variants, walls, spots) => {
    spots.push([31, 4, -10, -0.4, 1.8], [-31, 4, -6, 0.4, 1.8], [28, 26, -16, -0.3, 2.2], [-30, 2.5, 28, 0.8, 1.6], [30, 2.5, 26, -0.9, 1.6], [-30, 46, -16, 0.3, 2.4]);
    const b = new Batch("List");
    b.text(items, -72, 206, "#000000");
    for (let i = 0; i < items.length; i++) b.rect(-84, 200 - i * 10, 4, 4, i % 3 ? "#000000" : "#ff0000", 1);
    add(b, 3 / 8, 6, 2, -14);
    const h = new Batch("List, headings");
    h.text(["GRAVEL", "STRING", "GRAVEL", "EELS", "STRING", "GRAVEL"], 0, 60, "#ffcc66", { centre: true });
    add(h, 2, 0, 1, -44);
    for (const [s, x] of [["21. (removed)", -20], ["20. returned", 18]]) {
      const n = new Batch("List, overflow");
      n.rect(-44, -8, 88, 16, "#ffffff");
      n.text(s, 0, 4, "#cc0000", { centre: true });
      variants.push(add(n, 1 / 8, x, 1.4, 4));
    }
  });

  page("Banners", "#333333", (add, moving, variants, walls, spots) => {
    spots.push([-28, 4, 12, 0.6, 1.8, 0.12], [28, 8, -6, -0.6, 2, -0.1], [0, 3, -30, 0, 2], [-22, 24, -28, 0.3, 2.4, 0.1], [26, 3, 28, -0.9, 1.6], [4, 14, 4, 0, 1.5, -0.12]);
    const colours = [["#ff0000", "#ffff00"], ["#ffffff", "#0000ff"], ["#00ff00", "#000000"], ["#000080", "#ffffff"], ["#ffff00", "#ff0000"], ["#ff99cc", "#660066"]];
    banners.forEach((s, i) => {
      const [back, ink] = colours[i % 6];
      const b = new Batch("Banner");
      b.rect(-90, -12, 180, 24, ink, 0).rect(-88, -10, 176, 20, back, 1).text(s, 0, 4, ink, { centre: true, z: 2 });
      const a = (i * 2.4) % 6.28,
        r = 14 + (i % 4) * 6;
      const m = add(b, 1 / 12, Math.sin(a) * r, 3 + i * 2.75, -4 + Math.cos(a) * r, i % 2 ? 0.25 : -0.25);
      if (i % 3 === 0) moving.push({ mesh: m, kind: "bob", by: 0.6 });
    });
    [5, 1, 8, 3, 10, 0, 11, 6].forEach((k, i) => {
      const [back, ink] = colours[(k + 2) % 6];
      const b = new Batch("Banner, larger");
      b.rect(-90, -12, 180, 24, ink, 0).rect(-88, -10, 176, 20, back, 1).text(banners[k], 0, 4, ink, { centre: true, z: 2 });
      const m = add(b, [1 / 40, 1 / 4, 1 / 32, 1 / 5][i % 4], [-3, 6, 4, -14, 9, -18, -7, 20][i], [1.2, 26, 2, 9, 1.6, 44, 2.4, 16][i], [27, -40, 24, -30, 20, -42, 16, -36][i], (i % 3 - 1) * 0.2);
      if (i % 2) moving.push({ mesh: m, kind: "slide", by: 2 });
    });
  });

  page("Frames", "#808080", (add, moving, variants, walls, spots) => {
    spots.push([0, 3, -38, 0, 1.2], [-30, 3, 4, 0.7, 1.8], [34, 49, -19, -0.4, 2], [24, 3, 18, -0.8, 1.7], [0, 20, 6, 0, 1.4], [-28, 30, -26, 0.4, 2.2]);
    const colours = ["#c0c0c0", "#ffffff", "#808080", "#000000"];
    for (let k = 0; k < 7; k++) {
      const s = 44 - k * 6,
        b = new Batch("Frame", true),
        c = colours[k % 4];
      b.box(0, s, 0, s + 1, 1, 1, c).box(0, 0.5, 0, s + 1, 1, 1, c).box(-s / 2, s / 2, 0, 1, s, 1, c).box(s / 2, s / 2, 0, 1, s, 1, c);
      add(b, 1, k % 2 ? 1 : -1, 0.1, 26 - k * 10);
    }
    const bar = new Batch("Scroll bar", true);
    bar.box(0, 24, 0, 3, 48, 1, "#c0c0c0").box(0, 46, 0.5, 2.5, 2.5, 1, "#808080").box(0, 2, 0.5, 2.5, 2.5, 1, "#808080");
    add(bar, 1, 38, 0, -20);
    const thumb = new Batch("Scroll thumb", true).box(0, 0, 0, 2.5, 8, 2, "#ffffff");
    moving.push({ mesh: add(thumb, 1, 38, 24, -19.5), kind: "bob", by: 15 });
    const t = new Batch("Frame notice");
    t.text(["This frame is", "inside the", "other frame's", "opinion."], 0, 20, "#ffff00", { centre: true });
    add(t, 1 / 16, 0, 2.5, -40);
  });

  page("Map", "#99ccff", (add, moving, variants, walls, spots) => {
    spots.push([-30, 14, 20, 0.7, 1.8], [30, 15, 14, -0.7, 1.8], [0, 17, -32, 0, 2.2], [-32, 18, -26, 0.5, 2], [8, 13, 2, 0, 1.5], [28, 20, -34, -0.4, 2]);
    const land = new Batch("Regions", true);
    const colours = ["#ffcc99", "#ccff99", "#ffff99", "#ff9999", "#cc99ff"];
    let x = -8,
      z = 0;
    for (let i = 0; i < 420; i++) {
      const h = Math.max(0.25, Math.floor(rng() * 9) - 5 + (z < -5 ? 6 : 0));
      if (h > 1) walls.push([x * 4 - 2, z * 4 - 2, x * 4 + 2, z * 4 + 2], [x * 4 - 2, z * 4 + 2, x * 4 + 2, z * 4 - 2]);
      land.box(x * 4, h / 2 + 0.125, z * 4, 4, h, 4, colours[Math.floor(i / 42) % 5]);
      if (rng() < 0.5) x += rng() < 0.6 ? 1 : -1;
      else z += rng() < 0.5 ? 1 : -1;
      x = Math.max(-11, Math.min(11, x));
      z = Math.max(-11, Math.min(11, z));
    }
    add(land, 1);
    [["Upper Side", -22, 8, 16], ["Lower Side (upper)", 4, 14, -12], ["YOU ARE HERE", 20, 6, 10], ["YOU ARE HERE", -10, 10, -30], ["Not Hull", 28, 18, -28]].forEach(([s, px, h, pz], i) => {
      const b = new Batch("Map label");
      const w = s.length * 6 + 8;
      b.rect(-1, -h * 8 + 1, 2, h * 8 - 8, "#cc0000").rect(-w / 2, -8, w, 16, "#ffffff", 1).text(s, 0, 4, "#000000", { centre: true, z: 2 });
      const m = add(b, 1 / 8, px, h, pz);
      if (i === 2) moving.push({ mesh: m, kind: "slide", by: 12 });
    });
  });

  page("Ladders", "#996633", (add, moving, variants, walls, spots) => {
    spots.push([-13, 14, -13, 0, 1.3, 0.05], [12, 26, -19, 0, 1.6, -0.05], [-30, 8, 4.8, 0.3, 1.4], [30, 3, -38, -0.3, 2], [-34, 30, -35, 0.3, 2.2], [28, 2.5, 22, -0.8, 1.6]);
    for (const [x, z, h, c] of [[-13, -14, 120, "#ffffff"], [12, -20, 90, "#ffff00"], [-34, -36, 60, "#ff9999"], [30, -40, 140, "#99ccff"], [3, 8, 14, "#ffffff"], [-30, 4, 30, "#00ff00"]]) {
      const b = new Batch("Ladder", true);
      b.box(-3, h / 2, 0, 0.5, h, 0.5, c).box(3, h / 2, 0, 0.5, h, 0.5, c);
      for (let y = 2; y < h; y += 2) if (y % 26) b.box(0, y, 0, 6, 0.375, 0.375, c);
      const m = add(b, 1, x, h < 40 ? 9 : 0, z);
      // Some of them are on their way up. They come back.
      const [by, rate, phase] = { 60: [16, 0.31, 1], 140: [40, 0.17, 4], 14: [22, 0.23, 2.5], 30: [-8, 0.4, 0] }[h] ?? [];
      if (by) moving.push({ mesh: m, kind: "climb", by, rate, phase });
    }
    const t = new Batch("Ladder labels");
    t.rect(-128, -20, 100, 40, "#ffffff").text(["LADDER", "(first half)"], -78, 12, "#000000", { centre: true });
    t.rect(28, -20, 100, 40, "#ffffff").text(["LADDER", "(first half)"], 78, 12, "#000000", { centre: true });
    add(t, 1 / 8, 0, 3.5, -8);
  });

  page("Counter", "#000000", (add, moving, variants, walls, spots) => {
    spots.push([-26, 3, 16, 0.8, 1.8], [27, 3, 12, -0.8, 1.8], [0, 20, -30, 0, 2.2], [0, 2.5, -22, 0, 1.4], [-30, 20, -18, 0.6, 2], [24, 2.5, 32, -1, 1.5]);
    const digits = "0000004";
    [...digits].forEach((d, i) => {
      const b = new Batch("Digit", true);
      b.box(0, 0, -0.75, 7, 10, 0.5, "#222222").text(d, 0, 4, "#00ff00", { centre: true, depth: 0.5, z: 0 });
      const a = (i - 3) * 0.42;
      const m = add(b, 1.5, Math.sin(a) * 36, 9, 8 - Math.cos(a) * 36, -a);
      if (i === 6) moving.push({ mesh: m, kind: "roll", by: 0.35 });
    });
    const t = new Batch("Counter notice");
    t.text(["visitors since", "the other counter"], 0, 10, "#ffffff", { centre: true });
    add(t, 1 / 12, 0, 1.8, -8);
  });

  page("Wallpaper", "#ffccff", (add, moving, variants, walls, spots) => {
    spots.push([-27, 3, -8, 0.5, 1.8], [28, 3, 8, -0.7, 1.8], [0, 3, -30, 0, 1.8], [0, 30, -10, 0, 2.2], [-26, 3, 30, 0.9, 1.6], [24, 20, -32, -0.3, 2.2]);
    const art = ["..####..", ".#....#.", ".#....##", ".#....##", ".#....#.", "..####..", ".######."];
    for (let k = 0; k < 3; k++) {
      const b = new Batch("Wallpaper cups");
      for (let r = 0; r < 7; r++)
        for (let c = 0; c < 9; c++) {
          const ink = (r * 9 + c + k) % 11 === 4 ? "#ff6600" : (r + c) % 2 ? "#cc66cc" : "#9966cc";
          art.forEach((line, y) => {
            for (const run of line.matchAll(/#+/g)) b.rect((c - 4) * 14 + run.index - 4, 100 - r * 14 - y, run[0].length, 1, ink);
          });
        }
      const m = add(b, 0.6875, 0, 0, -42 + k * 22);
      if (k === 1) moving.push({ mesh: m, kind: "slide", by: 4 });
    }
    const t = new Batch("Wallpaper notice");
    t.rect(-70, -14, 140, 28, "#ffffff").text(["Cups shown larger", "than cups."], 0, 9, "#660066", { centre: true });
    add(t, 1 / 16, 3, 2, 12);
  });

  page("Minutes", "#cccc99", (add, moving, variants, walls, spots) => {
    spots.push([-22, 2, 2, 0.5, 1.4], [24, 2.5, -6, -0.3, 1.6], [-4, 2.5, -40, 0, 2.2], [7, 1.6, 21, -0.25, 0.9], [-32, 3, 30, 0.9, 1.8], [32, 3, 18, -0.9, 1.8]);
    minutes.forEach((s, i) => {
      const b = new Batch("Minutes");
      b.rect(-88, 0, 176, 200, "#000000", -1).rect(-87, 1, 174, 198, i === 2 ? "#ffffcc" : "#ffffff", 0);
      b.text(wrap(s, 26), -78, 188, "#000000");
      const px = [3 / 16, 1 / 8, 3 / 8, 1 / 16][i],
        x = [-28, 17, -4, 5.5][i],
        z = [-8, -14, -44, 18][i],
        ry = [0.5, -0.25, 0, -0.25][i];
      add(b, px, x, 0.15, z, ry);
      const dx = Math.cos(ry) * 88 * px,
        dz = -Math.sin(ry) * 88 * px;
      walls.push([x - dx, z - dz, x + dx, z + dz]);
    });
  });

  page("Lake", "#669966", (add, moving, variants, walls, spots) => {
    spots.push([0, 2.5, -14, 0, 1.8], [-32, 3, -34, 0.5, 2], [31, 3, 6, -0.7, 1.7], [-30, 2.5, 24, 0.8, 1.6], [8, 2.2, -42, 0, 2], [34, 3, -30, -0.6, 1.9]);
    const l = new Batch("The smaller lake");
    l.rect(-30, -18, 60, 36, "#0000ff").rect(-26, -22, 52, 44, "#0000ff");
    add(l, 1, 0, 0.14, -14, 0, flat);
    const w = new Batch("Waves");
    for (let r = 0; r < 9; r++) for (let c = 0; c < 8; c++) w.rect(-26 + c * 6 + (r % 2) * 3, -17 + r * 4, 2, 0.25, "#99ccff");
    moving.push({ mesh: add(w, 1, 0, 0.18, -14, 0, flat), kind: "slide", by: 1.5 });
    const t = new Batch("Lake sign");
    t.rect(-1, -40, 2, 40, "#663300").rect(-74, -4, 148, 32, "#ffffff", 1).text(["THE SMALLER LAKE", "(actual size)"], 0, 22, "#003300", { centre: true, z: 2 });
    add(t, 1 / 12, -8, 3.5, 13);
    const g = new Batch("Grass writing");
    g.text(["PLEASE KEEP", "OFF THE LAKE", "", "", "", "", "", "THE LAKE IS", "RESTING"], 0, 45, "#99cc99", { centre: true });
    add(g, 1, 0, 0.13, 0, 0, flat);
    const m = new Batch("The larger lake");
    m.rect(-24, -16, 48, 32, "#0000ff").text(["THE", "LARGER", "LAKE"], 0, 13, "#ffffff", { centre: true });
    add(m, 1 / 32, 6, 1.1, 14);
  });

  // Added last, because saved links refer to pages by number.
  page("Tiles", "#ffffff", (add, moving, variants, walls, spots, extra) => {
    // White boxes, darker down the sides, hung from the top face so that
    // whoever stands on one is carried smoothly.
    // Inside are unseen shelves, each within a step of the next. If a tile
    // comes up around someone, or past their feet as they land, they are
    // walked up to the top at once instead of being shut in.
    const box = new T.BoxGeometry(TILE, 1, TILE).translate(0, -0.5, 0);
    const at = [...box.attributes.position.array],
      facing = [...box.attributes.normal.array],
      index = [...box.index.array],
      e = TILE / 2 - 0.0625;
    for (let k = 1; k < 32; k++) {
      const n = at.length / 3;
      at.push(-e, -k / 32, -e, -e, -k / 32, e, e, -k / 32, e, e, -k / 32, -e);
      for (let j = 0; j < 4; j++) facing.push(0, 1, 0);
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    box.setAttribute("position", new T.Float32BufferAttribute(at, 3));
    box.setAttribute("normal", new T.Float32BufferAttribute(facing, 3));
    box.deleteAttribute("uv");
    box.setIndex(index);
    const up = box.attributes.normal,
      shade = [];
    for (let i = 0; i < up.count; i++) {
      const v = up.getY(i) > 0.5 ? 1 : up.getX(i) ? 0.625 : 0.4375;
      shade.push(v, v, v);
    }
    box.setAttribute("color", new T.Float32BufferAttribute(shade, 3));
    extra.tiles = [];
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        const m = new T.Mesh(box, new T.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }));
        m.name = "Tile";
        m.userData.collision = "solid";
        m.position.set((c - 3.5) * TILE, LOW, (r - 3.5) * TILE);
        m.scale.y = LOW;
        extra.group.add(m);
        extra.tiles.push({ mesh: m, low: LOW, high: LOW, rate: 0, phase: 0, h: LOW });
        // Links ride on tiles, one each, and never on the outermost.
        const { x, z } = m.position;
        if (r % 7 && c % 7) spots.push([x, 4, z, Math.atan2(-x, -z), 1.25]);
      }
  });
  return out;
}
