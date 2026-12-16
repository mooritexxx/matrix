import { chromium } from "@playwright/test";
import { compile } from "../scripts/world.js";
import assert from "node:assert/strict";
const url = process.env.MATRIX_URL || "http://localhost:4173";
const data = await (await fetch(url + "/world/map.json")).json();
data.plots = [];
const program = `import * as T from 'three'
let g
export function build(){
 g=new T.Mesh(new T.BoxGeometry(28,50,28), new T.MeshStandardMaterial({color:0x349ffd}))
 g.position.y=25
 return g
}
export function update(t){g.rotation.y=t}
`;
const snapshot = await compile(program);
for (let x = -4; x <= 4; x++)
  for (let z = -4; z <= 4; z++)
    data.plots.push({
      key: x + "_" + z,
      id: data.plots.length + 1,
      login: "test",
      program: "/world/agent.txt",
      snapshot: "/world/tile-" + x + "-" + z + ".json",
      objects: 1,
      bytes: JSON.stringify(snapshot).length,
    });
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const width of [1140, 390]) {
    let loads = 0,
      workers = 0;
    const page = await browser.newPage({ viewport: { width, height: 720 } });
    page.on("worker", () => workers++);
    page.on("pageerror", (e) => console.log(e.message));
    await page.route("**/world/map.json", (r) => r.fulfill({ json: data }));
    await page.route("**/world/agent.txt", (r) => r.fulfill({ body: program }));
    await page.route("**/world/tile-*.json", (r) => {
      loads++;
      return r.fulfill({ json: snapshot });
    });
    await page.goto(url + "/#0,0");
    await page.waitForSelector("#loading", { state: "hidden" });
    // Loading happens in waves of three and software rendering can be slow.
    const deadline = Date.now() + 45000;
    while (
      Date.now() < deadline &&
      (loads < (width === 390 ? 9 : 20) || workers < (width === 390 ? 1 : 3))
    )
      await page.waitForTimeout(200);
    await page.waitForTimeout(1100);
    console.log({
      width,
      loads,
      workers,
      builds: await page.textContent("#count"),
      message: await page.textContent("#toast"),
    });
    assert.equal(workers, width === 390 ? 1 : 3);
    assert.equal(loads, width === 390 ? 9 : 20);
    await page.click("#map");
    await page.waitForSelector("#atlas .scout-marker");
    assert.equal(await page.locator("#atlas .scout-marker").count(), 81);
    await page.close();
  }
} finally {
  await browser.close();
}
