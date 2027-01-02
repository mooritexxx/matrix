// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// The breaker behind the cover in the east landing, and where its cable goes: up through the ceiling, round the balcony,
// through the wall, and to the button of the door between the filters and the upper drum.
import * as T from "three";
import { run as cable } from "./heat.js";
import { fed } from "./logic.js";
import { Y } from "./map.js";
import { wall } from "./parts.js";
const DARK = "#1f2423", STEEL = "#6c7370", COPPER = "#b5794a", BLADE = "#d8d4c4", GRIP = "#d08a1e", BEIGE = "#b8b09c", CLIP = "#a39c86", BASE = "#4a504d", GLAND = "#4a504d";
export function breaker({ k, lamp, part, shift, spot, turning, state }) {
  const f = wall(1, 8, 5, 0, 3, 1.9);
  // The supply comes in below the gap that the switch closes, and leaves from the hinge. Up is off, as on the switchboard.
  k.at(f).box(0, 0, 0, 1.7, 1.7, 0.05, DARK);
  k.box(0, -0.66, 0.03, 0.07, 0.4, 0.03, COPPER).box(0, -0.46, 0.06, 0.3, 0.14, 0.08, COPPER).box(0, 0, 0.06, 0.36, 0.14, 0.08, BASE);
  k.box(-0.3, 0, 0.03, 0.6, 0.07, 0.03, COPPER).box(-0.6, -0.42, 0.03, 0.07, 0.88, 0.03, COPPER);
  turning(part("Breaker", shift(f, 0, 0, 0.12), (q) => q.box(-0.1, 0.22, 0, 0.06, 0.48, 0.05, BLADE).box(0.1, 0.22, 0, 0.06, 0.48, 0.05, BLADE).box(0, 0.48, 0, 0.34, 0.09, 0.09, GRIP)), () => (state().breaker ? Math.PI : 0.15), 9, new T.Vector3(1, 0, 0));
  spot("breaker", f, 0, 0, 0.7);
  lamp("breaker", f, 0.55, 0, () => fed(state()));
  const y = Y(1), up = Y(2), high = up + 3.6, back = -11.77, lay = (...points) => cable(k, points, 0.1, BEIGE, CLIP), gland = (x, h, z, a, b, c) => k.at(null).box(x, h, z, a, b, c, GLAND);
  lay([13.7, y + 1.1, back], [13.7, y + 0.85, back], [12, y + 0.85, back], [12, y + 1.08, back]); // from the control box
  lay([11.4, y + 1.08, back], [11.4, y + 0.85, back], [10.4, y + 0.85, back], [10.4, y + 5.6, back]); gland(10.4, y + 5.55, back, 0.3, 0.14, 0.3);
  lay([10.4, up, back], [10.4, high, back], [17.85, high, back]); gland(10.4, up + 0.07, back, 0.3, 0.14, 0.3); gland(17.77, high, -11.55, 0.14, 0.3, 0.6);
  lay([18.23, high, -11.4], [18.23, up + 1.8, -11.4]); gland(18.23, high, -11.4, 0.14, 0.3, 0.3);
  // The button, far enough from the door that nobody can shut it and still get under.
  const by = wall(2, 10, 5, 3, 2.4, 1.6);
  k.at(by).box(0, 0, 0, 0.6, 0.6, 0.06, DARK).box(0, 0, 0.05, 0.36, 0.36, 0.06, STEEL).box(0, 0, 0.12, 0.26, 0.26, 0.12, GRIP); spot("hoist", by, 0, 0, 0.5);
}
