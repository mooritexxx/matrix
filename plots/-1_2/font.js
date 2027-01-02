// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// Classic 5x7 character-LCD glyphs, one hex byte per column, top row in bit 0.
const hex =
  "0000000000|00005F0000|0007000700|147F147F14|242A7F2A12|2313086462|3649562050|0008070300|001C224100|0041221C00|2A1C7F1C2A|08083E0808|0080703000|0808080808|0000606000|2010080402|3E5149453E|00427F4000|7249494946|2141494D33|1814127F10|2745454539|3C4A494931|4121110907|3649494936|464949291E|0000140000|0040340000|0008142241|1414141414|0041221408|0201590906|3E415D594E|7C1211127C|7F49494936|3E41414122|7F4141413E|7F49494941|7F09090901|3E41415173|7F0808087F|00417F4100|2040413F01|7F08142241|7F40404040|7F021C027F|7F0408107F|3E4141413E|7F09090906|3E4151215E|7F09192946|2649494932|03017F0103|3F4040403F|1F2040201F|3F4038403F|6314081463|0304780403|6159494D43|007F414141|0204081020|004141417F|0402010204|4040404040|0003070800|2054547840|7F28444438|3844444428|384444287F|3854545418|00087E0902|18A4A49C78|7F08040478|00447D4000|2040403D00|7F10284400|00417F4000|7C04780478|7C08040478|3844444438|FC18242418|18242418FC|7C08040408|4854545424|04043F4424|3C4040207C|1C2040201C|3C4030403C|4428102844|4C9090907C|4464544C44".split("|");
const cache = new Map();
// Greedy rectangles [x, y down from the top, w, h] keep the instance count low.
export function glyph(ch) {
  if (cache.has(ch)) return cache.get(ch);
  const code = hex[ch.charCodeAt(0) - 32] ?? hex[31];
  const on = [];
  for (let x = 0; x < 5; x++) {
    const bits = parseInt(code.slice(x * 2, x * 2 + 2), 16);
    for (let y = 0; y < 8; y++) if (bits & (1 << y)) on[y * 5 + x] = true;
  }
  const out = [];
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 5; x++) {
      if (!on[y * 5 + x]) continue;
      let w = 1,
        h = 1;
      while (x + w < 5 && on[y * 5 + x + w]) w++;
      if (w === 1) while (y + h < 8 && on[(y + h) * 5 + x]) h++;
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) on[(y + j) * 5 + x + i] = false;
      out.push([x, y, w, h]);
    }
  cache.set(ch, out);
  return out;
}
export function wrap(text, columns) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && line.length + 1 + word.length > columns) {
      lines.push(line);
      line = word;
    } else line = line ? line + " " + word : word;
  }
  if (line) lines.push(line);
  return lines;
}
