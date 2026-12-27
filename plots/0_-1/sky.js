import * as T from "three";
import { passing, upstairs } from "./corpus.js";
import { Batch, notice } from "./draw.js";

// The part of the first page that is only of use to people upstairs. The
// lookout is due south at 226 m, and its kites come over at about 230 to 208.
// Everything here stays below that horizon, which belongs to the neighbours.
const eye = { x: 0, z: 66 };
export const hung = [];
export function sky() {
  const group = new T.Group();
  group.name = "Upstairs";
  const b = new Batch("High slogan", true);
  b.text(["THIS IS", "STILL", "DOWNSTAIRS"], 0, 15, "#ff99cc", { centre: true, depth: 2, z: 0 });
  const slogan = b.mesh(1.4);
  slogan.position.set(0, 186, -46);
  group.add(slogan);
  const hang = (list, places, size) =>
    list.map(([title, body, buttons, scheme], i) => {
      const [x, y, z, yaw = Math.atan2(eye.x - x, eye.z - z)] = places[i];
      const w = notice(title, body, buttons, scheme, size);
      w.mesh.name = "Notice: " + title;
      w.mesh.position.set(x, y, z);
      w.mesh.rotation.y = w.yaw = Math.round(yaw * 64) / 64;
      group.add(w.mesh);
      return w;
    });
  hung.push(...hang(upstairs, [[-29, 219, 22], [31, 214, 14], [-38, 202, -14], [37, 196, -24]], 1.9));
  // Either side of the glide, and the last one squarely in it.
  hang(passing, [[-7, 228, 20, 0.15], [8, 222, 1, -0.15], [-9, 215, -16, 0.15], [9, 213, -31, -0.15], [0, 211, -44, 0]], 1.5);
  return group;
}
// A lookout window that is clicked changes places with another.
export function swap(w, other) {
  const p = w.mesh.position.clone();
  w.mesh.position.copy(other.mesh.position);
  other.mesh.position.copy(p);
  [w.yaw, other.yaw] = [other.yaw, w.yaw];
  for (const o of [w, other]) o.mesh.rotation.y = o.yaw;
}
