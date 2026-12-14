import { chromium } from "@playwright/test";
import { preview } from "vite";
import fs from "node:fs";
import { day, coords, title, pretty, site } from "../src/config.js";
const root = "dist/world/";
const map = JSON.parse(fs.readFileSync(root + "map.json"));
const history = JSON.parse(fs.readFileSync(root + "history.json"));
const server = await preview({
  preview: { host: "127.0.0.1", port: 4987, open: false },
});
const browser = await chromium.launch({
  executablePath: process.env.MATRIX_CHROME,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
  });
  page.on("pageerror", (err) => console.error(err.message));
  await page.goto(server.resolvedUrls.local[0] + "?capture");
  await page.waitForFunction(() => !!window.capturePlot, null, {
    timeout: 90000,
  });
  // Keep the credited postcard for sharing. The smaller in-world image
  // needs no baked-in type because its title and credit are real HTML.
  async function capture(key, path, row, artwork) {
    const base64 = await page.evaluate(
      async ({ key, row, name, credit, stamp }) => {
        const raw = await window.capturePlot(key, row ? 1 : null, row);
        if (!row) return { card: raw.split(",")[1] };
        const img = new Image();
        img.src = raw;
        await img.decode();
        await document.fonts.ready;
        const c = document.createElement("canvas");
        c.width = 640;
        c.height = 336;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const art = c.toDataURL("image/webp", 0.88).split(",")[1];
        c.width = 1200;
        c.height = 630;
        ctx.drawImage(img, 0, 0);
        const g = ctx.createLinearGradient(0, 430, 0, 630);
        g.addColorStop(0, "#081c2000");
        g.addColorStop(1, "#081c20ff");
        ctx.fillStyle = g;
        ctx.fillRect(0, 430, 1200, 200);
        ctx.fillStyle = "#102622";
        ctx.beginPath();
        ctx.roundRect(32, 28, 193, 48, 12);
        ctx.fill();
        ctx.fillStyle = "#ffdc63";
        ctx.font = 'bold 20px "Inter Variable",sans-serif';
        ctx.fillText("MATRIX  /  " + stamp, 49, 59, 161);
        ctx.font = 'bold 42px "Space Grotesk Variable",sans-serif';
        ctx.fillStyle = "#ffffff";
        ctx.fillText(name, 40, 550, 1100);
        ctx.font = '22px "Inter Variable",sans-serif';
        ctx.fillText(credit, 40, 590, 1100);
        return { card: c.toDataURL("image/webp", 0.92).split(",")[1], art };
      },
      {
        key,
        row,
        name: row ? title(row) : "",
        credit: row ? "@" + row.login + "   ·   Plot " + pretty(key) : "",
        stamp: row ? "DAY " + day(row.updated) : "",
      },
    );
    if (!row || !fs.existsSync(path))
      fs.writeFileSync(path, Buffer.from(base64.card, "base64"));
    if (artwork) fs.writeFileSync(artwork, Buffer.from(base64.art, "base64"));
  }
  for (const e of history) {
    if (!e.row?.preview) continue;
    const file = "dist" + e.row.preview;
    const artwork = file.replace(/\.webp$/, "-art.webp");
    if (!fs.existsSync(file) || !fs.existsSync(artwork))
      await capture(e.key, file, e.row, artwork);
  }
  const template = fs.readFileSync("dist/index.html", "utf8");
  const escape = (s) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll('"', "&quot;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  for (const p of map.plots) {
    const [x, z] = coords(p.key),
      path = "/plot/" + x + "/" + z + "/";
    fs.mkdirSync("dist" + path, { recursive: true });
    const text = escape(title(p) + " · Matrix");
    const img = site + (p.preview ?? "/world/overview.webp");
    const tags =
      '<meta property="og:title" content="' +
      text +
      '"><meta property="og:image" content="' +
      img +
      '"><meta property="og:url" content="' +
      site +
      path +
      '"><meta name="twitter:card" content="summary_large_image">';
    fs.writeFileSync(
      "dist" + path + "index.html",
      template.replace(
        /<title>.*?<\/title>/,
        () => "<title>" + text + "</title>" + tags,
      ),
    );
    if (p.preview)
      fs.copyFileSync(
        "dist" + p.preview,
        root + "plots/" + p.key + "/preview.webp",
      );
  }
  await page.setViewportSize({ width: 900, height: 900 });
  for (let n = 0; n < map.islands; n++) {
    const file = root + "day-" + day() + "-" + n + ".webp";
    await capture(n * 12 + "_0", file, null);
    if (!n) fs.copyFileSync(file, root + "overview.webp");
  }
  fs.writeFileSync(
    root + "days.json",
    JSON.stringify(fs.readdirSync(root).filter((s) => s.startsWith("day-"))),
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
