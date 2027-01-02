// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// The circuit in the east landing: eight junction boxes round the walls, clockwise from the left of the north wall. No graphics.
// Each has four terminals, 0 top, 1 right, 2 bottom, 3 left, and two jumpers that join them in one of three ways.
export const JOINS = [[2, 3, 0, 1], [1, 0, 3, 2], [3, 2, 1, 0]]; // straight across; top to right; top to left
// Each cable: from a terminal, [box, terminal], to another, or to earth or the motor. A relay passes current one way only,
// The cable marked drum has its middle on one face of the lower drum. A relay's numbers: 1 from the first end to the second and -1 back. Found by search: of 6561 settings one goes through all four relays.
export const CABLES = [
  ...[0, 0, 0, -1, 1, 0, 1, -1].map((relay, b) => ({ from: [b, 1], to: [(b + 1) % 8, 3], relay, drum: b === 2 })),
  { from: [0, 0], to: [7, 0] }, { from: [2, 0], to: [6, 0] }, { from: [4, 0], to: [5, 0] },
  { from: [2, 2], to: [7, 2] }, { from: [3, 2], to: [4, 2] },
  ...[0, 1, 5, 6].map((b) => ({ from: [b, 2], to: "earth" })),
  { from: [3, 0], to: "supply" }, { from: [1, 0], to: "motor" },
];
export const SOLVED = [2, 1, 1, 0, 2, 2, 1, 2];
const ends = new Map();
CABLES.forEach((c, i) => { ends.set(c.from.join(), [i, 0]); if (Array.isArray(c.to)) ends.set(c.to.join(), [i, 1]); });
// Follows the current from the supply until it stops. Bridged is whether that face of the drum is at the door. Which halves of each cable are live, which jumpers (by the terminals
// they join), which relays have let it through, and whether it has got to the motor.
export function current(wires, on, bridged) {
  const cables = CABLES.map(() => [false, false]), joins = wires.map(() => [false, false, false, false]), relays = CABLES.map(() => false), out = { cables, joins, relays, motor: false };
  if (!on) return out;
  let [i, end] = ends.get("3,0"); cables[i] = [true, true];
  for (let box = 3, t = 0; ; ) {
    const leave = JOINS[wires[box]][t];
    joins[box][t] = joins[box][leave] = true;
    [i, end] = ends.get([box, leave].join());
    const c = CABLES[i]; cables[i][end] = true;
    if (c.relay && c.relay !== (end ? -1 : 1)) return out; // the wrong way into a relay
    if (c.drum && !bridged) return out;
    cables[i][1 - end] = true;
    if (c.relay) relays[i] = true;
    if (c.to === "motor") out.motor = true;
    if (!Array.isArray(c.to)) return out;
    [box, t] = end ? c.from : c.to;
  }
}
export const RELAYS = CABLES.flatMap((c, i) => (c.relay ? [i] : []));
export const works = (wires, on, bridged) => { const c = current(wires, on, bridged); return c.motor && RELAYS.every((i) => c.relays[i]); };
