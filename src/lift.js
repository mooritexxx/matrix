import { physics } from "./physics.js";

// A guest runs less often than the display. Use the lift station as the
// reference for a rigid translation, even when the button is hidden in transit.
// Other animated parts (e.g. the sliding doors) keep their own transforms.
export function liftMotion(group) {
  const stations = group.children.flatMap((o, i) =>
    o.userData.walkAction === "lift" ? [i] : [],
  );
  if (!stations.length) return null;

  const maxTravel = physics.stepHeight;
  let previous,
    start = 0,
    duration;
  const parts = [];
  return {
    // Read the last displayed positions before apply() installs the validated
    // frame. The request timestamp keeps worker latency out of the motion.
    receive(frame, time) {
      parts.length = 0;
      // Cap the first interval after a pause to Walk's longest frame.
      duration = Math.min(75, time - start);
      start = time;
      const before = previous;
      previous = frame;
      if (!before || !(duration > 0)) return;
      const deltas = stations
        .map((i) => frame[i][13] - before[i][13])
        .filter((dy) => dy && Math.abs(dy) <= maxTravel);
      if (!deltas.length) return;
      for (let i = 0; i < frame.length; i++) {
        const object = group.children[i],
          m = frame[i],
          old = before[i];
        const dy = m[13] - old[13];
        if (
          !dy ||
          object.userData.dynamic ||
          !deltas.some((d) => Math.abs(dy - d) < 1e-7)
        )
          continue;
        // Only interpolate Y between two validated poses of the same geometry.
        if (m.some((v, j) => j < 16 && j !== 13 && v !== old[j])) continue;
        const from = object.matrix.elements[13];
        parts.push({ object, from, to: m[13], displayed: from });
      }
    },
    sample(now) {
      if (!parts.length) return;
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      let complete = true;
      for (const part of parts) {
        const { object, from, to, displayed } = part;
        // After a dropped frame the next target can include the tail of the
        // previous interval. Keep the floor within the walker's step range.
        const y = t === 1 ? to : from + (to - from) * t;
        part.displayed = Math.max(
          displayed - maxTravel,
          Math.min(displayed + maxTravel, y),
        );
        if (part.displayed !== to) complete = false;
        object.matrix.elements[13] = part.displayed;
        object.matrixWorldNeedsUpdate = true;
      }
      if (complete) parts.length = 0;
    },
  };
}
