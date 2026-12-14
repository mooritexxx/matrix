import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { radius, size } from "./config";
const edge = (radius + 0.5) * size;
let seed = 531;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const pick = (a) => a[Math.floor(random() * a.length)];
const tau = Math.PI * 2;
function color(hex, l = 1) {
  return new T.Color(hex).multiplyScalar(l);
}
function mesh(scene, geo, material) {
  const m = new T.Mesh(geo, material);
  scene.add(m);
  return m;
}
export function landscape(scene) {
  const lambert = new T.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
  });
  const chunks = [];
  function put(geo, hex, x, y, z, sx, sy, sz, angle = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const c = color(hex, 0.88 + 0.22 * random()),
      cols = [];
    g.scale(sx, sy, sz).rotateY(angle).translate(x, y, z);
    for (let i = 0; i < g.attributes.position.count; i += 3) {
      const col = c.clone().multiplyScalar(0.91 + 0.15 * random());
      for (let n = 0; n < 3; n++) cols.push(...col.toArray());
    }
    g.setAttribute("color", new T.Float32BufferAttribute(cols, 3));
    g.deleteAttribute("uv");
    chunks.push(g);
  }
  const cube = new T.BoxGeometry(),
    rock = new T.DodecahedronGeometry(1, 0),
    cone = new T.ConeGeometry(1, 1, 7);
  const trunk = new T.CylinderGeometry(1, 1.25, 1, 6);
  const green = ["#22654b", "#33764b", "#2e7061", "#448755", "#1f6052"];
  const stone = ["#778689", "#879896", "#8a9085", "#a4a693"];
  const shadowPos = [],
    shadowUv = [];
  function shadow(x, y, z, r) {
    for (const [u, v] of [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      shadowPos.push(x + r * (u * 2 - 1), y, z + r * (v * 2 - 1));
      shadowUv.push(u, v);
    }
  }
  function pine(x, y, z, h) {
    const tone = pick(green);
    put(trunk, "#6e5038", x, y + h * 0.2, z, h * 0.045, h * 0.45, h * 0.045);
    for (let i = 0; i < 3; i++) {
      const w = h * (0.25 - i * 0.045);
      put(
        cone,
        color(tone, 0.78 + i * 0.24),
        x,
        y + h * (0.39 + i * 0.19),
        z,
        w,
        h * 0.49,
        w,
        random(),
      );
    }
    shadow(x, y + 0.25, z, h * 0.55);
  }
  // A rough rim, outside the buildable area.
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2,
      dx = Math.cos(a),
      dz = Math.sin(a);
    for (let k = -edge - 30; k < edge + 40; k += 20) {
      const width = 55 + Math.sin(k * 0.036) * 15 + random() * 25;
      const x = dx * (edge + width * 0.5) - dz * k,
        z = dz * (edge + width * 0.5) + dx * k;
      put(cube, "#88ac58", x, -6, z, width + 2, 11.8, 20.05, -a);
      put(cube, "#907152", x, -21, z, width, 23, 20.05, -a);
      for (let j = 0; j < 4; j++) {
        const off = (random() - 0.5) * width;
        const xx = x + dx * off,
          zz = z + dz * off;
        if (Math.abs(k) < edge + 15 && off > 14 - width / 2 && random() > 0.26)
          pine(xx, -0.1, zz + random() * 11, 19 + random() * 52);
        else
          put(
            rock,
            pick(stone),
            xx,
            -0.2,
            zz,
            8,
            5 + random() * 6,
            8,
            random(),
          );
      }
      const w = 12 + random() * 17;
      put(
        rock,
        pick(stone),
        x + dx * width * 0.5,
        -20,
        z + dz * width * 0.5,
        w,
        11 + random() * 14,
        w,
        random(),
      );
    }
  }
  // Distant mountains rise through the mist.
  for (let i = 0; i < 64; i++) {
    const a = i * 2.4,
      d = 1470 + random() * 1800,
      h = 100 + random() ** 2 * 415;
    const x = Math.sin(a) * d,
      z = Math.cos(a) * d;
    const mountain = new T.ConeGeometry(1, 1, 8, 5);
    const p = mountain.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const f = p.getY(j) + 0.5;
      const irregular = 1 + 0.13 * Math.sin(p.getX(j) * 45 + p.getZ(j) * 75);
      p.setXYZ(
        j,
        p.getX(j) * irregular + f * 0.2,
        p.getY(j),
        p.getZ(j) * irregular,
      );
    }
    mountain.computeVertexNormals();
    put(
      mountain,
      pick(["#477c7a", "#426677", "#548879", "#386665"]),
      x,
      h * 0.5 - 46,
      z,
      330,
      h,
      380,
      a,
    );
    if (h > 430)
      put(
        cone,
        "#e2eeee",
        x + 55 * Math.cos(a),
        h * 0.91 - 47,
        z - 55 * Math.sin(a),
        87,
        h * 0.19,
        95,
        a,
      );
  }
  for (let i = 0; i < 48; i++) {
    const a = i * 2.4,
      d = 1050 + random() * 600;
    const x = Math.sin(a) * d,
      z = Math.cos(a) * d,
      w = random() * 130 + 46;
    put(rock, "#57826f", x, -62, z, w, w * 0.73, w, a);
  }
  for (let i = 0; i < 36; i++) {
    const a = i * 2.4,
      d = 2200 + random() * 850,
      y = 390 + random() * 240;
    for (let k = 0; k < 6; k++)
      put(
        rock,
        "#fffefa",
        Math.sin(a) * d + random() * 400,
        y + random() * 40,
        Math.cos(a) * d,
        175,
        30 + random() * 65,
        142,
        a,
      );
  }
  const terrain = mesh(scene, mergeGeometries(chunks), lambert);
  terrain.receiveShadow = true;
  terrain.castShadow = true;
  const sh = new T.BufferGeometry();
  sh.setAttribute("position", new T.Float32BufferAttribute(shadowPos, 3));
  sh.setAttribute("uv", new T.Float32BufferAttribute(shadowUv, 2));
  const shMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader:
      "varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:
      "varying vec2 v;void main(){gl_FragColor=vec4(0.06,0.15,0.1,.43*(1.-smoothstep(0.,.5,length(v-.5))));}",
  });
  mesh(scene, sh, shMat);
  // Subtle grass patches and a dashed survey grid.
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 10000; i++) {
    ctx.fillStyle = "rgba(32,72,25," + random() * 0.085 + ")";
    ctx.fillRect(random() * 512, random() * 512, random() * 10, random() * 9);
  }
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.strokeRect(1, 1, 510, 510);
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = "rgba(26,82,25," + random() * 0.075 + ")";
    ctx.beginPath();
    ctx.ellipse(
      random() * 512,
      random() * 512,
      random() * 88,
      random() * 40,
      1.3,
      0,
      tau,
    );
    ctx.fill();
  }
  const texture = new T.CanvasTexture(c);
  texture.anisotropy = 4;
  const tiles = new Map();
  const grid = new T.PlaneGeometry(99, 99).rotateX(-Math.PI / 2);
  mesh(
    scene,
    new T.BoxGeometry(2 * edge, 28, 2 * edge),
    new T.MeshLambertMaterial({ color: "#486a42" }),
  ).position.y = -14.25;
  const plants = new T.Group();
  const stalk = new T.ConeGeometry(1, 1, 4).toNonIndexed();
  for (let i = 0; i < 10; i++) {
    const sprig = new T.Mesh(
      stalk,
      new T.MeshLambertMaterial({
        color: pick(["#557d32", "#719635", "#d4e15b", "#fbf7bd"]),
      }),
    );
    sprig.position.set(random() * 8, 1.4, random() * 6);
    sprig.scale.set(0.72, random() * 3 + 1.6, 0.72);
    plants.add(sprig);
  }
  for (let x = -radius; x <= radius; x++)
    for (let z = -radius; z <= radius; z++) {
      const key = x + "_" + z;
      const tile = mesh(
        scene,
        grid,
        new T.MeshLambertMaterial({
          map: texture,
          color: color("#83b756", 0.87 + 0.18 * random()),
        }),
      );
      tile.position.set(x * size, 0, z * size);
      tile.receiveShadow = true;
      tile.userData.key = key;
      const bunch = new T.Group();
      for (let i = 0; i < 4; i++) {
        const tuft = plants.clone();
        tuft.position.set(random() * 82 - 44, 0, random() * 82 - 44);
        tuft.rotation.y = random() * tau;
        bunch.add(tuft);
      }
      const merged = [],
        colors = [];
      bunch.updateMatrixWorld();
      bunch.traverse((o) => {
        if (o.isMesh) {
          merged.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
          for (let i = 0; i < o.geometry.attributes.position.count; i++)
            colors.push(...o.material.color.toArray());
        }
      });
      const geo = mergeGeometries(merged);
      geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      tile.add(new T.Mesh(geo, lambert));
      tiles.set(key, tile);
    }
  const sea = new T.PlaneGeometry(8500, 8500, 170, 170).rotateX(-Math.PI / 2);
  const pos = sea.attributes.position,
    cols = [];
  for (let j = 0; j < pos.count; j++) {
    const x = pos.getX(j),
      z = pos.getZ(j);
    pos.setY(j, random() * 5 - 27);
    const d = Math.max(Math.abs(x), Math.abs(z));
    cols.push(
      ...color("#4dccbf")
        .lerp(color("#207ba2"), T.MathUtils.clamp((d - 500) / 330, 0, 1))
        .multiplyScalar(0.84 + random() * 0.34)
        .toArray(),
    );
  }
  sea.setAttribute("color", new T.Float32BufferAttribute(cols, 3));
  mesh(scene, sea, lambert);
  const waves = new T.InstancedMesh(
    cube,
    new T.MeshBasicMaterial({
      color: 0xe7fff8,
      opacity: 0.48,
      transparent: true,
    }),
    1600,
  );
  for (let j = 0; j < waves.count; j++)
    waves.setMatrixAt(
      j,
      new T.Matrix4()
        .makeScale(5 + random() * 23, 0.2, 1 + random() * 2)
        .setPosition(random() * 3000 - 1500, -24, random() * 3000 - 1500),
    );
  scene.add(waves);
  const sky = mesh(
    scene,
    new T.SphereGeometry(5000, 38, 18),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        "varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying float h;void main(){gl_FragColor=vec4(mix(vec3(.98,.97,.84),vec3(.29,.72,.95),smoothstep(-.07,.22,h)),1.); }",
    }),
  );
  scene.fog = new T.FogExp2("#c6e7e6", 0.00065);
  scene.add(new T.HemisphereLight(0xfffaff, 0xc3dcfa, 1.35));
  const sun = new T.DirectionalLight(0xfff1d0, 2.45);
  sun.position.set(-630, 610, 160);
  scene.add(sun);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -750,
    right: 750,
    top: 750,
    bottom: -750,
    far: 1900,
  });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.65;
  return {
    tiles,
    update(t, camera) {
      sky.position.copy(camera.position);
      waves.position.x = 8 * Math.sin(t * 0.43);
      waves.position.y = Math.sin(t * 0.69) * 0.8;
    },
  };
}
