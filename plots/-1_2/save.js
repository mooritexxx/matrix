// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// Eight characters that hold what has been solved and how the machines stand. Anything half done starts again, and so do the
// five screens and their door, on purpose: whoever has the combination can set it again.
import { allowed, ARMS, drained, DRAINS, fresh, HEAT, pressed, settle, SHAPES, TEE, wake } from "./logic.js";
import { SOLVED } from "./wires.js";
export const KEYS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I, O, 0 or 1
export const LENGTH = 8;
const bits = (n, w) => Array.from({ length: w }, (_, i) => !!((n >> i) & 1));
const all = (n, make) => Array.from({ length: n }, (_, i) => make(i));
// Only what can happen is counted.
const POWER = all(128, (n) => { const [gen1, gen2, standby] = bits(n >> 4, 3); return { on: bits(n, 4), gen1, gen2, standby }; }).filter(allowed);
const TANK = all(12, (n) => ({ on: [], level: n >> 2, bottom: !!(n & 1), middle: !!(n & 2) })).filter((s) => { const was = s.level; settle(s); return s.level === was; });
const VALVES = all(256, (n) => [0, 2, 4, 6].map((k) => (n >> k) & 3)).find((valves) => pressed({ valves }));
// The gauges, the meter door and generator 2's panel come in that order, so few of the combinations can happen.
const LOFT = all(256, (n) => { const [meters, lowered, cover, hatch, ...dials] = bits(n, 8); return { meters, lowered, cover, hatch, dials }; }).filter((s) => (!s.meters || s.dials.every(Boolean)) && (!s.lowered || s.meters));
const same = (a, b) => a.every((v, i) => v === b[i]);
// Each part: how many values it has, which one this is, and how to put it back.
const parts = [
  [POWER.length, (s) => POWER.findIndex((p) => p.gen1 === s.gen1 && p.gen2 === s.gen2 && p.standby === s.standby && same(p.on, s.on)), (s, v) => { const { on, gen1, gen2, standby } = POWER[v]; Object.assign(s, { on: [...on], gen1, gen2, standby, panels: gen1 ? [...TEE] : [0, 0, 0, 0] }); }],
  [TANK.length, (s) => TANK.findIndex((p) => p.level === s.level && p.bottom === s.bottom && p.middle === s.middle), (s, v) => { const { level, bottom, middle } = TANK[v]; Object.assign(s, { level, bottom, middle }); }],
  [4, (s) => s.lift, (s, v) => (s.lift = v)],
  [4, (s) => s.drum, (s, v) => (s.drum = v)],
  ...[0, 1, 2].map((i) => [2, (s) => +s.bolts[i], (s, v) => (s.bolts[i] = !!v)]),
  [2, (s) => +s.gas, (s, v) => (s.gas = !!v)],
  [LOFT.length, (s) => LOFT.findIndex((p) => ["meters", "lowered", "cover", "hatch"].every((k) => p[k] === s[k]) && same(p.dials, s.dials)), (s, v) => { const { dials, ...rest } = LOFT[v]; Object.assign(s, rest, { dials: [...dials], wires: rest.cover ? [...SOLVED] : [0, 0, 0, 0, 0, 0, 0, 0], valves: rest.meters ? [...VALVES] : [0, 0, 0, 0] }); }],
];
// The boiler's dials count as solved once they are right, and it comes back lit if the gas is on too.
// Solved or not, and what solved means. Add new ones at the end: older codes then still work,
// with the new ones unsolved. Do not change the order, or anything above.
const puzzles = [
  [(s) => s.cupboard, (s) => { s.cupboard = true; s.shapes = [...SHAPES]; }],
  [(s) => same(s.heat, HEAT), (s) => { s.heat = [...HEAT]; s.fired = s.gas; }],
  [drained, (s) => { s.drains = DRAINS; s.drawn = true; }],
  [(s) => s.baths, (s) => (s.baths = true)],
  [(s) => s.filters, (s) => { s.filters = true; s.arms = [...ARMS]; }],
  [(s) => s.armed, (s) => (s.armed = true)],
  [(s) => s.breaker, (s) => (s.breaker = true)],
  [(s) => s.hoisted, (s) => (s.hoisted = true)],
  [(s) => s.gate, (s) => (s.gate = true)],
  [(s) => s.caged, (s) => (s.caged = true)], // in the place of a sliding sheet that is gone, so some older records have it set
  [(s) => s.tall, (s) => (s.tall = true)],
  [(s) => s.north, (s) => (s.north = true)],
];
for (const [is, solve] of puzzles) parts.push([2, (s) => +is(s), (s, v) => v && solve(s)]);
export const COUNT = parts.reduce((n, [size]) => n * size, 1);
// The first parts are the smallest digits, so that new ones go on the top.
export const pack = (s) => parts.reduceRight((n, [size, get]) => n * size + get(s), 0);
export function unpack(n) {
  const s = fresh();
  for (const [size, , set] of parts) { set(s, n % size); n = Math.floor(n / size); }
  return s;
}
// Shuffles all the forty-bit numbers, and back. Few of them mean anything, which is what catches mistakes in copying.
const HALF = 2 ** 20;
function stir(v, round) {
  let h = Math.imul(v + 1, 0x9e3779b1) ^ Math.imul(round + 31, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13), 0x27d4eb2f);
  return (h ^ (h >>> 16)) & (HALF - 1);
}
const ROUNDS = [0, 1, 2, 3, 4, 5];
export function save(s) {
  const n = pack(s);
  let a = Math.floor(n / HALF), b = n % HALF, out = "";
  for (const r of ROUNDS) [a, b] = [b, a ^ stir(b, r)];
  for (const half of [a, b]) for (let k = 15; k >= 0; k -= 5) out += KEYS[(half >> k) & 31];
  return out;
}
export function open(text) {
  const v = [...text].map((ch) => KEYS.indexOf(ch));
  if (v.length !== LENGTH || v.includes(-1)) return null;
  let [a, b] = [0, 4].map((i) => v.slice(i, i + 4).reduce((n, k) => n * 32 + k, 0));
  for (const r of [...ROUNDS].reverse()) [a, b] = [b ^ stir(a, r), a];
  const n = a * HALF + b;
  const s = n < COUNT ? unpack(n) : null;
  return s && (!s.gen2 || s.lowered) && (!s.breaker || s.cover) && (!s.hoisted || s.breaker) ? wake(s) : null; // generator 2 cannot run without its panel, nor the breaker be thrown with its cover shut, or the door beyond it be open without it
}
