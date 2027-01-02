// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// Generator 1's four panels, and the four places that each show one of them.
import * as T from "three";
import { TEE } from "./logic.js";
import { wall } from "./parts.js";
import { X, Y } from "./map.js";
// Grey, then the rainbow. Blue is dark and purple pale, so that they do not depend on hue alone.
export const COLOURS = ["#8a908d", "#c22a1f", "#ee8420", "#f4d63a", "#2f9e3f", "#1c46a8", "#c08be8"];
export const SQUARES = [[-1, 0.5], [0, 0.5], [1, 0.5], [0, -0.5]]; // three across, one below
// A standing T, with one square in its colour, or none.
export function tee(kit, frame, size, lit = -1) {
  kit.at(frame);
  for (const [x, y] of SQUARES) kit.box(x * size, y * size, 0, size * 1.14, size * 1.14, 0.04, "#2b2e2d");
  if (lit !== null) SQUARES.forEach(([x, y], i) => kit.box(x * size, y * size, 0.03, size * 0.88, size * 0.88, 0.04, COLOURS[i === lit ? TEE[i] : 0]));
  return kit;
}
export function clues(k) {
  tee(k, wall(1, 6, 11, 3, 3, 2), 0.5, 0); // the entrance corridor, opposite the lever
  tee(k, wall(1, 11, 10, 3, 0, 10.55), 0.75, 2); // over the way in to the gantry stair, just under the ceiling
  tee(k, wall(1, 2, 6, 2, 0, WINDOW.y), 0.42, 1); // the lift shaft at the first floor, seen through the window in the car
  // The south-west corner of the tank's ceiling: the right way up from the middle of the room, facing south and looking up.
  tee(k, new T.Matrix4().makeBasis(new T.Vector3(-1, 0, 0), new T.Vector3(0, 0, -1), new T.Vector3(0, -1, 0)).setPosition(X(5) - 1, Y(3) - 0.43, X(7) + 1.6), 0.8, 3);
  k.at(null);
}
// The opening in the south side of the lift car: height of its middle, and size.
export const WINDOW = { y: 1.75, size: 1.5 };
