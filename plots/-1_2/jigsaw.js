// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// Five-by-five grids drawn on doors, each with a piece of five squares laid on it, which covers the lines that it crosses but not those round it.
import { SIGNS, TINTS } from "./screens.js";
const CELL = 0.4, LINE = 0.04, INK = "#3f4542", DARK = "#1f2423";
export function lines(kit, frame, n = 5) {
  kit.at(frame);
  for (let i = 0; i <= n; i++) { const d = (i - n / 2) * CELL; kit.box(d, 0, 0.002, LINE, n * CELL + LINE, 0.01, INK).box(0, d, 0.002, n * CELL + LINE, LINE, 0.01, INK); }
}
// The frame is the middle of the grid, on the face of the door. Cells are [column, row] from the top left. A mark is a cell and one of the screens' symbols, and there can be several.
export function grid(kit, frame, cells, tint, ...marks) {
  const at = ([c, r]) => [(c - 2) * CELL, (2 - r) * CELL], has = (c, r) => cells.some(([a, b]) => a === c && b === r), side = CELL - LINE;
  lines(kit, frame);
  for (const [c, r] of cells) {
    const [x, y] = at([c, r]); kit.box(x, y, 0.015, side, side, 0.03, TINTS[tint]);
    if (has(c + 1, r)) kit.box(x + CELL / 2, y, 0.015, LINE, side, 0.03, TINTS[tint]);
    if (has(c, r + 1)) kit.box(x, y - CELL / 2, 0.015, side, LINE, 0.03, TINTS[tint]);
  }
  for (const [cell, sign] of marks) kit.art(SIGNS[sign], ...at(cell), 0.03, DARK, 0.027);
  kit.at(null);
}
// Only the edge of a piece, drawn over the lines of a grid.
export function outline(kit, frame, cells, n = 5, color = "#0a0c0b", thick = 0.08) {
  const mid = (n - 1) / 2;
  kit.at(frame);
  for (const [c, r] of cells) for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!cells.some(([a, b]) => a === c + dc && b === r + dr)) {
    const long = CELL + thick; kit.box((c - mid + dc / 2) * CELL, (mid - r - dr / 2) * CELL, 0.013, dc ? thick : long, dc ? long : thick, 0.02, color);
  }
  kit.at(null);
}
// Symbols straight on a board, with no piece under them, just far enough out to be in front of a lit square.
export function symbols(kit, frame, n, ...marks) {
  const mid = (n - 1) / 2;
  kit.at(frame);
  for (const [[c, r], sign] of marks) kit.art(SIGNS[sign], (c - mid) * CELL, (mid - r) * CELL, 0.022, DARK, 0.027);
  kit.at(null);
}
