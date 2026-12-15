import { MathUtils, Vector3 } from "three";
import {
  coords,
  island,
  locationKey,
  pretty,
  islandName,
  radius,
  site,
  size,
  title,
} from "./config.js";
import { Kite, kiteRig, station } from "./kite.js";
import { physics } from "./physics.js";
import { entrance, Walker } from "./walk.js";
import { gameControls } from "./game.js";

const $ = (id) => document.getElementById(id);
const clamp = MathUtils.clamp;
const touch = matchMedia("(pointer: coarse)");
const heldMovement = [
  "w",
  "a",
  "s",
  "d",
  "arrowup",
  "arrowdown",
  "arrowleft",
  "arrowright",
];

// North stays at the top. The arrow turns with the visitor and the cone shows
// the viewing direction. Redraw only after a visible change.
function radar() {
  const ctx = $("walkGrid").getContext("2d");
  ctx.scale(2, 2);
  const cell = 15,
    width = cell * (radius * 2 + 1);
  let previous = "";
  return (plots, key, p, yaw, dirty) => {
    const bearing = ((Math.round((-yaw * 180) / Math.PI) % 360) + 360) % 360;
    const x = 75 + (p.x * cell) / size,
      z = 75 + (p.z * cell) / size;
    const elevation = Math.round(p.y);
    const state = [
      Math.round(x * 2),
      Math.round(z * 2),
      bearing,
      elevation,
      key,
    ].join();
    if (!dirty && state === previous) return;
    previous = state;
    const heading = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][
      Math.round(bearing / 45) % 8
    ];
    $("bearing").textContent = heading + " · " + bearing + "°";
    $("altitude").textContent = elevation + " m";
    const zone = island(coords(key)[0]);
    const [col, row] = coords(locationKey(key, zone));
    ctx.clearRect(0, 0, 150, 150);
    const square = (x, z, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(
        75 + x * cell - cell / 2 + 0.6,
        75 + z * cell - cell / 2 + 0.6,
        cell - 1.2,
        cell - 1.2,
        2,
      );
      ctx.fill();
    };
    for (let i = -radius; i <= radius; i++)
      for (let j = -radius; j <= radius; j++) square(i, j, "#36574e");
    square(col, row, "#628179");
    for (const plot of plots) {
      if (island(coords(plot.key)[0]) !== zone) continue;
      const [i, j] = coords(locationKey(plot.key, zone));
      square(i, j, "#ffda65");
      ctx.fillStyle = "#855726";
      ctx.fillRect(75 + i * cell - 2.5, 75 + j * cell - 2.5, 5, 5);
    }
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(-yaw);
    const cone = ctx.createRadialGradient(0, 0, 4, 0, 0, width * 0.28);
    cone.addColorStop(0, "#cfffffb0");
    cone.addColorStop(1, "#cfffff00");
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, width * 0.28, -2.16, -0.98);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 6);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#102524";
    ctx.stroke();
    ctx.fillStyle = "white";
    ctx.fill();
    ctx.restore();
  };
}

export function walkControls({
  canvas,
  camera,
  visit,
  select,
  activate,
  scene,
  useStation,
  notify,
  clearKeys,
}) {
  const dialog = $("walkSettings"),
    stick = $("stick");
  const draw = radar();
  const game = gameControls(canvas, () => visit(current, true));
  const velocity = new Vector3(),
    up = new Vector3(0, 1, 0);
  let walker,
    yaw = 0,
    pitch = 0,
    auto = false,
    run = false,
    locked = false,
    mouseLook = false,
    drag,
    stickId,
    side = 0,
    forward = 0;
  let current,
    currentLocal,
    intro = false,
    builds = [],
    next,
    dirty = true,
    loading = false,
    jumpUntil = 0,
    stuck = 0,
    hintTimer,
    cleanTimer;
  let ownedFullscreen = false;
  const paused = () =>
    dialog.open ||
    !$("atlas").hidden ||
    !$("drawer").hidden ||
    $("modal").open ||
    $("comparison")?.open;
  const focus = () => canvas.focus({ preventScroll: true });
  const pressed = (id, value) =>
    $(id).setAttribute("aria-pressed", String(value));
  const setAuto = (v) => {
    auto = v;
    stuck = 0;
    pressed("autoWalk", v);
  };
  const setRun = (v) => {
    run = v;
    pressed("walkRun", v);
  };
  const resetStick = () => {
    side = forward = 0;
    stickId = undefined;
    $("thumb").style.transform = "";
    stick.classList.remove("active");
  };
  function stop() {
    game.clear();
    setAuto(false);
    setRun(false);
    resetStick();
    jumpUntil = 0;
    drag = null;
    if (mouseLook) releaseMouse();
  }
  function hint(text = "", timeout = 3500) {
    clearTimeout(hintTimer);
    $("walkHint").textContent = text;
    $("walkHint").hidden = !text;
    if (timeout && text) hintTimer = setTimeout(() => hint(), timeout);
  }
  function reveal() {
    if (!document.body.classList.contains("clean-walk")) return;
    $("restoreView").classList.add("peek");
    clearTimeout(cleanTimer);
    cleanTimer = setTimeout(
      () => $("restoreView").classList.remove("peek"),
      2300,
    );
  }
  function clean(value) {
    document.body.classList.toggle("clean-walk", value);
    if (value) reveal();
  }
  function refresh(key, rows) {
    if (key !== current) game.end();
    current = key;
    currentLocal = locationKey(key, island(coords(key)[0]));
    const plot = rows.get(key);
    const label = plot?.snapshot ? title(plot) : "Plot " + pretty(key);
    $("walkTitle").textContent = label;
    $("walkBy").textContent = plot
      ? pretty(key) + " · @" + plot.login
      : "Open land · " + islandName(island(coords(key)[0]));
    $("walkPlace").title =
      (plot ? "View details for " : "Open the map at ") + label;
    builds = [...rows.values()].filter((p) => p.snapshot);
    const i = builds.findIndex((p) => p.key === key);
    next = builds[i + 1] ?? builds[0];
    if (i === -1) {
      const [x, z] = coords(key);
      let nearest = Infinity;
      for (const b of builds) {
        const [u, v] = coords(b.key);
        const d = Math.hypot(u - x, v - z);
        if (d < nearest) {
          nearest = d;
          next = b;
        }
      }
    }
    const playable = !!(plot?.game && plot.program);
    game.offer(playable);
    $("walkNext").hidden = playable || !next || next.key === key;
    if (next) {
      $("walkDest").textContent = title(next);
      $("walkNext").title = "Visit " + title(next) + " (N)";
      $("walkArt").hidden = !next.preview;
      if (next.preview)
        $("walkArt").src = next.preview.replace(/\.webp$/, "-art.webp");
    }
    dirty = true;
  }
  $("walkArt").onerror = () => {
    $("walkArt").hidden = true;
  };
  function fov() {
    camera.fov = +$("walkFov").value;
    camera.updateProjectionMatrix();
  }
  for (const [id, out, unit, value] of [
    ["lookSpeed", "lookValue", "%", 100],
    ["walkFov", "fovValue", "°", innerWidth < 700 ? 78 : 70],
  ]) {
    const input = $(id);
    try {
      input.value = localStorage.getItem("matrix-" + id) ?? value;
    } catch {
      input.value = value;
    }
    $(out).textContent = input.value + unit;
    input.oninput = () => {
      $(out).textContent = input.value + unit;
      if (id === "walkFov") fov();
      try {
        localStorage.setItem("matrix-" + id, input.value);
      } catch {}
    };
  }
  let nearby = null,
    kite = null,
    rack = null,
    rig,
    lastAction = "";
  const use = $("walkUse");
  function prompt() {
    const action = kite
      ? ""
      : ({ lift: "Ride elevator", call: "Call elevator", kite: "Grab kite" }[
          nearby?.userData.walkAction
        ] ?? "");
    if (lastAction !== action) {
      use.hidden = !action;
      use.querySelector("span").textContent = action;
      lastAction = action;
    }
    const jumpLabel = kite?.flying
      ? kite.cooldown > 0
        ? Math.ceil(kite.cooldown) + " s"
        : "Boost"
      : kite
        ? "Launch"
        : "Jump";
    if (kite) {
      const speed = Math.round(kite.flying ? kite.speed * 3.6 : 0) + " km/h";
      if ($("kiteSpeed").textContent !== speed)
        $("kiteSpeed").textContent = speed;
    }
    const label = $("jump").querySelector("span");
    if (label.textContent !== jumpLabel) {
      label.textContent = jumpLabel;
      $("jump").title = (kite?.flying ? "Boost" : jumpLabel) + " (Space)";
    }
  }
  function drop() {
    if (rack) {
      rack.userData.carried = false;
      rack.visible = true;
    }
    kite = rack = nearby = null;
    $("move").classList.remove("kiting");
    rig?.(null);
    prompt();
  }
  function useAction() {
    if (!walker || paused()) return;
    focus();
    if (kite) {
      drop();
      hint("Kite released");
    } else if (nearby?.visible) {
      if (nearby.userData.walkAction === "kite") {
        setAuto(false);
        setRun(false);
        rack = nearby;
        rack.userData.carried = true;
        rack.visible = false;
        kite = new Kite(yaw);
        $("move").classList.add("kiting");
        rig ??= kiteRig(scene);
        pitch = -0.15;
        hint(
          touch.matches
            ? "Kite ready · Tap Launch"
            : "Kite ready · Press Space to launch",
          0,
        );
      } else {
        setAuto(false);
        useStation(nearby);
      }
      nearby = null;
      prompt();
    }
  }
  function pick(object) {
    if (!object.userData.walkAction) return false;
    if (object === nearby) useAction();
    else if (!kite)
      hint(
        object.userData.walkAction === "kite"
          ? "Walk closer to grab the kite"
          : object.userData.walkAction === "lift"
            ? "Step inside the elevator to ride"
            : "Step closer to the elevator control",
      );
    return true;
  }
  use.onclick = $("kiteRelease").onclick = useAction;
  function enter(center, key, rows, playing) {
    game.end();
    drop();
    const first = !walker;
    stop();
    clean(false);
    const entry = entrance(center, rows.get(key)?.creation);
    walker = new Walker(entry.x, entry.z, entry.y);
    yaw = entry.yaw;
    pitch = 0.18;
    loading = false;
    refresh(key, rows);
    if (playing) game.begin(currentLocal);
    camera.near = 0.08;
    fov();
    camera.position.copy(walker.eye);
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    focus();
    intro = first && !playing;
    hint();
  }
  function exit() {
    game.end();
    drop();
    stop();
    clean(false);
    hint();
    walker = null;
    if (dialog.open) dialog.close();
    if (ownedFullscreen && document.fullscreenElement)
      document.exitFullscreen().catch(() => {});
  }
  function jump() {
    if (!paused()) jumpUntil = performance.now() + 155;
  }
  function turn(dx, dy, rate) {
    const factor = (rate * +$("lookSpeed").value) / 100;
    yaw -= dx * factor;
    pitch = clamp(pitch - dy * factor, -1.47, 1.47);
  }
  function startDrag(e) {
    if (!walker || paused() || locked || drag || e.button !== 0) return;
    focus();
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  }
  function look(e) {
    if (!walker || paused()) return;
    reveal();
    if (locked) turn(e.movementX, e.movementY, 0.0024);
    else if (drag?.id === e.pointerId) {
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: true };
      turn(dx, dy, e.pointerType === "touch" ? 0.0065 : 0.0046);
    } else if (mouseLook && e.pointerType === "mouse") {
      // The cursor remains free on browsers that decline pointer lock.
      turn(e.movementX, e.movementY, 0.0024);
    }
  }
  canvas.addEventListener("pointerup", (e) => {
    if (!walker || paused()) return;
    if (locked && e.button === 0) activate(innerWidth / 2, innerHeight / 2);
    if (e.pointerId !== drag?.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) {
      if (
        document.body.classList.contains("clean-walk") &&
        e.pointerType === "touch"
      )
        clean(false);
      else activate(e.clientX, e.clientY);
    }
    drag = null;
    reveal();
  });
  canvas.addEventListener("lostpointercapture", (e) => {
    if (e.pointerId === drag?.id) drag = null;
  });
  function steer(e) {
    if (e.pointerId !== stickId) return;
    const b = stick.getBoundingClientRect();
    const x = e.clientX - b.left - b.width / 2,
      z = e.clientY - b.top - b.height / 2;
    const r = b.width * 0.31,
      d = Math.max(r, Math.hypot(x, z));
    side = x / d;
    forward = z / d;
    $("thumb").style.transform =
      "translate(" + side * r + "px," + forward * r + "px)";
    if (Math.hypot(side, forward) < 0.12) side = forward = 0;
  }
  stick.onpointerdown = (e) => {
    if (stickId !== undefined || paused()) return;
    setAuto(false);
    stickId = e.pointerId;
    stick.setPointerCapture(stickId);
    stick.classList.add("active");
    steer(e);
  };
  stick.onpointermove = steer;
  stick.onlostpointercapture = (e) => {
    if (e.pointerId === stickId) resetStick();
  };
  $("jump").onpointerdown = jump;
  $("jump").onclick = (e) => {
    if (e.detail === 0) jump();
    focus();
  };
  $("autoWalk").onclick = () => {
    setAuto(!auto);
    focus();
  };
  $("walkRun").onclick = () => {
    setRun(!run);
    focus();
  };
  $("walkReset").onclick = () => visit(current, !!game.session);
  $("walkNext").onclick = () => {
    if (next && next.key !== current) visit(next.key);
  };
  $("walkPlace").onclick = () => {
    $($("source").hidden ? "map" : "detail").click();
  };
  $("walkRadar").onclick = () => $("map").click();
  $("walkOptions").onclick = () => {
    stop();
    clearKeys();
    hint();
    $("lookGuide").textContent = touch.matches
      ? "Move with the left stick and drag the view with another finger. Tap a creation to interact. Use the map to travel."
      : "Drag to look and click a creation to interact. Mouse look follows the cursor. Press Esc to release it.";
    $("walkLink").querySelector("span").textContent = "Copy walk link";
    $("walkAddress").hidden = true;
    dialog.showModal();
  };
  $("walkLink").onclick = async () => {
    const url = site + "/?walk=1#" + current.replace("_", ",");
    try {
      await navigator.clipboard.writeText(url);
      $("walkLink").querySelector("span").textContent = "Walk link copied";
    } catch {
      const field = $("walkAddress");
      field.value = url;
      field.hidden = false;
      field.select();
    }
  };
  $("settingsClose").onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
  dialog.onclose = () => {
    if (walker) focus();
  };
  $("hideView").onclick = () => {
    dialog.close();
    clean(true);
  };
  $("restoreView").onclick = () => {
    clean(false);
    focus();
  };
  $("walkScreen").hidden = !document.fullscreenEnabled;
  $("walkScreen").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        await document.documentElement.requestFullscreen();
        ownedFullscreen = true;
      }
      dialog.close();
    } catch {
      notify("Full screen is unavailable in this browser.");
    }
  };
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement) ownedFullscreen = false;
    $("walkScreen").querySelector("span").textContent =
      document.fullscreenElement ? "Exit full screen" : "Full screen";
  });
  function releaseMouse() {
    mouseLook = false;
    pressed("mouseLook", false);
    $("walkAim").hidden = true;
    canvas.style.cursor = "";
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    hint();
  }
  function freeCursor() {
    if (!mouseLook || locked) return;
    canvas.style.cursor = "crosshair";
    hint("Move the cursor over the scene to look · Esc to stop");
  }
  $("mouseLook").onclick = () => {
    if (mouseLook) {
      releaseMouse();
      return;
    }
    focus();
    mouseLook = true;
    pressed("mouseLook", true);
    if (!canvas.requestPointerLock) return freeCursor();
    try {
      canvas.requestPointerLock()?.catch(freeCursor);
    } catch {
      freeCursor();
    }
  };
  document.addEventListener("pointerlockerror", freeCursor);
  document.addEventListener("pointerlockchange", () => {
    locked = document.pointerLockElement === canvas;
    if (!locked) {
      releaseMouse();
      if (walker && !paused()) focus();
    } else if (!walker || paused() || !mouseLook) releaseMouse();
    else {
      $("walkAim").hidden = false;
      hint("Esc to release the mouse · Click to interact");
    }
  });
  function key(e) {
    if (!walker) return false;
    if (e.metaKey || e.ctrlKey || e.altKey) return true;
    if (dialog.open) return true;
    if (e.key === "Escape") {
      if (mouseLook) {
        releaseMouse();
        return true;
      }
      if (document.body.classList.contains("clean-walk")) {
        clean(false);
        return true;
      }
      if (!$("atlas").hidden) {
        $("map").click();
        return true;
      }
      if (game.session && !paused()) {
        game.end();
        stop();
        clearKeys();
        focus();
        return true;
      }
      return false;
    }
    if (paused()) {
      if (e.key.toLowerCase() === "m" && !$("atlas").hidden) $("map").click();
      return true;
    }
    if (game.key(e)) return true;
    const k = e.key.toLowerCase();
    if ((k === " " || k === "enter") && e.target.closest("button,a"))
      return true;
    if (k === "enter") {
      e.preventDefault();
      if (!e.repeat) activate(innerWidth / 2, innerHeight / 2);
      return true;
    }
    if (kite && k === "f") return true;
    if (heldMovement.includes(k) && auto) setAuto(false);
    const action = {
      g: kite ? "kiteRelease" : "walkUse",
      f: "autoWalk",
      r: "walkReset",
      l: "mouseLook",
      m: "map",
      n: "walkNext",
      i: "walkPlace",
      "?": "walkOptions",
    }[k];
    if (action || k === " " || k === "h") {
      e.preventDefault();
      if (!e.repeat) {
        if (action) $(action).click();
        else if (k === " ") jump();
        else clean(!document.body.classList.contains("clean-walk"));
      }
      return true;
    }
    if (k.startsWith("arrow") || k === "pageup" || k === "pagedown")
      e.preventDefault();
    return false;
  }
  function update(plots, held, dt) {
    if (!paused()) {
      const groups = plots.walkingSurfaces(walker.feet);
      if (loading !== !groups) {
        loading = !groups;
        hint(loading ? "Loading nearby builds…" : "", 0);
      }
      if (groups && intro) {
        intro = false;
        hint(
          touch.matches
            ? "Use the stick to move · Drag to look"
            : "WASD to move · Drag to look · ? for controls",
          4500,
        );
      }
      const down = (k) => Number(held.has(k));
      turn(
        (down("e") - down("q")) * dt,
        (down("pagedown") - down("pageup")) * dt,
        1.65,
      );
      if (groups) {
        velocity.set(
          side +
            (down("d") || down("arrowright")) -
            (down("a") || down("arrowleft")),
          0,
          forward +
            (down("s") || down("arrowdown")) -
            (down("w") || down("arrowup") || Number(auto)),
        );
        const speed =
          run || held.has("shift") ? physics.runSpeed : physics.walkSpeed;
        velocity.clampLength(0, 1);
        const moveX = velocity.x,
          moveZ = velocity.z;
        if (game.session && !game.session.walk) velocity.set(0, 0, 0);
        if (kite) {
          const wasFlying = kite.flying;
          const jump = jumpUntil > performance.now();
          jumpUntil = 0;
          yaw = kite.fly(walker, velocity, yaw, dt, jump);
          if (!wasFlying && kite.flying) {
            pitch = -0.18;
            hint(
              touch.matches
                ? "Stick to steer and dive · Boost to climb"
                : "A / D bank · W dive · S slow · Space boost",
              6000,
            );
          }
        }
        if (!kite?.flying)
          velocity.applyAxisAngle(up, yaw).multiplyScalar(speed);
        const { x, z } = walker.feet;
        const jumping = jumpUntil > performance.now() && walker.grounded;
        if (jumping) jumpUntil = 0;
        camera.position.copy(walker.update(groups, velocity, dt, jumping));
        if (kite?.flying && walker.grounded) {
          drop();
          hint("Landed · Kite returned to its rack");
        }
        if (!kite)
          nearby = station(
            game.session
              ? groups.filter((g) => g.userData.key === currentLocal)
              : groups,
            walker,
          );
        prompt();
        if (auto) {
          stuck =
            Math.hypot(x - walker.feet.x, z - walker.feet.z) < 0.001
              ? stuck + dt
              : 0;
          if (stuck > 0.28) setAuto(false);
        }
        const key =
          Math.round(walker.feet.x / size) +
          "_" +
          Math.round(walker.feet.z / size);
        if (key !== currentLocal) select(key);
        if (game.session) {
          const [col, row] = coords(currentLocal);
          game.session.pose = {
            x: walker.feet.x - col * size,
            y: walker.feet.y,
            z: walker.feet.z - row * size,
            yaw,
            pitch,
            grounded: walker.grounded,
            moveX,
            moveZ,
          };
        }
      }
      camera.rotation.set(pitch, yaw, (kite?.bank ?? 0) * 0.24, "YXZ");
      rig?.(kite, camera, performance.now() * 0.001);
    }
    draw(builds, current, walker.feet, yaw, dirty);
    dirty = false;
  }
  return {
    game,
    enter,
    exit,
    stop,
    key,
    update,
    refresh,
    look,
    startDrag,
    pick,
    paused,
  };
}
