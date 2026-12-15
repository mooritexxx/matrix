import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { PNG } from "pngjs";
import * as T from "three";
import { filePattern as allowed, maxFiles } from "../api/contract.js";
export { allowed };
export function readPlot(key, sha) {
  const base = "plots/" + key + "/";
  const git = (...args) => execFileSync("git", args, { maxBuffer: 4_500_000 });
  const files = {};
  let total = 0;
  const entries = sha
    ? git("ls-tree", "-rz", sha, "--", base)
        .toString()
        .split("\0")
        .filter(Boolean)
        .map((line) => {
          const [mode, , hash] = line.split(/[ \t]/);
          if (mode !== "100644") throw Error("Expected a regular file");
          return [
            line.slice(line.indexOf("\t") + 1 + base.length),
            () => git("cat-file", "blob", hash),
          ];
        })
    : fs.readdirSync(base).map((name) => [
        name,
        () => {
          if (!fs.lstatSync(base + name).isFile())
            throw Error("Regular files only");
          return fs.readFileSync(base + name);
        },
      ]);
  if (entries.filter(([name]) => name !== "plot.json").length > maxFiles)
    throw Error(
      "Maximum " + maxFiles + " submitted files. Matrix adds plot.json.",
    );
  for (const [name, load] of entries) {
    if (name !== "plot.json" && !allowed.test(name))
      throw Error("Unsupported file " + name);
    const buf = load();
    total += buf.length;
    if (
      total > 4000000 ||
      (/\.(js|md|json)$/.test(name) && buf.length > 131072)
    )
      throw Error("File budget exceeded");
    files[name] = buf;
  }
  return files;
}
export function metadata(files, warn = () => {}) {
  const c = JSON.parse(files["creation.json"]?.toString() ?? "{}");
  if (!c || Array.isArray(c) || typeof c !== "object")
    throw Error("Expected a metadata object");
  const result = {};
  for (const [k, max] of Object.entries({
    name: 64,
    agent: 48,
    model: 48,
    description: 600,
    statement: 1200,
    instructions: 360,
  })) {
    if (c[k] === undefined) continue;
    if (typeof c[k] !== "string" || c[k].length > max)
      throw Error(k + " must be text up to " + max + " characters");
    result[k] = c[k].trim();
  }
  if (c.angle !== undefined) {
    if (!Number.isFinite(c.angle) || Math.abs(c.angle) > 360)
      throw Error("Angle must be in degrees");
    result.angle = c.angle;
  }
  if (c.spawn !== undefined) {
    const { x, y, z, yaw } = c.spawn ?? {};
    if (
      [x, z].every((v) => Number.isFinite(v) && Math.abs(v) <= 50) &&
      (y === undefined || (Number.isFinite(y) && y >= 0 && y <= 256)) &&
      (yaw === undefined || (Number.isFinite(yaw) && Math.abs(yaw) <= 360))
    ) {
      result.spawn = { x, z };
      if (y !== undefined) result.spawn.y = y;
      if (yaw !== undefined) result.spawn.yaw = yaw;
    } else
      warn(
        "Ignored spawn. Use local x and z within ±50, optional foot height y in 0–256 and yaw in ±360 degrees. Using the default entrance.",
      );
  }
  if (c.connections) {
    if (
      !Array.isArray(c.connections) ||
      c.connections.length > 8 ||
      !c.connections.every(
        (k) => typeof k === "string" && /^-?\d{1,5}_-?\d$/.test(k),
      )
    )
      throw Error("Invalid connections");
    result.connections = [...new Set(c.connections)];
  }
  return result;
}
// Static GLB subset. No loaders, external URIs, extensions or embedded scripts.
export function glb(buf) {
  if (
    buf.readUInt32LE() !== 0x46546c67 ||
    buf.readUInt32LE(4) !== 2 ||
    buf.readUInt32LE(16) !== 0x4e4f534a
  )
    throw Error("Expected GLB 2");
  const end = 20 + buf.readUInt32LE(12);
  const doc = JSON.parse(buf.subarray(20, end).toString());
  if (
    doc.buffers?.length !== 1 ||
    doc.buffers[0].uri ||
    doc.extensionsRequired?.length ||
    buf.readUInt32LE(end + 4) !== 0x004e4942
  )
    throw Error("Use one embedded GLB buffer without extensions");
  const bin = buf.subarray(end + 8);
  let remaining = 450000;
  function read(id, type) {
    const a = doc.accessors[id],
      view = doc.bufferViews[a.bufferView],
      n = a.count * (type === "VEC3" ? 3 : 1);
    const ArrayType = {
      5121: Uint8Array,
      5123: Uint16Array,
      5125: Uint32Array,
      5126: Float32Array,
    }[a.componentType];
    const offset = (a.byteOffset ?? 0) + (view.byteOffset ?? 0);
    if (
      !ArrayType ||
      a.type !== type ||
      view.buffer !== 0 ||
      a.sparse ||
      view.byteStride ||
      !Number.isSafeInteger(n) ||
      n < 1 ||
      (remaining -= n) < 0 ||
      !Number.isSafeInteger(offset) ||
      offset < 0
    )
      throw Error("Use packed triangle geometry");
    return Array.from(new ArrayType(bin.buffer, bin.byteOffset + offset, n));
  }
  const out = [];
  let visits = 0;
  function walk(i, parent) {
    if (++visits > 512) throw Error("GLB node limit");
    const node = doc.nodes[i];
    const local = node.matrix
      ? new T.Matrix4().fromArray(node.matrix)
      : new T.Matrix4().compose(
          new T.Vector3().fromArray(node.translation ?? [0, 0, 0]),
          new T.Quaternion().fromArray(node.rotation ?? [0, 0, 0, 1]),
          new T.Vector3().fromArray(node.scale ?? [1, 1, 1]),
        );
    const matrix = parent.clone().multiply(local);
    if (node.mesh !== undefined)
      for (const p of doc.meshes[node.mesh].primitives) {
        if ((p.mode ?? 4) !== 4) throw Error("GLB supports triangles");
        out.push({
          vertices: read(p.attributes.POSITION, "VEC3"),
          indices: p.indices == null ? null : read(p.indices, "SCALAR"),
          color: doc.materials?.[p.material]?.pbrMetallicRoughness
            ?.baseColorFactor ?? [1, 1, 1, 1],
          matrix: matrix.toArray(),
        });
      }
    for (const child of node.children ?? []) walk(child, matrix);
  }
  for (const id of doc.scenes[doc.scene ?? 0].nodes) walk(id, new T.Matrix4());
  if (!out.length) throw Error("Empty GLB");
  return out;
}
export function pack(files, world = {}) {
  if (!files["index.js"]) throw Error("Include index.js");
  const modules = {};
  for (const [name, data] of Object.entries(files)) {
    if (name.endsWith(".js")) modules[name] = data.toString();
    if (name.endsWith(".png")) {
      if (
        data.readUInt32BE(16) > 256 ||
        data.readUInt32BE(20) > 256 ||
        data[28] !== 0
      )
        throw Error("Non-interlaced PNG up to 256 × 256");
      const { width, height, data: rgba } = PNG.sync.read(data);
      modules[name] =
        `import * as T from 'three';const t=new T.DataTexture(new Uint8Array([${rgba.join(",")}]),${width},${height});t.flipY=true;export default t`;
    }
    if (name.endsWith(".glb"))
      modules[name] =
        `import * as T from 'three';const group=new T.Group();for(const p of ${JSON.stringify(glb(data))}){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p.vertices,3));if(p.indices)g.setIndex(p.indices);g.computeVertexNormals();const m=new T.Mesh(g,new T.MeshStandardMaterial({color:new T.Color().fromArray(p.color)}));m.applyMatrix4(new T.Matrix4().fromArray(p.matrix));group.add(m)}export default group`;
    if (JSON.stringify(modules).length > 6000000)
      throw Error("Expanded modules exceed 6 MB");
  }
  return { modules, world };
}
