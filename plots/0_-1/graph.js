import { frames, nouns } from "./corpus.js";
export const N = 15;
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = (rng, n) => Math.floor(rng() * n);

export function label([f, n]) {
  const s = frames[f].replace("_", nouns[n]);
  return s.length <= 18 ? s : nouns[n];
}
// One for each of the frames in the corpus, in the same order.
export const verbs = [
  "bring", "smaller", "reply", "more", "reply", "taller",
  "reply", "reply", "reply", "weight", "turn",
  "schools", "decline", "north", "reply", "second",
  "damp", "also", "crowd", "without", "reply", "scatter",
  "late", "reply", "floor", "rename",
];
// A few nouns do the same thing whatever is to be done about them.
export const special = { weather: "snow", variations: "spin", margarine: "yellow", applause: "jump" };
export function meaning([f, n]) {
  const noun = nouns[n];
  // A phrase that is too long is shown as the noun alone, and acts like it.
  const act = label([f, n]) === noun ? "bring" : verbs[f];
  return { noun, n, f: label([f, n]) === noun ? 0 : f, does: act === "reply" ? act : special[noun] ?? act };
}
function drift(old, rng) {
  // Change one half of the label and leave the other.
  for (let i = 0; i < 20; i++) {
    const next = rng() < 0.5 ? [pick(rng, frames.length), old[1]] : [old[0], pick(rng, nouns.length)];
    if (frames[next[0]].length - 1 + nouns[next[1]].length <= 18 && label(next) !== label(old)) return next;
  }
  return [0, pick(rng, nouns.length)];
}
function chord(rng, i) {
  return (i + 1 + pick(rng, N - 1)) % N;
}
// ring is a tour of every page. Whatever else changes, each page links to its
// neighbours on the tour, so every page can reach every other. Only the first
// of each pair of chords is used now, and slot not at all; saved states have both.
export function create(rng) {
  const g = { v: 1, ring: [...Array(N).keys()], chords: [], labels: [], slot: [] };
  for (let i = N - 1; i > 0; i--) {
    const j = pick(rng, i + 1);
    [g.ring[i], g.ring[j]] = [g.ring[j], g.ring[i]];
  }
  for (let i = 0; i < N; i++) {
    g.chords.push([chord(rng, i), chord(rng, i)]);
    g.slot.push(pick(rng, 3));
    const set = [];
    for (let k = 0; k < 3; k++) set.push(drift([0, pick(rng, nouns.length)], rng));
    g.labels.push(set);
    distinct(g, i, rng);
  }
  return g;
}
function distinct(g, i, rng) {
  const l = g.labels[i];
  for (let k = 1; k < 3; k++)
    while (l.slice(0, k).some((o) => label(o) === label(l[k]))) l[k] = drift(l[k], rng);
}
const whole = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
export function valid(g) {
  try {
    return (
      g.v === 1 &&
      g.ring.length === N &&
      new Set(g.ring).size === N &&
      g.ring.every((v) => whole(v, N)) &&
      [g.chords, g.labels, g.slot].every((a) => a.length === N) &&
      g.slot.every((v) => whole(v, 3)) &&
      g.chords.every((c, i) => c.length === 2 && c.every((v) => whole(v, N) && v !== i)) &&
      g.labels.every(
        (l) =>
          l.length === 3 &&
          l.every(([f, n]) => whole(f, frames.length) && whole(n, nouns.length)) &&
          new Set(l.map(label)).size === 3,
      )
    );
  } catch {
    return false;
  }
}
export const onward = (g, i) => g.ring[(g.ring.indexOf(i) + 1) % N];
export const back = (g, i) => g.ring[(g.ring.indexOf(i) + N - 1) % N];
// The three links on page i as [destination, label]: onward, back, and
// somewhere that is neither. The labels are for the buttons.
export function links(g, i) {
  const to = [onward(g, i), back(g, i)];
  let other = g.chords[i][0];
  while (other === i || to.includes(other)) other = (other + 1) % N;
  return [...to, other].map((d, k) => [d, label(g.labels[i][k])]);
}
// What changes when somebody leaves a room. The tour itself does not.
export function mutate(g, rng, near = pick(rng, N)) {
  for (const i of [near, pick(rng, N), pick(rng, N)]) {
    g.chords[i][0] = chord(rng, i);
    const k = pick(rng, 3);
    g.labels[i][k] = drift(g.labels[i][k], rng);
    distinct(g, i, rng);
  }
}
// What changes overnight: two rooms also trade places on the tour.
export function shuffle(g, rng) {
  const a = pick(rng, N),
    b = pick(rng, N);
  [g.ring[a], g.ring[b]] = [g.ring[b], g.ring[a]];
  mutate(g, rng);
}
// A saved graph from when there were fewer pages keeps everything it had.
// Each new page is let into the tour somewhere and given links of its own.
export function restore(old) {
  const g = JSON.parse(JSON.stringify(old ?? null));
  try {
    for (let i = g.ring.length; i < N; i++) {
      const rng = random(1988 + i);
      g.ring.splice(pick(rng, i + 1), 0, i);
      g.chords.push([pick(rng, i), pick(rng, i)]);
      g.slot.push(pick(rng, 3));
      g.labels.push([0, 1, 2].map(() => drift([0, pick(rng, nouns.length)], rng)));
      distinct(g, i, rng);
    }
  } catch {
    return create(random(1988));
  }
  return valid(g) ? g : create(random(1988));
}
// Once per published day the saved links drift from wherever they had got to.
export function advanceGraph(world) {
  const rng = random((world?.day ?? 0) * 104729 + 17);
  const g = restore(world?.state);
  for (let i = 0; i < 6; i++) shuffle(g, rng);
  return g;
}
