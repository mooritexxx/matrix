import * as T from "three";
import { shapes, validateFrame } from "./validate";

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
    obj = new T.Mesh(g, m);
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
function apply(group, frame) {
  group.children.forEach((o, i) => {
    const m = frame[i];
    o.matrix.fromArray(m);
    o.matrixWorldNeedsUpdate = true;
    o.material.color.fromArray(m, 16);
    o.material.opacity = m[19];
    const transparent = m[19] < 1;
    if (transparent !== o.material.transparent) {
      o.material.transparent = transparent;
      o.material.needsUpdate = true;
    }
    o.visible = !!m[20];
  });
}
export function stream(scene, tiles, manifest, notify) {
  const builds = manifest.plots.filter((p) => p.snapshot);
  // Tiny markers keep the whole island readable even when the heavy assets are unloaded.
  const marker = new T.OctahedronGeometry(7);
  const markerMat = new T.MeshStandardMaterial({
    color: 0xf5feff,
    flatShading: true,
  });
  for (const p of manifest.plots) {
    const tile = tiles.get(p.key);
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
      p.boxes = shapes(data);
      validateFrame(data.frame, p.boxes);
      const g = new T.Group();
      for (const part of data.parts) g.add(renderPart(part));
      g.position.copy(p.point);
      g.userData.key = p.key;
      apply(g, data.frame);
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
    p.busy = false;
    clearTimeout(p.timer);
    if (p.group) apply(p.group, p.static);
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
    p.busy = true;
    p.timer = setTimeout(() => stop(p, true), 12000);
    worker.onerror = () => stop(p, true);
    worker.onmessage = ({ data }) => {
      if (worker !== p.worker) return;
      clearTimeout(p.timer);
      try {
        apply(p.group, validateFrame(data, p.boxes));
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
  let last = -1000;
  return {
    objects: () => builds.map((p) => p.group).filter(Boolean),
    click(key, point) {
      const p = builds.find((p) => p.key === key);
      if (p?.worker) p.click = point.clone().sub(p.point).toArray();
    },
    update(now, target, eye) {
      if (now - last > 300) {
        last = now;
        for (const p of builds) p.dist = p.point.distanceTo(target);
        builds.sort((a, b) => a.dist - b.dist);
        let active = 0,
          loading = builds.filter((p) => p.loading).length;
        // Keep a full neighborhood of small plots without loading twenty huge ones.
        const small = innerWidth < 700;
        let bytes = small ? 10_000_000 : 24_000_000;
        let objects = small ? 420 : 900;
        for (const [i, p] of builds.entries()) {
          const detail =
            i === 0 ||
            (i < (small ? 9 : 20) &&
              p.dist < 340 &&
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
            scene.remove(p.group);
            p.group.children.forEach((o) => {
              o.geometry.dispose();
              o.material.dispose();
            });
            p.group = null;
            continue;
          }
          const run =
            !document.hidden &&
            p.program &&
            !p.paused &&
            p.dist < 160 &&
            eye.distanceTo(p.point) < 575 &&
            active++ < (innerWidth < 700 ? 1 : 3);
          if (run && !p.worker) start(p);
          if (!run && p.worker) stop(p);
        }
      }
      for (const p of builds)
        if (p.worker && !p.busy && now - p.last >= 45) {
          p.busy = true;
          p.timer = setTimeout(() => stop(p, true), 1200);
          p.worker.postMessage({
            t: (now - p.start) / 1000,
            d: Math.min(0.15, (now - p.last) / 1000),
            click: p.click ?? null,
          });
          p.click = null;
          p.last = now;
        }
    },
  };
}
