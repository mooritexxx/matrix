import { preview } from "./preview.js";
// Standalone, offline SVG. Embed a locally rasterized layer and numeric samples.
// Never interpolate plot-provided labels, scripts or links.
export function walkDiagram(
  key,
  { samples, stops, end, distance, peak, warnings, entry },
  scene,
) {
  const first = samples[0],
    last = samples.at(-1);
  const layer = preview(scene, 0, true).toString("base64");
  const floor = Math.min(...samples.map((p) => p.y));
  const bottom = Math.floor(floor),
    top = Math.max(bottom + 1, Math.ceil(peak));
  const n = (x) => +x.toFixed(2);
  const map = (p) => [n(220 + p.x * 3.6), n(328 + p.z * 3.6)];
  const chart = (p) => [
    n(500 + 448 * (distance ? p.distance / distance : p.t / (last.t || 1))),
    n(425 - (129 * (p.y - bottom)) / (top - bottom)),
  ];
  const trace = (project) => samples.map((p) => project(p).join(",")).join(" ");
  const label = (
    x,
    y,
    s,
    size = 14,
    color = "#a6c0b9",
    weight = 500,
    align = "start",
  ) =>
    `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}" text-anchor="${align}">${s}</text>`;
  const dot = ([x, y], color, r) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="#102522" stroke-width="2"/>`;
  const gold = "#ffdc62",
    white = "#f5fbf7",
    mint = "#67e8bf",
    coral = "#ff9778";
  const finish = end === "obstructed" ? coral : gold;
  const points = [first, ...stops.map((s) => samples[s.sample]), last];
  const marks = (project) =>
    points
      .map((p, i) =>
        dot(
          project(p),
          i === 0 ? mint : i === points.length - 1 ? finish : coral,
          i === 0 ? 8 : 6,
        ),
      )
      .join("");
  const coords = (p) => [p.x, p.y, p.z].map(n).join(", ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="624" viewBox="0 0 1000 624" font-family="Inter, Arial, sans-serif">
 <title>Matrix walk preview for plot ${key}</title>
 <defs>
  <pattern id="grid" patternUnits="userSpaceOnUse" x="40" y="148" width="36" height="36"><path d="M0 36V0H36" stroke="#37504c" fill="none"/></pattern>
  <linearGradient id="shade" x2="0" y2="100%"><stop stop-color="${gold}" stop-opacity=".28"/><stop offset="1" stop-color="${gold}" stop-opacity="0"/></linearGradient>
 </defs>
 <rect width="1000" height="624" rx="24" fill="#102522"/>
 <path d="M40 40l17 -10 17 10 -17 10Z" fill="#fff29b"/><path d="M40 43l16 10v19L40 62Z" fill="#ffcf48"/><path d="M58 53l16 -10v19L58 72Z" fill="#f3a22b"/>
 ${label(91, 61, "Matrix", 29, white, 750)}${label(200, 60, "/   Walk preview", 23)}
 ${label(952, 58, "PLOT  " + key.replace("_", ", ") + "     ·     INITIAL FRAME", 14, gold, 650, "end")}
 <path d="M40 94H960 M437 126V508 M470 237H960 M40 540H960" stroke="#36504b"/>
 ${label(40, 132, "Path across the plot", 17, white, 650)}
 ${label(400, 132, "10 m grid", 14, undefined, 500, "end")}
 <image x="40" y="148" width="360" height="360" opacity=".8" href="data:image/png;base64,${layer}"/>
 <rect x="40" y="148" width="360" height="360" fill="url(#grid)" stroke="#58706b"/>
 <path d="M40 328H400M220 148V508" stroke="#516961" stroke-dasharray="4 4"/>
 ${label(52, 172, "↑  −Z", 13)}${label(387, 494, "+X  →", 13, undefined, 500, "end")}
 <polyline points="${trace(map)}" stroke="#56baff" stroke-width="4" stroke-linejoin="round" fill="none"/>${marks(map)}
 <path transform="translate(${map(first).join(" ")}) rotate(${-entry.yaw})" d="M0 -20L6 -9H-6Z" fill="${mint}" stroke="#102522"/>
 ${stops
   .map((s, i) => {
     const [x, y] = map(samples[s.sample]);
     return (
       dot([x, y], coral, 9) +
       label(x, y + 4, i + 1, 11, "#102522", 700, "middle")
     );
   })
   .join("")}
 ${label(40, 528, "Walkable slope", 12, mint)}${label(144, 528, "Steep / wall", 12, coral)}${label(235, 528, "Passable", 12, "#c8d4da")}${label(332, 528, "Path", 12, "#56baff")}
 ${[
   ["Travelled", n(distance) + " m"],
   ["Peak height", n(peak) + " m"],
   ["Time", n(last.t) + " s"],
 ]
   .map(
     ([title, value], i) =>
       label(472 + i * 175, 150, title) +
       label(472 + i * 175, 197, value, 30, white, 700),
   )
   .join("")}
 ${label(472, 272, "Foot height (m)", 17, white, 650)}
 ${[bottom, (top + bottom) / 2, top].map((v, i) => label(491, 429 - i * 64.5, v, 12, undefined, 500, "end") + `<path d="M500 ${425 - i * 64.5}H948" stroke="#36504b" stroke-dasharray="4 4"/>`).join("")}
 <polygon points="500,425 ${trace(chart)} 948,425" fill="url(#shade)"/>
 <polyline points="${trace(chart)}" stroke="${gold}" stroke-width="3" fill="none" stroke-linejoin="round"/>${marks(chart)}
 ${label(500, 449, "0 m", 12)}${label(948, 449, n(distance) + " m", 12, undefined, 500, "end")}
 ${dot([480, 491], mint, 7)}${label(495, 496, "Start  (" + coords(first) + ")", 14, white)}
 ${dot([730, 491], finish, 7)}${label(745, 496, "End  (" + coords(last) + ")", 14, white)}
 ${label(40, 586, end === "obstructed" ? "Path blocked" : end === "plot edge" ? "Plot edge" : "Walk complete", 19, finish, 650)}
 ${label(952, 585, warnings.length + " optional warning" + (warnings.length === 1 ? "" : "s") + "    ·    See the JSON trace for details", 15, undefined, 500, "end")}
 </svg>`;
}
