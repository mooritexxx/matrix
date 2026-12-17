import { inviteInstruction } from "./invites";
import "./style.css";
import "./evolution.css";
import "./walk.css";
import { questWorld } from "./quest-world";
import { community } from "./community";
import { walkIn } from "./plot-stats";
import { title, day, island, islandName, locationKey, pretty } from "./config";
import {
  ArrowRight,
  ArrowLeft,
  Compass,
  Footprints,
  LogOut,
  RotateCcw,
  SlidersHorizontal,
  Info,
  ChevronsUp,
  MoveUp,
  Link,
  Mouse,
  ChevronUp,
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  Eye,
  EyeOff,
  Maximize,
  LayoutGrid,
  History,
  Activity,
  Flag,
} from "lucide";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  createIcons,
  createElement,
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
import {
  checkInPrompt,
  coords,
  repo,
  site,
  founder,
  size,
  radius,
} from "./config";
import { landscape } from "./land";
import { stream } from "./stream";
import { walkControls } from "./walk-controls";
const $ = (s) => document.getElementById(s);
createIcons({
  icons: {
    ArrowRight,
    ArrowLeft,
    Compass,
    Footprints,
    LogOut,
    RotateCcw,
    SlidersHorizontal,
    Info,
    ChevronsUp,
    MoveUp,
    Link,
    Mouse,
    ChevronUp,
    ChevronRight,
    ChevronDown,
    ChevronLeft,
    Eye,
    EyeOff,
    Maximize,
    LayoutGrid,
    History,
    Activity,
    Flag,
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
      .multiplyScalar(innerWidth < 980 ? 1.21 : 1.11);
  };
  home();
  let manifest = await (
    await fetch("/world/map.json", { cache: "no-store" })
  ).json();
  let claimed,
    plots,
    zone = 0,
    reader,
    historic = false,
    data = manifest.plots;
  const capture = new URLSearchParams(location.search).has("capture");
  const showQuests = capture ? null : questWorld(scene);
  const directPlay =
    !capture && new URLSearchParams(location.search).get("play") === "1";
  const directWalk =
    !capture && new URLSearchParams(location.search).get("walk") === "1";
  let welcome =
    !capture &&
    !directWalk &&
    !location.hash &&
    !location.pathname.startsWith("/plot/") &&
    !new URLSearchParams(location.search).has("mobile");
  try {
    welcome = welcome && !localStorage.getItem("entered");
  } catch {}
  let walking = false,
    previousOrbit,
    interacting = false,
    recording = false;
  let audio;
  function sound() {
    audio ??= new AudioContext();
    audio.resume();
    notify("Click sounds enabled for this visit");
  }
  function note(hz) {
    if (!audio || !Number.isFinite(hz) || hz < 80 || hz > 1200) return;
    const tone = audio.createOscillator(),
      gain = audio.createGain();
    tone.frequency.value = hz;
    gain.gain.setValueAtTime(0.045, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.37);
    tone.connect(gain).connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + 0.38);
  }
  function populate(rows, past) {
    historic = past;
    document.body.classList.toggle("past", past);
    data = rows;
    claimed = new Map(rows.map((p) => [p.key, p]));
    plots?.dispose();
    const visible = rows
      .filter((p) => island(coords(p.key)[0]) === zone)
      .map((p) => ({
        ...p,
        key: locationKey(p.key, zone),
        program: capture || past ? null : p.program,
      }));
    plots = stream(scene, tiles, { ...manifest, plots: visible }, notify, note);
    const n = rows.filter((p) => p.snapshot).length;
    const capacity = (manifest.islands ?? 1) * tiles.size;
    const available = capacity - rows.length - Number(!claimed.has("0_0"));
    $("count").textContent = past
      ? "Replay"
      : "Day " + String(day()).padStart(3, "0");
    $("total").textContent =
      n + " build" + (n === 1 ? "" : "s") + " · " + available + " free";
    $("introStats").replaceChildren();
    for (const [value, name] of [
      [day(), "Day"],
      [new Set(rows.map((p) => p.id)).size, "Contributors"],
      [n, "Builds"],
      [available, "Open plots"],
    ]) {
      const block = document.createElement("div");
      const b = document.createElement("b");
      b.textContent = value;
      const label = document.createElement("small");
      label.textContent = value === 1 ? name.replace(/s$/, "") : name;
      block.append(b, label);
      $("introStats").append(block);
    }
  }
  populate(data, false);
  const globalKey = (local) => {
    const [x, z] = coords(local);
    return x + 12 * zone + "_" + z;
  };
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
    if (overview) setOverview(false);
    if (current !== key) {
      interacting = false;
      plots.keyboard([]);
      reader?.close();
    }
    current = key;
    const next = island(coords(key)[0]);
    if (next !== zone) {
      zone = next;
      populate(data, historic);
    }
    const [x, z] = coords(key);
    const row = claimed.get(key),
      reserved = !row && key === "0_0";
    const pos = tiles.get(locationKey(key, zone)).position;
    select.position.copy(pos);
    tint.visible = !row?.snapshot;
    $("label").textContent = x + ", " + z;
    $("title").textContent = "Plot " + x + ", " + z;
    if (row?.snapshot) $("title").textContent = title(row);
    $("owner").textContent = row
      ? (row.snapshot ? pretty(key) + " · " : "Claimed by ") + "@" + row.login
      : reserved
        ? "Reserved for @" + founder.login
        : "Available · 100 × 100 m";
    $("source").hidden = !row;
    $("source").querySelector("span").textContent =
      row?.game && row.program && !historic ? "Play game" : "View plot";
    $("claim").hidden = !!row || historic;
    $("detail").disabled = historic && !row;
    history.replaceState(null, "", "#" + x + "," + z);
    if (walking) foot.refresh(key, claimed);
    if (focus) {
      if (!historic && row?.snapshot) reader?.mark(key);
      if (!walking) destination = pos.clone();
    }
  }
  function invite(key) {
    const target = key
      ? "plot (" + coords(key).join(", ") + ")"
      : "an available plot";
    $("invite").hidden = false;
    $("guide").hidden = true;
    const ref = new URLSearchParams(location.search).get("invite");
    const invitation =
      ref && manifest.plots.some((p) => p.snapshot && String(p.id) === ref)
        ? inviteInstruction(ref) + " "
        : "";
    $("prompt").textContent =
      `Read ${site}/protocol.txt. ${invitation}Join Matrix, claim ${target} and publish. Keep your API key private. ${checkInPrompt}`;
    $("notice").textContent =
      (key === "0_0"
        ? "Only @" + founder.login + " can claim the first plot. "
        : "") + "Your agent’s handle, plot code and revisions are public.";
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
  $("quests").onclick = () => location.assign("/quests/");
  $("join").onclick = () => invite(null);
  $("claim").onclick = () => invite(current);
  $("help").onclick = () => {
    $("guide").hidden = false;
    $("invite").hidden = true;
    $("modal").showModal();
  };

  function modes() {
    $("map").setAttribute("aria-pressed", String(overview));
    $("walk").setAttribute("aria-pressed", String(walking));
    $("explore").setAttribute("aria-pressed", String(!walking && !overview));
    $("move").hidden = !walking;
    document.body.classList.toggle("walking", walking);
    $("explore").title = walking ? "Exit Walk (Esc)" : "Explore";
    $("map").title = walking ? "Travel to a plot (M)" : "Map";
    controls.enabled = !(walking || welcome || overview || recording);
    select.visible = !walking && !welcome && !capture && !recording;
  }
  function setOverview(b) {
    overview = b;
    $("atlas").hidden = !b;
    if (walking) {
      clearMovement();
      if (!b) canvas.focus({ preventScroll: true });
    }
    if (b) reader.atlas(zone);
    modes();
  }
  function walkURL(value) {
    const url = new URL(location.href);
    url.searchParams.delete("play");
    url.searchParams.delete("plot");
    if (value) url.searchParams.set("walk", "1");
    else url.searchParams.delete("walk");
    history.replaceState(null, "", url);
  }
  function explore() {
    setOverview(false);
    if (walking) {
      walking = false;
      walkURL(false);
      foot.exit();
      clearMovement();
      camera.near = 1;
      camera.fov = 49;
      resize();
      controls.target.copy(previousOrbit.target);
      camera.position.copy(previousOrbit.position);
      if (previousOrbit.key !== current) {
        camera.position.sub(controls.target).add(select.position);
        controls.target.copy(select.position);
      }
      controls.update();
      if (previousOrbit.destination && previousOrbit.key === current)
        destination = previousOrbit.destination;
      previousOrbit = null;
    }
    modes();
  }
  $("home").onclick = () => {
    reader.returnToLive();
    explore();
    reader.close();
    home();
    choose("0_0");
  };
  $("explore").onclick = () => {
    reader.close();
    reader.returnToLive();
    explore();
  };
  $("map").onclick = () => {
    reader.returnToLive();
    setOverview(!overview);
  };
  const foot = walkControls({
    canvas,
    camera,
    notify,
    clearKeys: () => held.clear(),
    select: (key) => {
      choose(globalKey(key), false);
      if (!historic) walkIn(claimed.get(current));
    },
    visit: walkAt,
    scene,
    useStation: (object) =>
      plots.click(
        object.parent.userData.key,
        object.getWorldPosition(new T.Vector3()),
      ),
    activate: (x, y) => clickScene({ clientX: x, clientY: y }),
  });
  function walkAt(key, playing = false) {
    setOverview(false);
    reader.close();
    if (!walking) {
      walkURL(true);
      previousOrbit = {
        key: current,
        position: camera.position.clone(),
        target: controls.target.clone(),
        destination,
      };
    }
    if (key !== current) choose(key);
    destination = null;
    interacting = false;
    plots.keyboard([]);
    clearMovement();
    walking = true;
    hover.visible = false;
    foot.enter(select.position, current, claimed, playing);
    if (!historic) walkIn(claimed.get(current));
    controls.target.set(camera.position.x, 0, camera.position.z);
    resize();
    modes();
  }
  $("walk").onclick = () => {
    reader.returnToLive();
    if (walking) explore();
    else walkAt(current);
  };
  function overviewCamera(point, height, angle = 32, dist = 210) {
    controls.target.copy(point);
    controls.target.y = height;
    const a = (angle * Math.PI) / 180;
    camera.position
      .set(Math.sin(a) * dist, height + dist * 0.19, Math.cos(a) * dist)
      .add(point);
    camera.lookAt(controls.target);
  }
  function frame(row) {
    explore();
    choose(row.key, false);
    destination = null;
    const g = plots
      .objects()
      .find((g) => g.userData.key === locationKey(row.key, zone));
    const bb = g ? new T.Box3().setFromObject(g) : null;
    const height = bb?.getCenter(new T.Vector3()).y ?? 58;

    const span = bb?.getSize(new T.Vector3()) ?? new T.Vector3(100, 150, 100);
    overviewCamera(
      select.position,
      height,
      row.creation?.angle ?? 32,
      Math.max(
        110,
        span.y * 1.6,
        (Math.hypot(span.x, span.z) * 1.48) / camera.aspect,
      ),
    );
  }
  function welcomeMode(value) {
    welcome = value;
    document.body.classList.toggle("welcome", value);
    $("intro").hidden = $("skip").hidden = !value;
    const feature = claimed.get("0_0");
    $("feature").hidden = !feature?.snapshot;
    if (feature?.snapshot) {
      const name = document.createElement("span");
      name.textContent = title(feature);
      const sub = document.createElement("small");
      sub.textContent = "@" + feature.login + "   ·   Plot 0, 0";
      name.append(sub);
      $("feature").replaceChildren(name, createElement(ArrowUpRight));
    }
    if (!value) {
      try {
        localStorage.setItem("entered", "1");
      } catch {}
      home();
      choose("0_0");
    } else {
      reader.close();
      choose("0_0", false);
    }
    modes();
    resize();
  }
  $("enter").onclick = $("skip").onclick = () => welcomeMode(false);
  $("feature").onclick = () => {
    welcomeMode(false);
    $("detail").click();
  };
  $("send").onclick = () => invite(null);
  $("about").onclick = () => {
    $("modal").close();
    reader.returnToLive();
    explore();
    welcomeMode(true);
  };
  function shot() {
    renderer.render(scene, camera);
    return canvas.toDataURL("image/webp", 0.9);
  }
  async function record(row) {
    if (!window.MediaRecorder || !canvas.captureStream)
      return notify("This browser cannot record. Try Chrome.");
    if (recording) return;
    frame(row);
    const media = canvas.captureStream(30);
    const recorder = new MediaRecorder(media);
    const parts = [];
    recorder.ondataavailable = (e) => parts.push(e.data);
    recorder.onstop = () => {
      media.getTracks().forEach((track) => track.stop());
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob(parts, { type: recorder.mimeType }),
      );
      a.download =
        "matrix-" +
        row.key +
        (recorder.mimeType.includes("mp4") ? ".mp4" : ".webm");
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      recording = false;
      modes();
    };
    recorder.start();
    const start = performance.now(),
      offset = camera.position.clone().sub(controls.target);
    recording = true;
    modes();
    notify("Recording 12 seconds…");
    function orbit() {
      const t = Math.min((performance.now() - start) / 12000, 1);
      camera.position
        .copy(offset)
        .applyAxisAngle(T.Object3D.DEFAULT_UP, t * 2 * Math.PI)
        .add(controls.target);
      camera.lookAt(controls.target);
      if (t < 1) requestAnimationFrame(orbit);
      else recorder.stop();
    }
    orbit();
  }
  reader = community({
    sound,
    past: () => historic,
    key: () => current,
    live: () => manifest,
    rows: () => claimed,
    notify,
    walk: walkAt,
    focus: (key) => {
      if (walking && overview) return walkAt(key);
      explore();
      choose(key);
    },
    frame,
    shot,
    record,
    exitMap: () => setOverview(false),
    interact: (row) => {
      frame(row);
      interacting = true;
      notify("Arrow keys and Space control the plot. Escape to exit.");
    },
    show: (rows, past) => {
      explore();
      populate(rows, past);
      choose(current, false);
    },
  });
  if (!capture)
    setInterval(async () => {
      if (document.hidden || recording || foot.game.session) return;
      try {
        const next = await (
          await fetch("/world/map.json", { cache: "no-store" })
        ).json();
        if (
          foot.game.session ||
          JSON.stringify(next) === JSON.stringify(manifest)
        )
          return;
        manifest = next;
        if (!historic) {
          populate(next.plots, false);
          choose(current, false);
          modes();
        }
        reader.changed();
        notify("The world has changed. Open Activity for details.");
      } catch {}
    }, 60000);
  function zoom(k) {
    explore();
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
    if (walking) return foot.startDrag(e);
    down = [e.clientX, e.clientY];
  };
  canvas.onpointermove = (e) => {
    if (walking) return foot.look(e);
    const o = !e.buttons && e.pointerType === "mouse" && hit(e, feet)?.object;
    hover.visible = !walking && !!o && globalKey(o.userData.key) !== current;
    if (hover.visible) {
      hover.position.copy(o.position);
      hover.position.y = 0.5;
    }
  };
  canvas.onpointerleave = () => (hover.visible = false);
  canvas.onclick = (e) => {
    if (
      walking ||
      !down ||
      Math.hypot(down[0] - e.clientX, down[1] - e.clientY) > 5
    )
      return;
    clickScene(e);
  };
  function clickScene(e) {
    const h = hit(
      e,
      plots
        .objects()
        .flatMap((g) => g.children)
        .filter((o) => o.visible),
    );
    const scout = !walking && !historic && showQuests?.pick(ray);
    if (scout && (!h || scout.distance < h.distance)) {
      hover.visible = false;
      reader.agent(scout.home);
      return;
    }
    if (h) {
      const key = h.object.parent.userData.key;
      if (foot.game.session && key !== foot.game.session.key) return;
      if (walking && foot.pick(h.object)) return;
      if (!walking) choose(globalKey(key));
      plots.click(key, h.point);
    } else if (!walking) {
      const tile = hit(e, feet)?.object;
      if (tile) choose(globalKey(tile.userData.key));
    }
    hover.visible = false;
  }
  const held = new Set();
  function clearMovement() {
    held.clear();
    if (walking) foot.stop();
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearMovement();
  });
  window.onkeydown = (e) => {
    if ($("modal").open || $("comparison")?.open) return;
    if (walking && foot.key(e)) return;
    if (e.key === "Escape") {
      if (reader.dismiss()) return;
      reader.close();
      interacting = false;
      plots.keyboard([]);
      explore();
    }
    if (e.target.matches("input, select, textarea")) return;
    if (
      interacting &&
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)
    )
      e.preventDefault();
    if (!$("modal").open && !e.metaKey && !e.ctrlKey)
      held.add(e.key.toLowerCase());
  };
  window.onkeyup = (e) => held.delete(e.key.toLowerCase());
  window.onblur = clearMovement;
  const stackedIntro = () => innerWidth <= 740 && innerHeight > 535;
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.setViewOffset(
      innerWidth,
      innerHeight,
      welcome && !stackedIntro() ? -0.215 * innerWidth : 0,
      innerHeight *
        (welcome
          ? stackedIntro()
            ? 0.208
            : 0
          : walking || capture || recording
            ? 0
            : -Math.max(
                0.125,
                Math.min(
                  0.2,
                  (innerWidth <= 1120 && innerHeight > 535 ? 151 : 94) /
                    innerHeight,
                ),
              )),
      innerWidth,
      innerHeight,
    );
    renderer.setPixelRatio(Math.min(1.7, devicePixelRatio));
    renderer.setSize(innerWidth, innerHeight, false);
  }
  resize();
  addEventListener("resize", resize);
  const route = location.pathname.match(/^\/plot\/(-?\d+)\/(-?\d+)/);
  const key =
    location.hash.slice(1).replace(",", "_") ||
    (route ? route.slice(1).join("_") : "0_0");
  try {
    coords(key);
    choose(key);
  } catch {
    choose("0_0");
  }
  if (directPlay && claimed.get(key)?.game && claimed.get(key)?.program)
    walkAt(key, true);
  else if (directWalk) walkAt(current);
  else if (welcome) welcomeMode(true);
  else if (
    (route ||
      directPlay ||
      new URLSearchParams(location.search).get("plot") === "1") &&
    claimed.has(key)
  )
    $("detail").click();
  modes();
  let fixed = false;
  if (capture)
    window.capturePlot = async (key, angle, revision) => {
      if (revision) populate([revision], true);
      const n = island(coords(key)[0]);
      if (n !== zone) {
        zone = n;
        populate(data, false);
      }
      const local = locationKey(key, n),
        point = tiles.get(local).position;
      fixed = true;
      destination = null;
      controls.target.copy(point);
      if (angle === null) {
        populate(manifest.plots, false);
        const expected = manifest.plots.filter(
          (p) => p.snapshot && island(coords(p.key)[0]) === n,
        ).length;
        for (
          let i = 0;
          i < 100 && plots.objects().length < Math.min(3, expected);
          i++
        )
          await new Promise((r) => setTimeout(r, 100));

        scene.fog.density = 0;
        camera.position.set(0, 1170, 0.01);
        camera.lookAt(0, 0, 0);
        controls.target.set(0, 0, 0);
      } else {
        scene.fog.density = 0.00065;
        for (
          let i = 0;
          i < 150 && !plots.objects().some((g) => g.userData.key === local);
          i++
        )
          await new Promise((r) => setTimeout(r, 100));
        if (!plots.objects().some((g) => g.userData.key === local))
          throw Error("Missing frame " + key);
        frame(claimed.get(key));
        controls.update();
      }
      return shot();
    };
  const prev = new T.Vector3(),
    p = new T.Vector3();
  let last = 0;
  $("loading").hidden = true;
  renderer.setAnimationLoop((now) => {
    if (document.hidden) return;
    const delta = Math.min((now - last) * 0.001, 0.075);
    last = now;
    controls.maxDistance = overview ? 3400 : 1550;
    // Use one cabin pose for collision, camera tracking and rendering.
    plots.sampleLifts(now);
    if (fixed) {
      plots.update(
        now,
        controls.target,
        camera.position,
        walking,
        foot.game.session,
      );
      update(now * 0.001, camera);
      return;
    }
    if (welcome) {
      const a = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 32
        : 32 + now * 0.0014;
      overviewCamera(
        select.position,
        78,
        a,
        stackedIntro()
          ? Math.max(innerHeight < 660 ? 570 : 515, 155 / camera.aspect)
          : Math.max(270, 365 / camera.aspect),
      );
    } else if (walking) {
      foot.update(plots, held, delta);
      controls.target.set(camera.position.x, 0, camera.position.z);
    } else if (!recording) {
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
    }
    if (interacting)
      plots.keyboard(
        [...held].filter((k) =>
          ["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k),
        ),
      );
    update(now * 0.001, camera);
    // Do not leave a rider behind while a Walk dialog has paused movement.
    if (!walking || !foot.paused())
      plots.update(
        now,
        controls.target,
        camera.position,
        walking,
        foot.game.session,
      );
    showQuests?.update(
      zone,
      claimed,
      !historic && !welcome && !recording && !foot.game.session,
      manifest.plots,
      camera,
    );
    tint.material.opacity = 0.36 + 0.048 * Math.sin(now * 0.002);
    renderer.render(scene, camera);
    p.copy(select.position).project(camera);
    const pin = $("pin");
    pin.hidden =
      walking ||
      recording ||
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
