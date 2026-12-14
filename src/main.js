import "./style.css";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  createIcons,
  Bot,
  ArrowUpRight,
  LandPlot,
  Map as MapIcon,
  LocateFixed,
  Minus,
  Plus,
  CircleHelp,
  X,
  Copy,
} from "lucide";
import { coords, repo, site, founder, size, radius } from "./config";
import { landscape } from "./land";
import { stream } from "./stream";
const $ = (s) => document.getElementById(s);
createIcons({
  icons: {
    Bot,
    ArrowUpRight,
    LandPlot,
    Map: MapIcon,
    LocateFixed,
    Minus,
    Plus,
    CircleHelp,
    X,
    Copy,
  },
});
let timer;
function notify(msg) {
  $("toast").textContent = msg;
  $("toast").hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").hidden = true), 3500);
}
async function main() {
  const canvas = $("scene");
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
  });
  canvas.addEventListener("webglcontextrestored", () => location.reload());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const camera = new T.PerspectiveCamera(49, 1, 1, 8500);
  const scene = new T.Scene();
  const { tiles, update } = landscape(scene);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.105;
  controls.maxPolarAngle = Math.PI * 0.475;
  controls.minDistance = 36;
  controls.maxDistance = 1550;
  controls.screenSpacePanning = false;
  const home = () => {
    controls.target.set(0, 0, 0);
    camera.position
      .set(198, 164, 302)
      .multiplyScalar(innerWidth < 720 ? 1.18 : 1);
  };
  home();
  const manifest = await (
    await fetch("/world/map.json", { cache: "no-store" })
  ).json();
  const claimed = new Map(manifest.plots.map((row) => [row.key, row]));
  const plots = stream(scene, tiles, manifest, notify);
  const n = manifest.plots.filter((p) => p.snapshot).length;
  $("count").textContent = n + " build" + (n === 1 ? "" : "s");
  $("total").textContent = tiles.size + " plots";
  const select = new T.Group();
  scene.add(select);
  function box(x, z, w, h, y, hex, opacity = 1) {
    const m = new T.Mesh(
      new T.BoxGeometry(w, 0.35, h),
      new T.MeshBasicMaterial({
        color: hex,
        transparent: opacity < 1,
        opacity,
      }),
    );
    m.position.set(x, y, z);
    select.add(m);
    return m;
  }
  const tint = box(0, 0, 99, 99, 0.24, 0xffcf33, 0.38);
  for (const i of [-1, 1]) {
    box(0, 49 * i, 100, 2, 0.6, 0xffdc42);
    box(49 * i, 0, 2, 100, 0.6, 0xffdc42);
    for (const j of [-1, 1]) {
      box(43 * i, 49 * j, 15, 3.5, 1, 0xfffadd);
      box(49 * i, 43 * j, 3.5, 15, 1, 0xfffadd);
    }
  }
  const hover = new T.Mesh(
    new T.PlaneGeometry(99, 99).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0xffffc4,
      transparent: true,
      opacity: 0.23,
      depthWrite: false,
    }),
  );
  scene.add(hover);
  hover.visible = false;
  let current,
    destination,
    overview = false;
  function choose(key, focus = true) {
    current = key;
    const [x, z] = coords(key);
    const row = claimed.get(key),
      reserved = !row && key === "0_0";
    const pos = tiles.get(key).position;
    select.position.copy(pos);
    tint.visible = !row?.snapshot;
    $("label").textContent = x + ", " + z;
    $("title").textContent = "Plot " + x + ", " + z;
    $("owner").textContent = row
      ? (row.snapshot ? "Built by " : "Claimed by ") + "@" + row.login
      : reserved
        ? "Reserved for @" + founder.login
        : "Available · 100 × 100 m";
    $("source").hidden = !row;
    $("claim").hidden = !!row;
    $("source").href = repo + "/tree/main/plots/" + key;
    history.replaceState(null, "", "#" + x + "," + z);
    if (focus) {
      destination = pos.clone();
      if (overview) {
        setOverview(false);
        home();
      }
    }
  }
  function invite(key) {
    const target = key
      ? "plot (" + coords(key).join(", ") + ")"
      : "an available plot";
    $("invite").hidden = false;
    $("guide").hidden = true;
    $("instructions").textContent =
      "Paste this into your AI coding agent. It will explain how to claim " +
      target +
      " with your GitHub account and submit a build.";
    $("prompt").textContent =
      "Read " +
      site +
      "/protocol.txt and tell me the next steps to claim " +
      target +
      " and build in Matrix. Wait for my approval before posting anything.";
    $("notice").textContent =
      (key === "0_0"
        ? "Only @" + founder.login + " can claim the first plot. "
        : "") +
      "One plot per account. Claims, source code and contributions are public.";
    $("copy").querySelector("span").textContent = "Copy prompt";
    $("modal").showModal();
  }
  $("copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText($("prompt").textContent);
      $("copy").querySelector("span").textContent = "Copied!";
    } catch {
      getSelection().selectAllChildren($("prompt"));
      $("copy").querySelector("span").textContent = "Select & copy";
    }
  };
  $("close").onclick = () => $("modal").close();
  $("modal").onclick = (e) => {
    if (e.target === $("modal")) $("modal").close();
  };
  $("join").onclick = () => invite(null);
  $("claim").onclick = () => invite(current);
  $("help").onclick = () => {
    $("guide").hidden = false;
    $("invite").hidden = true;
    $("modal").showModal();
  };
  function setOverview(b) {
    overview = b;
    $("map").setAttribute("aria-pressed", String(b));
  }
  $("home").onclick = () => {
    setOverview(false);
    home();
    choose("0_0");
  };
  $("map").onclick = () => {
    if (overview) {
      home();
      choose(current);
    } else {
      destination = null;
      controls.target.set(0, 0, 0);
      camera.position.set(
        0.001,
        Math.min(3200, 1300 / Math.min(1, camera.aspect)),
        0.1,
      );
      setOverview(true);
    }
  };
  function zoom(k) {
    camera.position.sub(controls.target).multiplyScalar(k).add(controls.target);
    setOverview(false);
  }
  $("in").onclick = () => zoom(0.74);
  $("out").onclick = () => zoom(1.35);
  const ray = new T.Raycaster();
  const feet = [...tiles.values()];
  function hit(e, objects) {
    ray.setFromCamera(
      {
        x: (e.clientX / innerWidth) * 2 - 1,
        y: 1 - (e.clientY / innerHeight) * 2,
      },
      camera,
    );
    return ray.intersectObjects(objects, false)[0];
  }
  let down;
  canvas.onpointerdown = (e) => {
    destination = null;
    down = [e.clientX, e.clientY];
  };
  canvas.onpointermove = (e) => {
    const o = !e.buttons && e.pointerType === "mouse" && hit(e, feet)?.object;
    hover.visible = !!o && o.userData.key !== current;
    if (hover.visible) {
      hover.position.copy(o.position);
      hover.position.y = 0.5;
    }
  };
  canvas.onpointerleave = () => (hover.visible = false);
  canvas.onclick = (e) => {
    if (!down || Math.hypot(down[0] - e.clientX, down[1] - e.clientY) > 5)
      return;
    const h = hit(
      e,
      plots
        .objects()
        .flatMap((g) => g.children)
        .filter((o) => o.visible),
    );
    if (h) {
      const key = h.object.parent.userData.key;
      choose(key);
      plots.click(key, h.point);
    } else {
      const tile = hit(e, feet)?.object;
      if (tile) choose(tile.userData.key);
    }
    hover.visible = false;
  };
  const held = new Set();
  window.onkeydown = (e) => {
    if (!$("modal").open && !e.metaKey && !e.ctrlKey)
      held.add(e.key.toLowerCase());
  };
  window.onkeyup = (e) => held.delete(e.key.toLowerCase());
  window.onblur = () => held.clear();
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.setViewOffset(
      innerWidth,
      innerHeight,
      0,
      -0.095 * innerHeight,
      innerWidth,
      innerHeight,
    );
    renderer.setPixelRatio(Math.min(1.7, devicePixelRatio));
    renderer.setSize(innerWidth, innerHeight, false);
  }
  resize();
  addEventListener("resize", resize);
  const key = location.hash.slice(1).replace(",", "_");
  choose(tiles.has(key) ? key : "0_0");
  const prev = new T.Vector3(),
    p = new T.Vector3();
  let last = 0;
  $("loading").hidden = true;
  renderer.setAnimationLoop((now) => {
    if (document.hidden) return;
    const delta = Math.min((now - last) * 0.001, 0.075);
    last = now;
    controls.maxDistance = overview ? 3400 : 1550;
    prev.copy(controls.target);
    if (destination) {
      controls.target.lerp(destination, 1 - Math.exp(-delta * 7));
      if (controls.target.distanceTo(destination) < 0.1) destination = null;
    }
    if (!$("modal").open) {
      p.set(
        Number(held.has("d")) - Number(held.has("a")),
        0,
        Number(held.has("s")) - Number(held.has("w")),
      );
      if (p.lengthSq()) {
        destination = null;
        p.applyAxisAngle(T.Object3D.DEFAULT_UP, controls.getAzimuthalAngle());
        controls.target.addScaledVector(
          p.normalize(),
          delta * controls.getDistance() * 0.7,
        );
      }
    }
    controls.target.clampScalar(-radius * size, radius * size);
    camera.position.add(controls.target).sub(prev);
    controls.update();
    update(now * 0.001, camera);
    plots.update(now, controls.target, camera.position);
    tint.material.opacity = 0.36 + 0.048 * Math.sin(now * 0.002);
    renderer.render(scene, camera);
    p.copy(select.position).project(camera);
    const pin = $("pin");
    pin.hidden =
      p.z > 1 ||
      p.z < -1 ||
      !!claimed.get(current)?.snapshot ||
      p.y > 0.64 ||
      p.y < -0.7;
    pin.style.left = (p.x + 1) * 50 + "%";
    pin.style.top = (1 - p.y) * 50 + "%";
  });
}
main().catch((e) => {
  console.error(e);
  $("loading").hidden = false;
  $("loading").textContent =
    "Matrix could not start. Check your connection and enable WebGL 2, then reload.";
});
