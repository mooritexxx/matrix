import { Box3, Matrix3, Matrix4, Raycaster, Triangle, Vector3 } from "three";
import { radius, size } from "./config.js";
import { physics } from "./physics.js";

const { height, eyeHeight: eye, stepHeight: step, gravity } = physics;
const halfWidth = physics.width / 2,
  skin = 0.002;
const slopeLimit = Math.cos((physics.maxSlope * Math.PI) / 180);
const limit = (radius + 0.5) * size - 2;
const clamp = (value) => Math.max(-limit, Math.min(limit, value));

// Cache only a small patch of the actual rendered triangles. A mesh can
// contain an entire building, including its interior, stairs and railings.
const matrix = new Matrix4(),
  box = new Box3();
const tri = new Triangle(),
  normal = new Vector3();
function collect(mesh, region) {
  const g = mesh.geometry,
    positions = g.attributes.position;
  const faces = [];
  if (!g.boundingBox || mesh.userData.dynamic) g.computeBoundingBox();
  for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
    if (mesh.isInstancedMesh) {
      mesh.getMatrixAt(i, matrix);
      matrix.premultiply(mesh.matrixWorld);
    } else matrix.copy(mesh.matrixWorld);
    if (!box.copy(g.boundingBox).applyMatrix4(matrix).intersectsBox(region))
      continue;
    const count = g.index?.count ?? positions.count;
    for (let k = 0; k + 2 < count; k += 3) {
      tri.a
        .fromBufferAttribute(positions, g.index ? g.index.getX(k) : k)
        .applyMatrix4(matrix);
      tri.b
        .fromBufferAttribute(positions, g.index ? g.index.getX(k + 1) : k + 1)
        .applyMatrix4(matrix);
      tri.c
        .fromBufferAttribute(positions, g.index ? g.index.getX(k + 2) : k + 2)
        .applyMatrix4(matrix);
      const { a, b, c } = tri;
      box.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
      if (!box.intersectsBox(region)) continue;
      tri.getNormal(normal);
      if (!normal.lengthSq()) continue;
      faces.push({
        mesh,
        instance: i,
        vertices: [a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z],
        left: box.min.x,
        right: box.max.x,
        back: box.min.z,
        front: box.max.z,
        bottom: box.min.y,
        top: box.max.y,
        walkable: Math.abs(normal.y) >= slopeLimit,
        nx: normal.x,
        nz: normal.z,
        low: 0,
        high: 0,
      });
    }
  }
  return {
    faces,
    matrix: mesh.matrixWorld.clone(),
    version: positions.version,
    instances: mesh.instanceMatrix?.version,
  };
}

// Clip a triangle to the player's footprint. Its remaining vertical span
// distinguishes tread, wall and ceiling, even on thin or double-sided meshes.
const scratch = [new Float64Array(27), new Float64Array(27)];
function clip(face, x, z, halfWidth) {
  if (
    x + halfWidth < face.left ||
    x - halfWidth > face.right ||
    z + halfWidth < face.back ||
    z - halfWidth > face.front
  )
    return false;
  let input = face.vertices,
    n = 9;
  for (let plane = 0; plane < 4; plane++) {
    const axis = plane < 2 ? 0 : 2,
      sign = plane % 2 ? 1 : -1;
    const edge = (axis === 0 ? x : z) + sign * halfWidth;
    const output = scratch[plane % 2];
    let used = 0,
      prev = n - 3,
      a = (input[prev + axis] - edge) * sign;
    for (let j = 0; j < n; j += 3) {
      const b = (input[j + axis] - edge) * sign;
      if (a > 0 !== b > 0) {
        const t = a / (a - b);
        for (let k = 0; k < 3; k++)
          output[used++] =
            input[prev + k] + (input[j + k] - input[prev + k]) * t;
      }
      if (b <= 0) for (let k = 0; k < 3; k++) output[used++] = input[j + k];
      prev = j;
      a = b;
    }
    if (!used) return false;
    n = used;
    input = output;
  }
  face.low = face.high = input[1];
  for (let j = 4; j < n; j += 3) {
    face.low = Math.min(face.low, input[j]);
    face.high = Math.max(face.high, input[j]);
  }
  return true;
}

export function entrance(center, creation) {
  if (creation?.spawn) {
    const { x, y, z, yaw } = creation.spawn;
    return {
      x: clamp(center.x + x),
      y,
      z: clamp(center.z + z),
      yaw: yaw === undefined ? Math.atan2(x, z) : (yaw * Math.PI) / 180,
    };
  }
  const yaw = ((creation?.angle ?? 45) * Math.PI) / 180;
  const x = Math.sin(yaw),
    z = Math.cos(yaw);
  const distance = (size / 2 - 10) / Math.max(Math.abs(x), Math.abs(z));
  return { yaw, x: center.x + x * distance, z: center.z + z * distance };
}

export function collides(mesh) {
  if (!mesh.isMesh || !mesh.visible) return false;
  return solidSurface(
    mesh.userData.collision,
    mesh.material.wireframe,
    mesh.material.opacity,
  );
}
export function solidSurface(collision, wire, opacity) {
  return (
    collision === "solid" ||
    (collision !== "passable" && !wire && opacity >= physics.solidOpacity)
  );
}

// A spawn can be completely enclosed without touching any nearby faces.
// Look for outward-facing caps of the same solid above and below the torso.
// The underside of a bridge and the floor of a room face the other way.
function insideSolid(groups, p) {
  const torso = p.clone();
  torso.y += height / 2;
  const ray = new Raycaster(new Vector3(p.x, 257, p.z), new Vector3(0, -1, 0));
  for (const group of groups)
    for (const mesh of group.children) {
      if (!collides(mesh)) continue;
      if (
        !mesh.isInstancedMesh &&
        !box
          .copy(mesh.geometry.boundingBox)
          .applyMatrix4(mesh.matrixWorld)
          .containsPoint(torso)
      )
        continue;
      const hits = ray.intersectObject(mesh, false);
      const i = hits.findIndex((h) => h.point.y < torso.y);
      if (i <= 0) continue;
      const above = hits[i - 1],
        below = hits[i];
      if (above.instanceId !== below.instanceId) continue;
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(above.instanceId, matrix);
        matrix.premultiply(mesh.matrixWorld);
      } else matrix.copy(mesh.matrixWorld);
      const normals = new Matrix3().getNormalMatrix(matrix);
      if (
        normal.copy(above.face.normal).applyMatrix3(normals).y > 0 &&
        normal.copy(below.face.normal).applyMatrix3(normals).y < 0
      )
        return { mesh, instance: above.instanceId };
    }
  return false;
}

export class Walker {
  constructor(x, z, y) {
    this.feet = new Vector3(x, y ?? 0, z);
    this.eye = new Vector3(x, (y ?? 0) + eye, z);
    this.explicitHeight = y !== undefined;
    this.speedY = 0;
    this.grounded = false;
    this.spawn = true;
    this.cache = new WeakMap();
    this.region = new Box3();
    this.patches = [];
    this.contacts = [];
  }

  sync(groups) {
    const p = this.feet;
    if (!this.region.containsPoint(p)) {
      this.region.setFromCenterAndSize(p, new Vector3(5, 5, 5));
      this.nearby = this.region
        .clone()
        .expandByVector(new Vector3(1.5, 6, 1.5));
      this.cache = new WeakMap();
    }
    this.patches.length = 0;
    for (const group of groups) {
      group.updateMatrixWorld();
      for (const mesh of group.children) {
        if (!collides(mesh)) continue;
        let patch = this.cache.get(mesh);
        if (
          !patch ||
          !patch.matrix.equals(mesh.matrixWorld) ||
          patch.version !== mesh.geometry.attributes.position.version ||
          patch.instances !== mesh.instanceMatrix?.version
        ) {
          patch = collect(mesh, this.nearby);
          this.cache.set(mesh, patch);
        }
        if (patch.faces.length) this.patches.push(patch.faces);
      }
    }
  }

  // The ground is always at zero. A high bridge stays overhead until
  // reached from a ramp, steps or a jump.
  sample(x, z, reach, footprint = halfWidth) {
    let floor = 0;
    this.floorMesh = null;
    this.contacts.length = 0;
    for (const faces of this.patches)
      for (const f of faces) {
        if (f.bottom > reach + height + 1 || !clip(f, x, z, footprint))
          continue;
        // The bevel of a short step can meet the foot before its top.
        const lip = f.top - f.bottom <= step && f.top <= reach + skin;
        if ((f.walkable || lip) && f.high <= reach + skin && f.high > floor) {
          floor = f.high;
          this.floorMesh = f.mesh;
        }
        this.contacts.push(f);
      }
    return floor;
  }

  obstacle(y) {
    return this.contacts.find(
      (f) => f.high > y + skin && f.low < y + height - skin,
    );
  }

  move(dx, dz, slide = true) {
    const p = this.feet,
      x = clamp(p.x + dx),
      z = clamp(p.z + dz);
    const floor = this.sample(x, z, p.y + (this.grounded ? step : 0));
    const f = this.obstacle(Math.max(floor, p.y));
    if (f) {
      // Preserve the component parallel to the wall, including diagonal walls.
      const length = f.nx * f.nx + f.nz * f.nz;
      if (slide && length > 0.0001) {
        const along = (dx * f.nx + dz * f.nz) / length;
        const sx = dx - along * f.nx,
          sz = dz - along * f.nz;
        if (sx * sx + sz * sz > 1e-9) this.move(sx, sz, false);
      }
      return;
    }
    p.x = x;
    p.z = z;
    if (this.grounded && floor >= p.y - step) p.y = floor;
  }

  update(groups, velocity, dt, jump = false) {
    const p = this.feet;
    this.sync(groups);
    if (this.spawn) {
      // If the entry touches a steep rim or post, prefer clear ground
      // within the first patch rather than starting embedded in a wall.
      const { x, y, z } = p;
      let clear = false;
      search: for (let r = 0; r <= 3; r += 0.5) {
        for (let i = 0; i < (r ? 8 : 1); i++) {
          const a = (i * Math.PI) / 4;
          p.set(clamp(x + Math.sin(a) * r), y, clamp(z - Math.cos(a) * r));
          // An explicit foot height chooses the deck. If unsupported, fall normally.
          if (this.explicitHeight) {
            const floor = this.sample(p.x, p.z, y + step);
            if (floor >= y - step) p.y = floor;
          } else {
            // Prefer a path under a bridge to spawning on its deck.
            p.y = this.sample(p.x, p.z, height - 2 * skin);
            if (this.obstacle(p.y)) p.y = this.sample(p.x, p.z, p.y + step);
          }
          const blocker = this.obstacle(p.y) || insideSolid(groups, p);
          if (!r && blocker)
            this.spawnBlocker = {
              meshId: blocker.mesh.id,
              instance: blocker.instance,
            };
          if (!blocker) {
            clear = true;
            break search;
          }
        }
      }
      if (!clear) p.set(x, y, z);
      this.spawnBlocked = !clear;
      this.eye.y = p.y + eye;
      this.grounded = p.y <= this.sample(p.x, p.z, p.y) + skin;
      this.spawn = false;
    }
    if (jump && this.grounded) {
      this.speedY = physics.jumpSpeed;
      this.grounded = false;
    }
    // Bound each sweep to less than half the footprint so even sprinting
    // at low frame rates cannot skip a thin riser or wall.
    const startY = p.y;
    const duration = Math.min(0.075, Math.max(0, dt));
    const count = Math.max(1, Math.ceil(duration * 120));
    const h = duration / count;
    for (let i = 0; i < count; i++) {
      if (velocity.x || velocity.z) this.move(velocity.x * h, velocity.z * h);
      const floor = this.sample(p.x, p.z, p.y + (this.grounded ? step : 0));
      // A stationary rider should follow a descending floor just as a
      // moving rider follows a step. Larger drops still use free fall.
      if (
        this.grounded &&
        floor < p.y &&
        floor >= p.y - step &&
        !this.obstacle(floor)
      )
        p.y = floor;
      let ceiling = Infinity;
      for (const f of this.contacts)
        if (f.low >= p.y + height - skin) ceiling = Math.min(ceiling, f.low);
      this.speedY = Math.max(-physics.maxFallSpeed, this.speedY - gravity * h);
      const y = p.y + this.speedY * h;
      this.grounded = y <= floor + skin && this.speedY <= 0;
      if (this.grounded) {
        p.y = floor;
        this.speedY = 0;
      } else if (y + height > ceiling) {
        p.y = ceiling - height;
        this.speedY = 0;
      } else p.y = y;
      this.eye.x = p.x;
      this.eye.z = p.z;
      // Carry the eye with the same moving floor once per rendered frame.
      // Only relative motion (stairs, a jump or a landing) needs easing.
      if (
        i === 0 &&
        this.grounded &&
        this.support &&
        this.support === this.floorMesh
      ) {
        const travel = this.support.matrixWorld.elements[13] - this.supportY;
        if (
          Math.abs(travel) <= step + skin &&
          Math.abs(p.y - startY - travel) < skin
        )
          this.eye.y += travel;
      }
      const target = p.y + eye;
      const smooth = target + (this.eye.y - target) * Math.exp(-h * 16);
      this.eye.y = Math.min(
        ceiling - 0.14,
        Math.max(target - 0.5, Math.min(target + 0.5, smooth)),
      );
    }
    this.support = this.grounded ? this.floorMesh : null;
    if (this.support) this.supportY = this.support.matrixWorld.elements[13];
    return this.eye;
  }
}
