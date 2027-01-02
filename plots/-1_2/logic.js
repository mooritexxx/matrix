// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// The rules of the works. No graphics here: the solver uses this file too.
import { current, works } from "./wires.js";
export const LOADS = ["lift", "drum", "pump", "baths"];
export const fresh = () => ({
  lock: 1, // which airlock door is open: 0 outer, 1 inner, never both
  on: [false, false, false, false],
  panels: [0, 0, 0, 0], // left, middle, right, below: grey, then red to purple
  gen1: false, // the generators, which stay on once started
  gen2: false,
  lowered: false, // the second generator's panel, let down from the meter loft
  entry: "", // what has been pressed on it
  wires: [0, 0, 0, 0, 0, 0, 0, 0], // the junction boxes in the east landing
  cover: false, // over the breaker in the east landing
  breaker: false, // behind the cover in the east landing
  hoisted: false, // the door between the filters and the upper drum, which its button opens and shuts
  hatch: false, // starts at the third floor, over the clue; true when it is down at the second
  armed: false, // the generator's keypad, once the gantry shutter has been opened
  standby: false, // the third generator
  drum: 1, // quarter turns; the lower openings are at sides drum and drum + 1
  level: 1,
  bottom: false, // the two outlets of the tank
  middle: true,
  lift: 1,
  bolts: [false, false, false], // cellar to pumps, cellar stair, gantry stair
  valves: [0, 0, 0, 0],
  dials: [false, false, false, false], // which gauges have been lit, by the button beside each
  shown: 0, // how many times the lock on the valve room's door has been asked for its lights
  reply: null, // what has been pressed since, or null when it is not waiting for anything
  gate: false, // the valve room's door, which stays open once opened
  trapped: false, // in the trap in the cellar, at this moment
  presses: [], // which of the eight buttons in there have been pressed since, in order
  peep: false, // whether the shutter over the window in the east cellar is up
  north: false, // the gate to the north, which those buttons open for good
  caged: false, // whether the trap in the cellar, which only works once, has been got out of
  tall: false, // the sheet on the south of the drums: across the upper doorway, or, when true, let down across the lower
  meters: false, // the meter door, which stays open once opened
  shapes: [0, 0, 0, 0], // how far each wheel of the cupboard door's lock has been turned
  cupboard: false, // the door itself, which stays open once opened
  heat: [0, 0],
  gas: false,
  fired: false, // the boiler, lit with its button: only with the gas on and both dials right
  drains: 0,
  drawn: false, // the drawing beside the plan in the office, uncovered for good
  baths: false, // the door to the baths, which stays open once opened
  arms: [0, 0, 0, 0], // of the settling tanks, in eighths of a turn from north
  filters: false, // running, and then they stay so
  signs: [0, 0, 0, 0, 0], // the five screens by the door at the west end of the gallery: the symbol on each, from nothing
  tints: [0, 0, 0, 0, 0], // and its colour, from white
  store: false, // that door, which stays open once opened
  taps: false,
  code: "",
});
export const FEEDS = [[1, 1, 0, 0], [0, 1, 0, 2], [1, 0, 1, 0], [0, 0, 1, 1]]; // gauge by valve
export const MARKS = [4, 7, 3, 4];
export const DRAINS = 0b010010101001; // of the twelve places on the plan
export const HEAT = [4, 7], // the numbers on the airlock doors
  STANDBY = "582",
  FRIEZE = [2, 0, 3, 1], // shapes round the lower drum
  PLATE = 2; // how the drum stands in the picture on the shape lock
// The symbols round each wheel of that lock. Four of the ten are on the drum. Every one is on two wheels, so comparing
// the wheels does not tell which.
export const WHEELS = [[4, 0, 8, 3, 5], [6, 1, 3, 7, 8], [5, 1, 4, 9, 2], [7, 9, 0, 2, 6]];
export const SHAPES = WHEELS.map((wheel, side) => wheel.indexOf(FRIEZE[(side - PLATE + 4) % 4])); // the answer
// The lock on the valve room's door lights six of its eight buttons in turn, and they are to be pressed in the same order.
// Every time it is asked the order is another, so it has to be watched. No button comes twice running.
export const RUN = 6;
export function lights(n) {
  const out = []; let v = Math.imul(n + 1, 0x9e3779b1) >>> 0;
  while (out.length < RUN) { v = (Math.imul(v ^ (v >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0; const k = v >>> 29; if (k !== out.at(-1)) out.push(k); }
  return out;
}
// The five screens, as [symbol, colour]: see SIGNS and TINTS in screens.js.
export const STORE = [[1, 2], [3, 4], [2, 1], [5, 0], [4, 3]]; // yellow circle, purple plus, red upside-down T, white cross, blue triangle: the middle row of the five pieces
export const KINDS = 6, HUES = 5;
// Where there is to be nothing on a screen, its colour does not matter.
export const matched = (s) => STORE.every(([sign, tint], n) => s.signs[n] === sign && (!sign || s.tints[n] === tint));
// The way across the lobby floor, as [column, row] from the north west. It is drawn in the office.
export const FLOOR = [5, 9];
export const WAY = [[0, 4], [0, 5], [0, 6], [0, 7], [1, 7], [2, 7], [2, 6], [2, 5], [2, 4], [2, 3], [3, 3], [3, 2], [3, 1], [4, 1], [4, 2], [4, 3], [4, 4]].map(([c, r]) => r * FLOOR[0] + c);
// Treading on a plate adds it to the trail. Going straight back takes the last one off again.
export const tread = (trail, plate) => (plate === null ? [] : trail.at(-1) === plate ? trail : trail.at(-2) === plate ? trail.slice(0, -1) : [...trail, plate]);
export const arrived = (trail) => trail.length === WAY.length && (trail.every((p, i) => p === WAY[i]) || trail.every((p, i) => p === WAY.at(-1 - i)));
export const gauges = (s) => FEEDS.map((f) => f.reduce((n, k, i) => n + k * s.valves[i], 0));
export const pressed = (s) => gauges(s).every((g, i) => g === MARKS[i]);
export const shaped = (s) => s.shapes.every((k, side) => k === SHAPES[side]);
export const plotted = (s) => s.drains === DRAINS;
export const drained = (s) => s.drawn; // plotted, and the button beside it pressed
export const TEE = [6, 1, 3, 5]; // purple, red, yellow, and blue below
// Each generator feeds its own levers and no others: the first the lift or the drum, one at a time, the second the pump,
// the third the baths. Machines stay as they are without power, so a supply that could go anywhere would do for everything.
export const FED = [0, 0, 1, 2]; // by lever
export const running = (s) => [s.gen1, s.gen2, s.standby];
export const used = (s, g) => s.on.some((v, i) => v && FED[i] === g);
export const allowed = (s) => running(s).every((v, g) => s.on.filter((o, i) => o && FED[i] === g).length <= +v);
export const ARMS = [3, 6, 1, 4];
// The eight buttons in the chamber under the drums, from the left of the north arch clockwise, two to a side, and the colour that each lights up.
const PALETTE = ["red", "orange", "yellow", "green", "blue", "purple", "white", "black"];
export const CAGED = ["purple", "yellow", "black", "red", "green", "white", "orange", "blue"].map((c) => PALETTE.indexOf(c));
// STAND-IN: the order to press them in, until there is a real one and somewhere to find it.
export const CAGE = ["orange", "white", "yellow", "blue", "red", "black", "green", "purple"].map((c) => CAGED.indexOf(PALETTE.indexOf(c)));
export const tuned = (s) => s.heat.every((h, i) => h === HEAT[i]);
export const lit = (s) => s.fired && s.gas && tuned(s);
export const ready = (s) => lit(s) && s.filters && s.on[2] && s.on[3];
// Water rises while the pump runs, to the lowest open outlet, and otherwise only falls.
export function settle(s) {
  const out = s.bottom ? 0 : s.middle ? 1 : 2;
  s.level = s.on[2] ? out : Math.min(s.level, out);
}
// Records may only ever be read in the gatehouse. One made elsewhere could leave the drum turned away, with no supply
// and no way back to it.
// Coming back puts everyone in the gatehouse. Without the cellar bolt drawn, a drained or full
// tank could then never be reached again, so it goes back to how it was found.
export function wake(s) {
  if (s.north) { s.caged = true; s.presses = [...CAGE]; } // it is not there to be opened before
  if (s.meters) s.dials = [true, true, true, true];
  if (s.meters) s.gate = true; // the meter door is behind it
  if (s.gen2) s.lowered = true; // it cannot have been started otherwise
  if (!s.bolts[0]) Object.assign(s, { bottom: false, middle: true, level: 1 });
  return s;
}
export const lower = (s, side) => side === s.drum || side === (s.drum + 1) % 4;
export const upper = (s, side) => side % 2 === s.drum % 2;
// Rooms. H gatehouse, A airlock, G gallery, g the room at its west end, T float, L landing, e east landing, D lower drum, S switches,
// V way in to the valves, K valves, U pumps, J stairs beside them, u corner by the tank, W cellar, P pit, E east cellar, B boiler, C lift car, Y upper landing, F filters,
// b balcony, Q upper drum, O office, N gantry, M meters, R lobby, Z baths, i j k stairs.
export const portals = {
  outer: ["H", "A", (s) => s.lock === 0],
  inner: ["A", "G", (s) => s.lock === 1],
  float1S: ["G", "T", (s) => s.level === 1],
  float1W: ["L", "T", (s) => s.level === 1],
  float1E: ["e", "T", (s) => s.level === 1],
  float0N: ["u", "T", (s) => s.level === 0],
  float0E: ["E", "T", (s) => s.level === 0],
  float2W: ["Y", "T", (s) => s.level === 2],
  float2N: ["F", "T", (s) => s.level === 2],
  float2E: ["b", "T", (s) => s.level === 2],
  drumN: ["V", "D", (s) => lower(s, 0)],
  drumE: ["S", "D", (s) => lower(s, 1)],
  drumS: ["G", "D", (s) => lower(s, 2) && !s.tall],
  drumW: ["e", "D", (s) => lower(s, 3)],
  topN: ["F", "Q", (s) => upper(s, 0) && s.hoisted],
  topE: ["O", "Q", (s) => upper(s, 1)],
  topS: ["N", "Q", (s) => upper(s, 2) && s.tall],
  topW: ["b", "Q", (s) => upper(s, 3)],
  car0: ["W", "C", (s) => s.lift === 0],
  car1: ["L", "C", (s) => s.lift === 1],
  car2: ["Y", "C", (s) => s.lift === 2],
  car3: ["R", "C", (s) => s.lift === 3],
  pit: ["W", "P", (s) => s.lift !== 0],
  bolt0: ["W", "U", (s) => s.bolts[0]],
  bolt1: ["i", "G", (s) => s.bolts[1]],
  bolt2: ["N", "k", (s) => s.bolts[2]],
  stair0: ["E", "i", () => true],
  stair1: ["V", "J", () => true],
  stairs: ["U", "J", () => true],
  corner: ["U", "u", () => true],
  stair2: ["k", "G", () => true],
  store: ["G", "g", (s) => s.store],
  ladder: ["g", "h", () => true], // not in Matrix
  gate: ["V", "K", (s) => s.gate],
  meters: ["K", "M", (s) => s.meters],
  baths: ["R", "Z", (s) => s.baths],
  boiler: ["E", "B", (s) => s.cupboard],
};
// Controls: where they are, and what they do. A string returned is a refusal.
const DEAD = "No power.";
const send = (n) => (s) => {
  if (!s.on[0]) return DEAD;
  s.lift = n;
};
// The circuit in the east landing is fed from the lift's cable, and runs across the drum's face with the cross on it.
export const CROSS = FRIEZE.indexOf(1), bridged = (s) => (CROSS + s.drum) % 4 === 3;
// The same face also joins the two halves of the cable from the valve room's lock to its door, when it is turned to the north.
export const linked = (s) => (CROSS + s.drum) % 4 === 0;
export const circuit = (s) => current(s.wires, s.on[0], bridged(s));
// Through the breaker it goes on to the button of the door on the north of the drums, upstairs.
export const fed = (s) => s.breaker && works(s.wires, s.on[0], bridged(s));
const flip = (i) => (s) => {
  if (!s.on[i] && !running(s)[FED[i]]) return DEAD;
  s.on[i] = !s.on[i];
  settle(s);
};
// The lift and the drum share one switch. It starts in the middle, goes to whichever side is pressed, and after that only from one side to the other.
const change = (i) => (s) => {
  if (!running(s)[0]) return DEAD;
  const to = s.on[0] ? 1 : s.on[1] ? 0 : i;
  s.on[to] = true; s.on[1 - to] = false;
};
const turn = (s) => void (s.drum = (s.drum + 1) % 4);
const swap = (s) => void (s.lock = 1 - s.lock);
const bolt = (i) => (s) => (s.bolts[i] ? "Already drawn." : void (s.bolts[i] = true));
export const controls = {
  lockH: ["H", swap],
  lockA: ["A", swap],
  lockG: ["G", swap],
  motor: ["D", (s) => (s.on[1] ? turn(s) : DEAD)],
  bottom: ["W", (s) => { s.bottom = !s.bottom; settle(s); }],
  middle: ["M", (s) => { s.middle = !s.middle; settle(s); }],
  tall: ["G", (s) => void (s.tall = !s.tall)],
  gas: ["P", (s) => void ((s.gas = !s.gas), (s.fired = false))],
  ignite: ["B", (s) => {
    if (lit(s)) return "Already lit.";
    if (!s.gas) return "No gas.";
    if (!tuned(s)) return "Incorrect.";
    s.fired = true;
  }],
  bolt0: ["W", bolt(0)],
  bolt1: ["i", bolt(1)],
  bolt2: ["N", bolt(2)],
  watch: ["V", (s) => (!linked(s) ? DEAD : s.gate ? "Already open." : void (s.shown++, (s.reply = "")))],
  meters: ["K", (s) => (s.meters ? "Already open." : !s.dials.every(Boolean) ? "Gauges not lit." : pressed(s) ? void (s.meters = true) : "Pressures incorrect.")],
  cover: ["e", (s) => {
    if (s.cover) return "Already open.";
    if (!circuit(s).motor) return "No power.";
    if (!works(s.wires, s.on[0], bridged(s))) return "Relays not closed.";
    s.cover = true;
  }],
  hoist: ["F", (s) => (fed(s) ? void (s.hoisted = !s.hoisted) : DEAD)],
  breaker: ["e", (s) => (!s.cover ? "Cover closed." : s.breaker ? "Circuit complete." : void (s.breaker = true))],
  sweep: ["N", () => {}], // lights a row of the empty grid at the east end of the gantry, and changes nothing
  hatch: ["R", (s) => void (s.hatch = !s.hatch)],
  cupboard: ["E", (s) => (s.cupboard ? "Already open." : shaped(s) ? void (s.cupboard = true) : "Incorrect.")],
  lower: ["M", (s) => (s.lowered ? "Already lowered." : void (s.lowered = true))],
  board: ["N", () => {}], // held in, lights the board of four by four with every symbol in place, and changes nothing
  shutter: ["N", (s) => void (s.armed = true)], // by standing on the plate until it is right up
  store: ["G", (s) => (s.store ? "Already open." : matched(s) ? void (s.store = true) : "Incorrect.")],
  taps: ["Z", (s) => (ready(s) ? void (s.taps = true) : "Not ready.")],
};
// No use at all in the trap. Once it is over they stay in, and when all eight are, the order matters.
// The two beside the window in the east cellar, the upper one first. The upper works the shutter, and the lower shows the order on the screen there, in trap.js.
controls.peep0 = ["E", (s) => void (s.peep = !s.peep)];
controls.peep1 = ["E", () => {}];
controls.unveil = ["g", () => {}]; // only in Matrix, and changes nothing: see unveiling.js
for (let n = 0; n < CAGE.length; n++) controls["cage" + n] = ["E", (s) => {
  if (!s.caged || s.presses.length === CAGE.length || s.presses.includes(n)) return;
  s.presses.push(n); s.north = s.presses.every((v, i) => v === CAGE[i]) && s.presses.length === CAGE.length;
}];
LOADS.forEach((_, i) => (controls["load" + i] = ["S", FED[i] ? flip(i) : change(i)]));
// The meter door wants every gauge lit, so that somebody who knows the answer still has to go and see them.
["L", "E", "U", "W"].forEach((room, n) => (controls["dial" + n] = [room, (s) => (s.dials[n] ? "Already lit." : void (s.dials[n] = true))]));
[["W"], ["L"], ["Y"], ["R"]].forEach(([room], n) => (controls["call" + n] = [room, send(n)]));
for (let n = 0; n < 4; n++) {
  controls["car" + n] = ["C", send(n)];
  controls["valve" + n] = ["K", (s) => void (s.valves[n] = (s.valves[n] + 1) % 4)];
  controls["shape" + n] = ["E", (s) => (s.cupboard ? "Already open." : void (s.shapes[n] = (s.shapes[n] + 1) % WHEELS[n].length))];
}
for (let n = 0; n < 8; n++)
  controls["tile" + n] = ["V", (s) => {
    if (!linked(s)) return DEAD;
    if (s.gate) return "Already open.";
    if (s.reply === null) return;
    s.reply += n;
    if (s.reply.length < RUN) return;
    s.gate = s.reply === lights(s.shown).join("");
    s.reply = null;
    if (!s.gate) return "Incorrect.";
  }];
for (let t = 0; t < 4; t++)
  controls["arm" + t] = ["F", (s) => {
    if (s.filters) return "Filters running.";
    s.arms[t] = (s.arms[t] + 1) % 8;
    if (s.arms.every((a, i) => a === ARMS[i])) s.filters = true;
  }];
for (let n = 0; n < 4; n++)
  controls["panel" + n] = ["S", (s) => {
    if (s.gen1) return "Generator running.";
    s.panels[n] = (s.panels[n] + 1) % 7;
    if (s.panels.every((c, i) => c === TEE[i])) s.gen1 = true;
  }];
// Generator 2: the buttons of the ring in the order of the six clues. Each stays in until all six are.
export const ORDER = [3, 2, 0, 1, 4, 5]; // numbered clockwise from the top
for (let n = 0; n < 6; n++)
  controls["ring" + n] = ["S", (s) => {
    if (!s.lowered) return "Panel not fitted.";
    if (s.gen2) return "Generator running.";
    if (s.entry.includes(n)) return "Already pressed.";
    s.entry += n;
    if (s.entry.length < 6) return;
    if (s.entry === ORDER.join("")) return void (s.gen2 = true);
    s.entry = "";
    return "Incorrect.";
  }];
for (let n = 0; n < 8; n++)
  controls["wire" + n] = ["e", (s) => {
    if (s.cover) return "Circuit complete.";
    s.wires[n] = (s.wires[n] + 1) % 3;
  }];
for (let n = 0; n < 5; n++) {
  controls["sign" + n] = ["G", (s) => (s.store ? "Already open." : void (s.signs[n] = (s.signs[n] + 1) % KINDS))];
  controls["tint" + n] = ["G", (s) => (s.store ? "Already open." : void (s.tints[n] = (s.tints[n] + 1) % HUES))];
}
for (let n = 0; n < 2; n++) controls["heat" + n] = ["B", (s) => void ((s.heat[n] = (s.heat[n] + 1) % 10), (s.fired = false))]; // which puts it out
for (let n = 0; n < 12; n++) controls["drain" + n] = ["O", (s) => (s.drawn ? "Already open." : void (s.drains ^= 1 << n))];
controls.uncover = ["O", (s) => (s.drawn ? "Already open." : plotted(s) ? void (s.drawn = true) : "Incorrect.")];
for (let n = 0; n < 10; n++)
  controls["digit" + n] = ["S", (s) => {
    if (s.standby) return "Generator running.";
    if (!s.armed) return "Isolated.";
    s.code = (s.code + n).slice(-3);
    if (s.code === STANDBY) s.standby = true;
  }];
