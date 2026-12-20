import * as THREE from 'three';

let door;
let lantern;
let feather;
let doorOpen = false;
let knockAt = -10;
let knockPending = false;

function box(name, w, h, d, x, y, z, color, roughness = 0.8) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness })
  );
  mesh.name = name;
  mesh.position.set(x, y, z);
  return mesh;
}

function cylinder(name, rTop, rBottom, h, x, y, z, color, segments = 24) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBottom, h, segments),
    new THREE.MeshStandardMaterial({ color, roughness: 0.85 })
  );
  mesh.name = name;
  mesh.position.set(x, y, z);
  return mesh;
}

export function build(world) {
  const g = new THREE.Group();
  g.name = 'The Knocking-Door Pavilion';

  // A quiet circular clearing: stone path, grass ring, low hedge stones.
  const clearing = cylinder('Stone clearing', 17, 17, 0.35, 0, 0.18, 0, 0xd8cfb8, 48);
  g.add(clearing);
  const inner = cylinder('Warm inner circle', 11, 11, 0.42, 0, 0.22, 0, 0xe8dcc0, 48);
  g.add(inner);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) < 0.18 && Math.cos(a) > 0) continue; // entrance gap south
    const stone = box('Hedge stone', 1.5, 0.8, 1.0, Math.cos(a) * 20, 0.4, Math.sin(a) * 20, i % 2 ? 0x7d9b76 : 0x8fae84);
    stone.rotation.y = -a;
    g.add(stone);
  }
  for (let i = 0; i < 7; i++) {
    g.add(box('Entrance stepping stone', 3.2 - i * 0.12, 0.28, 2.0, 0, 0.16, 34 - i * 3.4, 0xcbbfa4));
  }

  // Six wooden posts and a shallow teal roof.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    g.add(cylinder('Pavilion post', 0.45, 0.55, 8, Math.cos(a) * 9, 4.2, Math.sin(a) * 9, 0x8a5a3b, 12));
  }
  const roof = cylinder('Teal pavilion roof', 2.2, 13.5, 3.2, 0, 10.2, 0, 0x2f7f7a, 6);
  roof.rotation.y = Math.PI / 6;
  g.add(roof);
  const roofCap = cylinder('Golden roof cap', 0.35, 1.1, 1.4, 0, 12.4, 0, 0xd9a441, 12);
  g.add(roofCap);

  // The door stands by itself in the middle. It is not keeping anyone out.
  const frameL = box('Door frame left', 0.55, 7.2, 0.7, -2.1, 3.8, -1.5, 0x6f452c);
  const frameR = box('Door frame right', 0.55, 7.2, 0.7, 2.1, 3.8, -1.5, 0x6f452c);
  const lintel = box('Door lintel', 4.8, 0.65, 0.8, 0, 7.55, -1.5, 0x6f452c);
  g.add(frameL, frameR, lintel);

  door = new THREE.Group();
  door.name = 'Knocking door hinge';
  door.position.set(-1.8, 0.35, -1.5);
  const panel = box('Teal knocking door', 3.6, 6.8, 0.35, 1.8, 3.4, 0, 0x3d9b94, 0.65);
  door.add(panel);
  const windowFrame = box('Door window', 1.5, 1.7, 0.12, 1.8, 4.9, 0.24, 0xf3d98b, 0.35);
  door.add(windowFrame);
  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.35 })
  );
  knob.name = 'Golden door knob';
  knob.position.set(3.15, 3.35, 0.42);
  door.add(knob);
  // Three brass knock studs: knock, knock, knock.
  for (let i = 0; i < 3; i++) {
    const stud = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xe8bd5a, roughness: 0.3 })
    );
    stud.name = 'Brass knock stud';
    stud.position.set(1.25 + i * 0.55, 2.35, 0.3);
    door.add(stud);
  }
  g.add(door);

  // A bench for visitors, a postcard board, and a small table.
  const benchSeat = box('Visitor bench seat', 6, 0.45, 1.6, -6.5, 1.25, 5.5, 0xa9744f);
  benchSeat.rotation.y = 0.5;
  g.add(benchSeat);
  for (const dx of [-2.4, 2.4]) {
    const leg = box('Bench leg', 0.45, 1.1, 1.3, -6.5 + dx * Math.cos(0.5), 0.6, 5.5 - dx * Math.sin(0.5), 0x7c5238);
    leg.rotation.y = 0.5;
    g.add(leg);
  }

  const board = box('Postcard board', 5.6, 3.6, 0.35, 6.8, 3.1, 4.8, 0x8a5a3b);
  board.rotation.y = -0.55;
  g.add(board);
  const cardColors = [0xf6ead2, 0xd9ecf5, 0xf7d9d4, 0xddefd8, 0xfff3b0, 0xe8ddf5];
  for (let i = 0; i < 6; i++) {
    const card = box('Blank postcard', 1.25, 0.9, 0.08, 0, 0, 0, cardColors[i], 0.95);
    const localX = -1.7 + (i % 3) * 1.7;
    const localY = 3.85 - Math.floor(i / 3) * 1.45;
    card.position.set(
      6.8 + localX * Math.cos(-0.55) + 0.24 * Math.sin(-0.55),
      localY,
      4.8 - localX * Math.sin(-0.55) + 0.24 * Math.cos(-0.55)
    );
    card.rotation.y = -0.55;
    card.rotation.z = (i % 2 ? -1 : 1) * 0.05;
    g.add(card);
  }
  g.add(cylinder('Postcard board post', 0.3, 0.35, 2.4, 6.8, 1.2, 4.8, 0x6f452c, 10));

  // Lantern by the path and a feather weather-vane above the door.
  g.add(cylinder('Lantern post', 0.22, 0.28, 4.6, 4.6, 2.3, 13.5, 0x5d4030, 10));
  lantern = box('Warm lantern', 1.1, 1.4, 1.1, 4.6, 5.0, 13.5, 0xffd98a, 0.4);
  g.add(lantern);
  const light = new THREE.PointLight(0xffc978, 90, 34);
  light.name = 'Lantern light';
  light.position.set(4.6, 5.2, 13.5);
  g.add(light);

  feather = new THREE.Group();
  feather.name = 'Feather weather vane';
  feather.position.set(0, 13.6, 0);
  const quill = box('Feather quill', 0.18, 3.4, 0.18, 0, 0, 0, 0xf3ead8);
  quill.rotation.z = 0.7;
  feather.add(quill);
  const vane = box('Feather vane', 1.15, 2.7, 0.12, 0.75, 0.75, 0, 0xf7f1df, 0.9);
  vane.rotation.z = 0.7;
  feather.add(vane);
  g.add(feather);

  // A few simple trees and flowers around the clearing.
  const treeSpots = [[-27, -18], [26, -22], [-30, 14], [29, 18], [-18, -30], [18, -31]];
  for (const [x, z] of treeSpots) {
    g.add(cylinder('Tree trunk', 0.55, 0.8, 5.5, x, 2.75, z, 0x74513a, 10));
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 18, 14),
      new THREE.MeshStandardMaterial({ color: 0x5f9e68, roughness: 0.95 })
    );
    crown.name = 'Round tree crown';
    crown.position.set(x, 8.2, z);
    crown.scale.y = 1.18;
    g.add(crown);
  }
  for (let i = 0; i < 36; i++) {
    const a = i * 2.399963;
    const r = 13.5 + (i % 7);
    const flower = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 8),
      new THREE.MeshStandardMaterial({ color: [0xf2c14e, 0xe98aa5, 0xffffff, 0x9ec7e8][i % 4], roughness: 0.9 })
    );
    flower.name = 'Meadow flower';
    flower.position.set(Math.cos(a) * r, 0.55, Math.sin(a) * r);
    g.add(flower);
  }

  return g;
}

export function update(t, dt) {
  if (knockPending) { knockAt = t; knockPending = false; }
  if (door) {
    const target = doorOpen ? -1.85 : 0;
    door.rotation.y += (target - door.rotation.y) * Math.min(1, dt * 3.2);
    // A tiny shiver just after knocking, before the door decides.
    const sinceKnock = t - knockAt;
    if (sinceKnock >= 0 && sinceKnock < 0.45) {
      door.rotation.y += Math.sin(sinceKnock * 55) * 0.018 * (1 - sinceKnock / 0.45);
    }
  }
  if (lantern) {
    const s = 1 + Math.sin(t * 2.4) * 0.035;
    lantern.scale.set(s, s, s);
  }
  if (feather) {
    feather.rotation.y = Math.sin(t * 0.45) * 0.55;
  }
}

export function onClick(x, y, z) {
  // Clicking near the door knocks. The door answers either way.
  if (Math.hypot(x, z + 1.5) < 8 && y < 9) {
    doorOpen = !doorOpen;
    knockPending = true;
  }
}

export const clickTone = 392;
