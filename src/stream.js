import * as T from "three";
import { liftMotion } from "./lift.js";
import { size } from "./config.js";
import { shapes, validateFrame, validateGame } from "./validate.js";

function renderPart(p) {
  const g = new T.BufferGeometry();
  const attr = (name, a) =>
    g.setAttribute(name, new T.Float32BufferAttribute(a, 3));
  attr("position", p.positions);
  if (p.indices) g.setIndex(p.indices);
  if (p.normals) attr("normal", p.normals);
  else if (p.kind === "mesh") g.computeVertexNormals();
  if (p.colors) attr("color", p.colors);
  const opts = { vertexColors: !!p.colors };
  if (p.texture) {
    const { rgba, width, height, flip, uv } = p.texture;
    const map = new T.DataTexture(new Uint8Array(rgba), width, height);
    map.flipY = flip;
    map.colorSpace = T.SRGBColorSpace;
    map.needsUpdate = true;
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    opts.map = map;
  }
  let obj;
  if (p.kind === "mesh") {
    Object.assign(opts, { wireframe: p.wire, side: T.DoubleSide });
    const m = p.basic
      ? new T.MeshBasicMaterial(opts)
      : new T.MeshStandardMaterial({
          ...opts,
          roughness: p.roughness,
          metalness: p.metalness,
          flatShading: p.flat,
          emissive: new T.Color(...p.emissive),
        });
    if (p.instances) {
      obj = new T.InstancedMesh(g, m, p.instances.length / 16);
      obj.instanceMatrix.array.set(p.instances);
      if (p.instanceColors)
        obj.instanceColor = new T.InstancedBufferAttribute(
          new Float32Array(p.instanceColors),
          3,
        );
    } else obj = new T.Mesh(g, m);
    obj.receiveShadow = true;
  } else if (p.kind === "points")
    obj = new T.Points(g, new T.PointsMaterial({ ...opts, size: p.size }));
  else {
    const Line = { line: T.Line, segments: T.LineSegments, loop: T.LineLoop }[
      p.kind
    ];
    obj = new Line(g, new T.LineBasicMaterial(opts));
  }
  obj.matrixAutoUpdate = false;
  return obj;
}
export function apply(group, frame, positions) {
  group.children.forEach((o, i) => {
    const m = frame[i];
    if (positions?.[i] && o.userData.dynamic) {
      const g = o.geometry;
      g.attributes.position.array.set(positions[i]);
      g.attributes.position.needsUpdate = true;
      g.computeBoundingSphere();
      if (o.isMesh) g.computeVertexNormals();
    }
    o.matrix.fromArray(m);
    o.matrixWorldNeedsUpdate = true;
    o.material.color.fromArray(m, 16);
    o.material.opacity = m[19];
    const transparent = m[19] < 1;
    if (transparent !== o.material.transparent) {
      o.material.transparent = transparent;
      o.material.needsUpdate = true;
    }
    o.visible = !!m[20] && !o.userData.carried;
  });
}
export function plotGroup(data, point) {
  const group = new T.Group();
  group.userData.stations = [];
  for (const part of data.parts) {
    const object = renderPart(part);
    object.userData.dynamic = part.dynamic;
    if (part.collision === "solid" || part.collision === "passable")
      object.userData.collision = part.collision;
    if (part.walkAction) {
      object.userData.walkAction = part.walkAction;
      group.userData.stations.push(object);
    }
    group.add(object);
  }
  group.position.copy(point);
  apply(group, data.frame);
  return group;
}

function nearby(point, target) {
  // Include the next plot before a sprint can cross its edge.
  const reach = size / 2 + 2;
  return (
    Math.abs(point.x - target.x) <= reach &&
    Math.abs(point.z - target.z) <= reach
  );
}

export function stream(scene, tiles, manifest, notify, note = () => {}) {
  let disposed = false,
    keys = [];
  const original = new Map();
  const lights = Array.from(
    { length: 2 },
    () => new T.PointLight(0xffffff, 0, 1),
  );
  scene.add(...lights);
  const builds = manifest.plots.filter((p) => p.snapshot);
  // Tiny markers keep the whole island readable even when the heavy assets are unloaded.
  const marker = new T.OctahedronGeometry(7);
  const markerMat = new T.MeshStandardMaterial({
    color: 0xf5feff,
    flatShading: true,
  });
  for (const p of manifest.plots) {
    const tile = tiles.get(p.key);
    original.set(tile, tile.material.color.clone());
    tile.material.color.set(p.snapshot ? 0x70b79b : 0xb8c990);
    if (!p.snapshot) continue;
    p.marker = new T.Mesh(marker, markerMat);
    p.marker.position.y = 13;
    tile.add(p.marker);
  }
  for (const p of builds) {
    const tile = tiles.get(p.key);
    tile.children[0].visible = false;
    p.point = tile.position;
  }
  async function load(p) {
    p.loading = true;
    try {
      const data = await (await fetch(p.snapshot)).json();
      if (disposed) return;
      p.boxes = shapes(data);
      p.animate = data.live;
      p.lights = data.lights ?? [];
      p.hz = data.clickTone;
      p.positions = data.parts.map((part) =>
        part.dynamic ? part.positions : null,
      );
      validateFrame(data.frame, p.boxes);
      const g = plotGroup(data, p.point);
      g.userData.key = p.key;
      p.static = data.frame;
      p.marker.visible = false;
      p.group = g;
      scene.add(g);
    } catch {
      p.failed = true;
      notify("Plot unavailable: " + p.key);
    } finally {
      p.loading = false;
    }
  }
  function stop(p, failed = false) {
    p.worker?.terminate();
    p.worker = null;
    p.lift = null;
    p.busy = false;
    p.click = null;
    if (failed) p.session?.end();
    clearTimeout(p.timer);
    if (p.group) apply(p.group, p.static, p.positions);
    if (failed) {
      p.paused = true;
      notify("Live program paused. Showing the saved model.");
    }
  }
  function start(p) {
    const worker = new Worker(new URL("./guest.worker.js", import.meta.url), {
      type: "module",
    });
    p.worker = worker;
    p.lift = liftMotion(p.group);
    p.busy = true;
    p.timer = setTimeout(() => stop(p, true), 12000);
    worker.onerror = () => {
      if (worker === p.worker) stop(p, true);
    };
    worker.onmessage = ({ data }) => {
      if (worker !== p.worker) return;
      clearTimeout(p.timer);
      try {
        const game =
          p.session && !Array.isArray(data) ? validateGame(data.game) : null;
        const frame = validateFrame(
          data.frame ?? data,
          p.boxes,
          data.positions,
        );
        p.lift?.receive(frame, p.last);
        apply(p.group, frame, data.positions);
        if (game) p.session.show(game);
        p.busy = false;
      } catch {
        stop(p, true);
      }
    };
    p.last = p.start = performance.now();
    worker.postMessage({
      start: true,
      core: manifest.core,
      program: p.program,
    });
  }
  function remove(p) {
    scene.remove(p.group);
    for (const o of p.group.children) {
      o.geometry.dispose();
      o.material.map?.dispose();
      o.material.dispose();
      o.dispose?.();
    }
    p.group = null;
  }
  let last = -1000,
    playing = null;
  return {
    keyboard: (values) => (keys = values),
    dispose() {
      disposed = true;
      scene.remove(...lights);
      for (const [tile, c] of original) {
        tile.material.color.copy(c);
        tile.children[0].visible = true;
      }
      for (const p of builds) {
        stop(p);
        p.marker.removeFromParent();
        if (p.group) remove(p);
      }
      marker.dispose();
      markerMat.dispose();
    },
    objects: () => builds.map((p) => p.group).filter(Boolean),
    sampleLifts(now) {
      for (const p of builds) p.lift?.sample(now);
    },
    walkingSurfaces(point) {
      const groups = [];
      for (const p of builds) {
        if (!nearby(p.point, point)) continue;
        if (p.group) groups.push(p.group);
        else if (!p.failed) return null;
      }
      return groups;
    },
    click(key, point) {
      if (playing && playing.key !== key) return;
      const p = builds.find((p) => p.key === key);
      if (p?.group) note(p.hz);
      if (p?.worker) p.click = point.clone().sub(p.point).toArray();
    },
    update(now, target, eye, onFoot = false, session = null) {
      if (session !== playing) {
        // Reset the previous guest on exit and start every game from a fresh build.
        for (const p of builds) {
          const next =
            session?.key === p.key && p.game && p.program ? session : null;
          if (p.session || next) stop(p);
          p.session = next;
        }
        playing = session;
        last = -1000;
      }
      if (now - last > 300) {
        last = now;
        for (const p of builds)
          p.dist = p.session ? 0 : p.point.distanceTo(target);
        builds.sort((a, b) => a.dist - b.dist);
        lights.forEach((light, i) => {
          const focus = builds[0],
            l = focus?.group && focus.lights[i];
          light.intensity = 0;
          if (l && focus.dist < 100) {
            light.position.fromArray(l).add(focus.point);
            light.color.fromArray(l, 3);
            light.intensity = l[6];
            light.distance = l[7];
          }
        });
        let active = 0,
          loading = builds.filter((p) => p.loading).length;
        // Keep a full neighborhood of small plots without loading twenty huge ones.
        const small = innerWidth < 700;
        let bytes = small ? 10_000_000 : 24_000_000;
        let objects = small ? 420 : 900;
        for (const [i, p] of builds.entries()) {
          if (p.session && (p.failed || p.paused)) {
            p.session.end();
            notify("Game unavailable. Returning to Walk.");
          }
          const detail =
            i === 0 ||
            (onFoot && nearby(p.point, target)) ||
            (i < (small ? 9 : 20) &&
              (p.dist < 340 || (onFoot && eye.y > 140)) &&
              (p.bytes ?? 0) <= bytes &&
              (p.objects ?? 0) <= objects);
          if (detail) {
            bytes -= p.bytes ?? 0;
            objects -= p.objects ?? 0;
          }
          if (!p.group) {
            if (detail && !p.loading && !p.failed && loading < 3) {
              load(p);
              loading++;
            }
            continue;
          }
          if (!detail) {
            p.marker.visible = true;
            stop(p);
            remove(p);
            continue;
          }
          const run =
            !document.hidden &&
            p.program &&
            (p.animate || p.session) &&
            !p.paused &&
            p.dist < 160 &&
            eye.distanceTo(p.point) < 575 &&
            active++ < (innerWidth < 700 ? 1 : 3);
          if (run && !p.worker) start(p);
          if (!run && p.worker) stop(p);
        }
      }
      for (const p of builds)
        if (
          p.worker &&
          !p.busy &&
          now - p.last >= 45 &&
          (!p.session || p.session.pose)
        ) {
          p.busy = true;
          p.timer = setTimeout(() => stop(p, true), 1200);
          const d = Math.min(0.15, (now - p.last) / 1000);
          p.worker.postMessage({
            t: (now - p.start) / 1000,
            d,
            player: p.session?.read(d),
            click: p.click ?? null,
            keys: p === builds[0] ? keys : [],
            // Walk shares only proximity. The selected game receives player input separately.
            visiting:
              onFoot &&
              Math.hypot(target.x - p.point.x, target.z - p.point.z) <= 42,
          });
          p.click = null;
          p.last = now;
        }
    },
  };
}
