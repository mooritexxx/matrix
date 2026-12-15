import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import { sandbox } from "../src/runtime.js";
import { shapes, validateFrame } from "../src/validate.js";
import { three } from "./world.js";

// Wrap opaque, full-size Chromium WebP frames in a looping WebP container.
function chunk(name, body) {
  const header = Buffer.alloc(8);
  header.write(name);
  header.writeUInt32LE(body.length, 4);
  return Buffer.concat([header, body, Buffer.alloc(body.length % 2)]);
}
function animation(frames) {
  const info = Buffer.alloc(10);
  info[0] = 2;
  info.writeUIntLE(767, 4, 3);
  info.writeUIntLE(767, 7, 3);
  const parts = [
    Buffer.from("WEBP"),
    chunk("VP8X", info),
    chunk("ANIM", Buffer.alloc(6)),
  ];
  for (const frame of frames) {
    const header = Buffer.alloc(16);
    header.writeUIntLE(767, 6, 3);
    header.writeUIntLE(767, 9, 3);
    header.writeUIntLE(100, 12, 3);
    let offset = 12;
    while (
      offset + 8 <= frame.length &&
      !["VP8 ", "VP8L"].includes(frame.toString("ascii", offset, offset + 4))
    ) {
      const size = frame.readUInt32LE(offset + 4);
      offset += 8 + size + (size % 2);
    }
    if (offset + 8 > frame.length) throw Error("Expected WebP frame");
    const size = frame.readUInt32LE(offset + 4);
    parts.push(
      chunk(
        "ANMF",
        Buffer.concat([
          header,
          frame.subarray(offset, offset + 8 + size + (size % 2)),
        ]),
      ),
    );
  }
  return chunk("RIFF", Buffer.concat(parts));
}
export async function renderPreview(prefix, source, creation, animate) {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL("./render-page.js", import.meta.url))],
    bundle: true,
    format: "esm",
    write: false,
  });
  const browser = await chromium.launch({
    executablePath: process.env.MATRIX_CHROME,
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    const page = await browser.newPage({ offline: true });
    await page.addScriptTag({
      type: "module",
      content: bundle.outputFiles[0].text,
    });
    const app = await sandbox(three, source);
    try {
      const data = app.initial,
        boxes = shapes(data);
      validateFrame(data.frame, boxes);
      await page.evaluate((args) => window.prepare(args), {
        data,
        angle: creation.angle ?? 45,
      });
      const frames = [];
      const draw = async (tick, format) =>
        Buffer.from(
          await page.evaluate((args) => window.draw(args), { tick, format }),
          "base64",
        );
      for (let i = 0; i < (animate && data.live ? 60 : 1); i++) {
        let tick = null;
        if (data.live) {
          tick = app.tick(i / 20, 0.05);
          validateFrame(
            tick.frame ?? tick,
            boxes,
            tick.positions,
            "Render at " + i / 20 + " s",
          );
        }
        if (!i) {
          fs.writeFileSync(
            prefix + "-render.png",
            await draw(tick, "image/png"),
          );
          console.log("Lit preview", prefix + "-render.png");
        }
        if (animate && data.live && i % 2 === 0)
          frames.push(await draw(tick, "image/webp"));
      }
      if (frames.length) {
        fs.writeFileSync(prefix + "-animated.webp", animation(frames));
        console.log("Animated preview", prefix + "-animated.webp");
      } else if (animate) console.log("Static plot. No update() animation.");
    } finally {
      app.dispose();
    }
  } finally {
    await browser.close();
  }
}
