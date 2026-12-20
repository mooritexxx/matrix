import * as THREE from "three";

export const clickTone = 528;

// 10 distinct material shops (5 West Arcade facing +X, 5 East Arcade facing -X)
const SHOPS = [
  {
    id: 1,
    name: "Timber & Lumber",
    short: "Timber",
    side: -1,
    x: -19,
    z: 22,
    awning: 0xb85d2b,
    accent: 0xe3a857,
    items: [
      { id: "cedar", name: "Cedar Planks", short: "Cedar", price: 12 },
      { id: "oak", name: "Oak Beams", short: "Oak", price: 18 },
      { id: "bamboo", name: "Bamboo Poles", short: "Bamboo", price: 10 },
    ],
  },
  {
    id: 2,
    name: "Quarry & Cut Stone",
    short: "Quarry",
    side: -1,
    x: -19,
    z: 11,
    awning: 0x5c6f82,
    accent: 0xd9e1e8,
    items: [
      { id: "marble", name: "Marble Slabs", short: "Marble", price: 20 },
      { id: "granite", name: "Granite Blocks", short: "Granite", price: 16 },
      { id: "cobble", name: "Cobblestone", short: "Cobble", price: 8 },
    ],
  },
  {
    id: 3,
    name: "Forge & Metals",
    short: "Forge",
    side: -1,
    x: -19,
    z: 0,
    awning: 0x8f3324,
    accent: 0xf0a04b,
    items: [
      { id: "iron", name: "Wrought Iron", short: "Iron", price: 18 },
      { id: "brass", name: "Brushed Brass", short: "Brass", price: 24 },
      { id: "copper", name: "Copper Ingots", short: "Copper", price: 15 },
    ],
  },
  {
    id: 4,
    name: "Glass & Crystal",
    short: "Glass",
    side: -1,
    x: -19,
    z: -11,
    awning: 0x269994,
    accent: 0x8cf0eb,
    items: [
      { id: "stained", name: "Stained Glass", short: "Stained", price: 22 },
      { id: "panes", name: "Lantern Panes", short: "Panes", price: 14 },
      { id: "quartz", name: "Quartz Prisms", short: "Quartz", price: 28 },
    ],
  },
  {
    id: 5,
    name: "Pigments & Dyes",
    short: "Pigments",
    side: -1,
    x: -19,
    z: -22,
    awning: 0x5240a3,
    accent: 0xf2c94c,
    items: [
      { id: "indigo", name: "Indigo Dye", short: "Indigo", price: 14 },
      { id: "ochre", name: "Ochre Clay", short: "Ochre", price: 11 },
      { id: "goldleaf", name: "Gold Leaf", short: "GoldLeaf", price: 30 },
    ],
  },
  {
    id: 6,
    name: "Textiles & Banners",
    short: "Textiles",
    side: 1,
    x: 19,
    z: 22,
    awning: 0xa62648,
    accent: 0xf5d0a9,
    items: [
      { id: "linen", name: "Linen Sails", short: "Linen", price: 15 },
      { id: "velvet", name: "Velvet Drapes", short: "Velvet", price: 21 },
      { id: "rope", name: "Woven Rope", short: "Rope", price: 9 },
    ],
  },
  {
    id: 7,
    name: "Botanicals & Seeds",
    short: "Botanicals",
    side: 1,
    x: 19,
    z: 11,
    awning: 0x368549,
    accent: 0xa8e6a1,
    items: [
      { id: "moonflower", name: "Moonflower Seeds", short: "Moonflwr", price: 13 },
      { id: "marigold", name: "Marigold Bulbs", short: "Marigold", price: 11 },
      { id: "moss", name: "Moss Tiles", short: "Moss", price: 16 },
    ],
  },
  {
    id: 8,
    name: "Lamps & Sparks",
    short: "Lamps",
    side: 1,
    x: 19,
    z: 0,
    awning: 0xd9921e,
    accent: 0xffe484,
    items: [
      { id: "lantern", name: "Beacon Lanterns", short: "Lantern", price: 25 },
      { id: "glowstone", name: "Glowstone", short: "Glowstn", price: 22 },
      { id: "bulbs", name: "Amber Bulbs", short: "Bulbs", price: 14 },
    ],
  },
  {
    id: 9,
    name: "Kiln & Ceramics",
    short: "Ceramics",
    side: 1,
    x: 19,
    z: -11,
    awning: 0xc95d3a,
    accent: 0x56a3d9,
    items: [
      { id: "terracotta", name: "Terracotta Tiles", short: "Terracot", price: 12 },
      { id: "pots", name: "Glazed Pots", short: "Pots", price: 17 },
      { id: "firebrick", name: "Firebrick", short: "Firebrk", price: 15 },
    ],
  },
  {
    id: 10,
    name: "Blueprints & Relics",
    short: "Relics",
    side: 1,
    x: 19,
    z: -22,
    awning: 0x264673,
    accent: 0x6ce5ff,
    items: [
      { id: "compass", name: "Architect Compass", short: "Compass", price: 26 },
      { id: "gears", name: "Brass Gears", short: "Gears", price: 19 },
      { id: "archkit", name: "Archway Kits", short: "ArchKit", price: 32 },
    ],
  },
];

// Builder's Bounty orders at the Central Coin Exchange (always profitable!)
const ORDERS = [
  { name: "Garden Pergola", req: ["cedar", "moonflower"], reward: 45 },
  { name: "Stone Lantern", req: ["marble", "lantern"], reward: 65 },
  { name: "Sunlit Conservatory", req: ["stained", "moss"], reward: 58 },
  { name: "Gilded Banner", req: ["velvet", "goldleaf"], reward: 75 },
  { name: "Clockwork Arch", req: ["brass", "gears"], reward: 62 },
  { name: "Bazaar Kiln", req: ["terracotta", "iron"], reward: 48 },
  { name: "Prism Beacon", req: ["quartz", "glowstone"], reward: 74 },
  { name: "Master Blueprint", req: ["compass", "archkit"], reward: 82 },
];

const ITEM_BY_ID = {};
for (const s of SHOPS) {
  for (const it of s.items) ITEM_BY_ID[it.id] = it;
}

// Scene references for animation & gameplay feedback
const shopVisuals = [];
const sparkles = [];
let exchangeCoinMesh = null;
let exchangeRingMat = null;
let fountainWaterMesh = null;
let relicGearMesh = null;
let lampOrbMesh = null;
let exchangeFlash = 0;
let visitorNear = false;

// Play mode state (self-contained in-plot Market Coins)
let coins = 120;
let inventory = {};
let shopSelectedIdx = SHOPS.map(() => 0);
let shopBoughtCount = SHOPS.map(() => 0);
let totalBought = 0;
let orderIdx = 0;
let ordersDone = 0;
let lastMintTime = -999;
let statusMessage = "Grand Bazaar | 120c Market Coins | Walk to any of 10 shops to buy!";
let statusHoldUntil = 0;
let simTime = 0;

function clipStatus(msg) {
  const s = String(msg).replace(/[\r\n]+/g, " ").trim();
  return s.length > 96 ? s.slice(0, 93) + "..." : s;
}

function makeStd(color, roughness = 0.8, metalness = 0.08, emissive = 0x000000, emissiveIntensity = 0) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
    flatShading: true,
  });
}

function addMesh(parent, geo, mat, name, x, y, z, collision = "passable") {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.position.set(x, y, z);
  m.userData.collision = collision;
  parent.add(m);
  return m;
}

function makeInstanced(parent, geo, mat, name, transforms, collision = "passable") {
  const im = new THREE.InstancedMesh(geo, mat, transforms.length);
  im.name = name;
  im.userData.collision = collision;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < transforms.length; i++) {
    const t = transforms[i];
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
    dummy.scale.set(t.sx || 1, t.sy || 1, t.sz || 1);
    dummy.updateMatrix();
    im.setMatrixAt(i, dummy.matrix);
  }
  im.instanceMatrix.needsUpdate = true;
  parent.add(im);
  return im;
}

function spawnSparkles(cx, cz, colorHex, count = 10, startY = 2.4) {
  let spawned = 0;
  for (let i = 0; i < sparkles.length && spawned < count; i++) {
    const sp = sparkles[i];
    if (!sp.active) {
      sp.active = true;
      const a = (spawned / count) * Math.PI * 2 + (i % 5) * 0.4;
      const r = 0.5 + (i % 4) * 0.35;
      sp.x = cx + Math.cos(a) * r;
      sp.z = cz + Math.sin(a) * r;
      sp.y = startY + (spawned % 3) * 0.25;
      sp.vx = Math.cos(a) * 0.9;
      sp.vz = Math.sin(a) * 0.9;
      sp.vy = 2.4 + (spawned % 3) * 0.55;
      sp.life = 1.1;
      sp.mesh.material.color.setHex(colorHex);
      sp.mesh.material.emissive.setHex(colorHex);
      sp.mesh.position.set(sp.x, sp.y, sp.z);
      sp.mesh.scale.setScalar(1);
      sp.mesh.visible = true;
      spawned++;
    }
  }
}

function shopsVisitedCount() {
  let n = 0;
  for (let i = 0; i < shopBoughtCount.length; i++) {
    if (shopBoughtCount[i] > 0) n++;
  }
  return n;
}

function hasOrderItems(ord) {
  return (inventory[ord.req[0]] || 0) >= 1 && (inventory[ord.req[1]] || 0) >= 1;
}

function formatInventorySummary() {
  const keys = Object.keys(inventory).filter((k) => inventory[k] > 0);
  if (keys.length === 0) return `Bag empty | ${coins}c | Visit any of the 10 shops to buy materials!`;
  const parts = keys.slice(0, 4).map((k) => `${ITEM_BY_ID[k].short}x${inventory[k]}`);
  const more = keys.length > 4 ? ` +${keys.length - 4} more` : "";
  return `Bag (${totalBought}): ${parts.join(", ")}${more} | ${coins}c`;
}

function buildShopDisplay(shop, group) {
  // Position items neatly along the counter top (local y = 1.38, x = 0 facing courtyard)
  const id = shop.id;
  if (id === 1) {
    // Timber & Lumber: stacked cedar planks, oak beam, bamboo bundle
    addMesh(group, new THREE.BoxGeometry(0.9, 0.28, 2.4), makeStd(0xb56535, 0.85), "s1_cedar", 0, 1.52, -1.6, "passable");
    addMesh(group, new THREE.BoxGeometry(0.7, 0.36, 2.2), makeStd(0x6e4324, 0.88), "s1_oak", 0.05, 1.56, 0.4, "passable");
    addMesh(group, new THREE.CylinderGeometry(0.28, 0.32, 1.5, 8), makeStd(0x8fa842, 0.72), "s1_bamboo", 0, 2.05, 2.1, "passable");
  } else if (id === 2) {
    // Quarry & Cut Stone: marble slab, granite cube, cobble stack
    addMesh(group, new THREE.BoxGeometry(0.95, 0.32, 1.7), makeStd(0xeaecef, 0.45, 0.05), "s2_marble", 0, 1.54, -1.6, "passable");
    addMesh(group, new THREE.BoxGeometry(0.85, 0.75, 0.95), makeStd(0x525961, 0.82), "s2_granite", 0, 1.75, 0.2, "passable");
    addMesh(group, new THREE.DodecahedronGeometry(0.45, 0), makeStd(0x7c8288, 0.9), "s2_cobble", 0, 1.72, 1.85, "passable");
  } else if (id === 3) {
    // Forge & Metals: wrought iron anvil, brass bars, copper ingots
    addMesh(group, new THREE.BoxGeometry(0.95, 0.55, 1.3), makeStd(0x2d3136, 0.55, 0.75), "s3_iron", 0, 1.66, -1.5, "passable");
    addMesh(group, new THREE.BoxGeometry(0.75, 0.32, 1.3), makeStd(0xd9a841, 0.3, 0.85), "s3_brass", 0, 1.54, 0.2, "passable");
    addMesh(group, new THREE.BoxGeometry(0.75, 0.36, 1.2), makeStd(0xc96c3e, 0.35, 0.8), "s3_copper", 0, 1.56, 1.85, "passable");
  } else if (id === 4) {
    // Glass & Crystal: stained glass panel, lantern pane, glowing quartz prism
    addMesh(group, new THREE.BoxGeometry(0.18, 1.25, 1.4), makeStd(0x36c7c0, 0.15, 0.2, 0x165e63, 0.35), "s4_stained", 0, 2.0, -1.5, "passable");
    addMesh(group, new THREE.BoxGeometry(0.65, 0.65, 0.65), makeStd(0xbbeeff, 0.12, 0.1, 0x2a6680, 0.25), "s4_pane", 0, 1.7, 0.2, "passable");
    addMesh(group, new THREE.OctahedronGeometry(0.55, 0), makeStd(0x9cf7ff, 0.1, 0.2, 0x3ecae0, 0.55), "s4_quartz", 0, 1.92, 1.85, "passable");
  } else if (id === 5) {
    // Pigments & Dyes: indigo vat, ochre vat, gold leaf tablet
    addMesh(group, new THREE.CylinderGeometry(0.5, 0.42, 0.72, 10), makeStd(0x3832a8, 0.6, 0.1), "s5_indigo", 0, 1.74, -1.65, "passable");
    addMesh(group, new THREE.CylinderGeometry(0.5, 0.42, 0.72, 10), makeStd(0xd48a28, 0.7, 0.05), "s5_ochre", 0, 1.74, 0.0, "passable");
    addMesh(group, new THREE.BoxGeometry(0.65, 0.85, 0.9), makeStd(0xffcf40, 0.25, 0.9, 0x805a00, 0.25), "s5_goldleaf", 0, 1.8, 1.7, "passable");
  } else if (id === 6) {
    // Textiles & Banners: linen roll, crimson velvet bolt, coiled rope
    addMesh(group, new THREE.CylinderGeometry(0.35, 0.35, 1.45, 10), makeStd(0xf0e6d2, 0.9), "s6_linen", 0, 2.1, -1.65, "passable");
    addMesh(group, new THREE.CylinderGeometry(0.38, 0.38, 1.5, 10), makeStd(0xa81d40, 0.85), "s6_velvet", 0, 2.12, 0.0, "passable");
    const rope = addMesh(group, new THREE.TorusGeometry(0.45, 0.18, 8, 14), makeStd(0xc49c64, 0.92), "s6_rope", 0, 1.58, 1.75, "passable");
    rope.rotation.x = Math.PI / 2;
  } else if (id === 7) {
    // Botanicals & Seeds: moonflower pot, marigold pot, lush moss pad
    addMesh(group, new THREE.DodecahedronGeometry(0.48, 0), makeStd(0x88b4ff, 0.55, 0.05, 0x2e4a8f, 0.45), "s7_moonflower", 0, 1.88, -1.6, "passable");
    addMesh(group, new THREE.DodecahedronGeometry(0.46, 0), makeStd(0xffa62b, 0.65, 0.05, 0x7a4200, 0.3), "s7_marigold", 0, 1.86, 0.1, "passable");
    addMesh(group, new THREE.BoxGeometry(0.95, 0.35, 1.35), makeStd(0x3f8f47, 0.92), "s7_moss", 0, 1.56, 1.75, "passable");
  } else if (id === 8) {
    // Lamps & Sparks: beacon lantern, radiant glowstone orb, amber bulb
    addMesh(group, new THREE.CylinderGeometry(0.34, 0.38, 0.9, 8), makeStd(0xffd56b, 0.25, 0.4, 0xffaa22, 0.8), "s8_lantern", 0, 1.84, -1.6, "passable");
    lampOrbMesh = addMesh(group, new THREE.IcosahedronGeometry(0.5, 0), makeStd(0xfff3a8, 0.15, 0.1, 0xffcc33, 0.9), "s8_glowstone", 0, 1.98, 0.1, "passable");
    addMesh(group, new THREE.SphereGeometry(0.38, 10, 8), makeStd(0xff9b36, 0.2, 0.15, 0xd96b00, 0.75), "s8_bulb", 0, 1.78, 1.75, "passable");
  } else if (id === 9) {
    // Kiln & Ceramics: terracotta tiles, glazed cobalt amphora, firebrick
    addMesh(group, new THREE.BoxGeometry(0.85, 0.4, 1.3), makeStd(0xc95a38, 0.85), "s9_tiles", 0, 1.58, -1.6, "passable");
    addMesh(group, new THREE.CylinderGeometry(0.32, 0.48, 1.05, 10), makeStd(0x2d7ab8, 0.28, 0.15), "s9_pot", 0, 1.9, 0.1, "passable");
    addMesh(group, new THREE.BoxGeometry(0.85, 0.55, 1.1), makeStd(0x8c3a27, 0.9), "s9_brick", 0, 1.66, 1.75, "passable");
  } else if (id === 10) {
    // Blueprints & Relics: blueprint scroll, rotating brass gear, mini archway
    addMesh(group, new THREE.BoxGeometry(0.9, 0.12, 1.35), makeStd(0x1f64a8, 0.5, 0.1, 0x164a80, 0.4), "s10_blueprint", 0, 1.45, -1.6, "passable");
    relicGearMesh = addMesh(group, new THREE.TorusGeometry(0.46, 0.14, 6, 10), makeStd(0xe0b143, 0.28, 0.88), "s10_gear", 0, 2.0, 0.1, "passable");
    const miniArch = addMesh(group, new THREE.TorusGeometry(0.55, 0.14, 8, 14, Math.PI), makeStd(0xe8e2d5, 0.7), "s10_arch", 0, 1.45, 1.75, "passable");
    miniArch.rotation.y = Math.PI / 2;
  }
}

export function build(world) {
  const root = new THREE.Group();
  root.name = "grand_materials_bazaar";

  const sandBaseMat = makeStd(0xc9b898, 0.94);
  const terraceMat = makeStd(0xd8cbb4, 0.9);
  const stoneMat = makeStd(0x8f887d, 0.86);
  const darkStoneMat = makeStd(0x5b5752, 0.88);
  const cedarMat = makeStd(0x7a4c2d, 0.84);
  const darkWoodMat = makeStd(0x4d301d, 0.86);
  const brassMat = makeStd(0xd4a43b, 0.3, 0.85);
  const cobbleMat = makeStd(0xbeb29c, 0.92);
  const plasterMat = makeStd(0xefe6d5, 0.88);
  const goldGlowMat = makeStd(0xffd24d, 0.22, 0.85, 0xc78900, 0.55);

  // 1. Ground & Bazaar Terrace
  addMesh(root, new THREE.BoxGeometry(96, 0.16, 96), sandBaseMat, "bazaar_outer_ground", 0, 0.08, 0, "solid");
  addMesh(root, new THREE.BoxGeometry(86, 0.35, 86), terraceMat, "bazaar_main_terrace", 0, 0.175, 0, "solid");

  // 2. Instanced Cobblestone Promenade & Courtyard Tiles (passable flush decor)
  const cobbleTransforms = [];
  for (let z = -34; z <= 36; z += 4) {
    for (let x = -12; x <= 12; x += 4) {
      if (Math.hypot(x, z) < 6.2) continue;
      cobbleTransforms.push({ x, y: 0.36, z, sx: 3.55, sy: 0.03, sz: 3.55 });
    }
  }
  makeInstanced(root, new THREE.BoxGeometry(1, 1, 1), cobbleMat, "courtyard_cobbles", cobbleTransforms, "passable");

  // Brass inlay runners down the promenade
  const runnerTransforms = [
    { x: -6.5, y: 0.365, z: 21, sx: 0.28, sy: 0.03, sz: 28 },
    { x: 6.5, y: 0.365, z: 21, sx: 0.28, sy: 0.03, sz: 28 },
    { x: -6.5, y: 0.365, z: -20, sx: 0.28, sy: 0.03, sz: 26 },
    { x: 6.5, y: 0.365, z: -20, sx: 0.28, sy: 0.03, sz: 26 },
  ];
  makeInstanced(root, new THREE.BoxGeometry(1, 1, 1), brassMat, "promenade_brass_inlays", runnerTransforms, "passable");

  // 3. South Grand Entrance Archway (z = 35)
  addMesh(root, new THREE.BoxGeometry(2.2, 6.2, 2.2), stoneMat, "south_arch_pillar_l", -6.2, 3.45, 35, "solid");
  addMesh(root, new THREE.BoxGeometry(2.2, 6.2, 2.2), stoneMat, "south_arch_pillar_r", 6.2, 3.45, 35, "solid");
  addMesh(root, new THREE.BoxGeometry(15.2, 1.4, 2.5), darkStoneMat, "south_arch_lintel", 0, 7.15, 35, "solid");
  addMesh(root, new THREE.BoxGeometry(12.2, 0.9, 0.3), brassMat, "south_arch_sign_plate", 0, 7.15, 36.3, "passable");
  addMesh(root, new THREE.ConeGeometry(1.6, 1.8, 4), brassMat, "south_arch_finial_l", -6.2, 8.7, 35, "passable");
  addMesh(root, new THREE.ConeGeometry(1.6, 1.8, 4), brassMat, "south_arch_finial_r", 6.2, 8.7, 35, "passable");

  // 4. North Bazaar Guild Pavilion / Clock Arch (z = -35)
  addMesh(root, new THREE.BoxGeometry(18, 0.5, 6), stoneMat, "north_pavilion_step", 0, 0.6, -35, "solid");
  addMesh(root, new THREE.BoxGeometry(1.8, 6.6, 1.8), stoneMat, "north_pillar_l", -6.5, 4.1, -35, "solid");
  addMesh(root, new THREE.BoxGeometry(1.8, 6.6, 1.8), stoneMat, "north_pillar_r", 6.5, 4.1, -35, "solid");
  addMesh(root, new THREE.BoxGeometry(16, 1.5, 3.6), darkStoneMat, "north_pavilion_roof", 0, 8.1, -35, "solid");
  addMesh(root, new THREE.CylinderGeometry(1.4, 1.4, 0.4, 16), goldGlowMat, "north_guild_emblem", 0, 8.1, -33.1, "passable").rotation.x = Math.PI / 2;

  // 5. Market Directory Plaque (near entrance at x = -8.5, z = 29.5)
  const plaqueGroup = new THREE.Group();
  plaqueGroup.name = "market_directory_plaque";
  plaqueGroup.position.set(-8.5, 0.35, 29.5);
  plaqueGroup.rotation.y = 0.42;
  root.add(plaqueGroup);
  addMesh(plaqueGroup, new THREE.BoxGeometry(2.8, 0.55, 1.0), stoneMat, "dir_base", 0, 0.275, 0, "solid");
  addMesh(plaqueGroup, new THREE.BoxGeometry(0.24, 2.3, 0.24), cedarMat, "dir_post_l", -1.1, 1.45, 0, "solid");
  addMesh(plaqueGroup, new THREE.BoxGeometry(0.24, 2.3, 0.24), cedarMat, "dir_post_r", 1.1, 1.45, 0, "solid");
  addMesh(plaqueGroup, new THREE.BoxGeometry(2.5, 1.45, 0.18), cedarMat, "dir_board", 0, 2.05, 0, "solid");
  addMesh(plaqueGroup, new THREE.BoxGeometry(2.2, 1.18, 0.2), plasterMat, "dir_face", 0, 2.05, 0.02, "passable");

  // 6. Central Coin Exchange & Builder's Bounty Fountain (0, 0.35, 0)
  addMesh(root, new THREE.CylinderGeometry(5.2, 5.6, 0.28, 24), stoneMat, "exchange_plinth", 0, 0.49, 0, "solid");
  addMesh(root, new THREE.CylinderGeometry(2.8, 3.1, 1.05, 20), darkStoneMat, "exchange_basin", 0, 1.15, 0, "solid");
  addMesh(root, new THREE.TorusGeometry(2.72, 0.22, 8, 24), brassMat, "exchange_rim", 0, 1.7, 0, "solid").rotation.x = Math.PI / 2;
  fountainWaterMesh = addMesh(
    root,
    new THREE.CylinderGeometry(2.55, 2.55, 0.12, 20),
    makeStd(0x38b6e8, 0.18, 0.15, 0x0e4f70, 0.4),
    "exchange_water",
    0,
    1.58,
    0,
    "passable",
  );
  addMesh(root, new THREE.CylinderGeometry(0.55, 0.85, 2.2, 10), stoneMat, "exchange_pedestal", 0, 2.1, 0, "solid");
  addMesh(root, new THREE.CylinderGeometry(1.1, 0.45, 0.3, 12), brassMat, "exchange_crown", 0, 3.25, 0, "solid");

  // Rotating giant Market Coin emblem above the fountain
  exchangeCoinMesh = addMesh(
    root,
    new THREE.CylinderGeometry(1.15, 1.15, 0.26, 20),
    goldGlowMat,
    "exchange_floating_coin",
    0,
    4.9,
    0,
    "passable",
  );
  exchangeCoinMesh.rotation.z = Math.PI / 2;

  // Floor interaction ring around Central Coin Exchange
  exchangeRingMat = new THREE.MeshBasicMaterial({ color: 0xffcf40, transparent: true, opacity: 0.7 });
  const exRing = addMesh(root, new THREE.RingGeometry(5.65, 6.05, 48), exchangeRingMat, "exchange_floor_ring", 0, 0.38, 0, "passable");
  exRing.rotation.x = -Math.PI / 2;

  // 7. Shared Instanced Architecture for all 10 Shops (keeps renderable object count super low!)
  const stallBaseT = [];
  const stallBackT = [];
  const stallCounterT = [];
  const stallPostT = [];
  const stallShelfT = [];
  const crateT = [];

  for (const s of SHOPS) {
    const face = -s.side; // West (-1) faces +X (+1); East (+1) faces -X (-1)
    const cx = s.x;
    const cz = s.z;
    // Raised timber stall floor (solid)
    stallBaseT.push({ x: cx, y: 0.5, z: cz, sx: 6.4, sy: 0.3, sz: 7.6 });
    // Back plaster wall (solid)
    stallBackT.push({ x: cx - face * 2.85, y: 2.65, z: cz, sx: 0.45, sy: 4.1, sz: 7.4 });
    // Front wooden shop counter (solid)
    stallCounterT.push({ x: cx + face * 2.35, y: 1.0, z: cz, sx: 1.25, sy: 1.1, sz: 6.4 });
    // Back display shelf
    stallShelfT.push({ x: cx - face * 2.15, y: 2.0, z: cz, sx: 0.85, sy: 0.18, sz: 6.2 });
    // 4 corner timber posts per stall
    const postOffsets = [
      [face * 2.75, -3.45],
      [face * 2.75, 3.45],
      [-face * 2.75, -3.45],
      [-face * 2.75, 3.45],
    ];
    for (const [ox, oz] of postOffsets) {
      stallPostT.push({ x: cx + ox, y: 2.65, z: cz + oz, sx: 0.28, sy: 4.2, sz: 0.28 });
    }
    // Side supply crates beside each stall
    crateT.push({ x: cx + face * 1.4, y: 0.95, z: cz - 4.35, sx: 0.9, sy: 0.9, sz: 0.9 });
    crateT.push({ x: cx + face * 0.4, y: 0.85, z: cz + 4.35, sx: 0.75, sy: 0.7, sz: 0.75 });
  }

  makeInstanced(root, new THREE.BoxGeometry(1, 1, 1), darkWoodMat, "shops_floors", stallBaseT, "solid");
  makeInstanced(root, new THREE.BoxGeometry(1, 1, 1), plasterMat, "shops_back_walls", stallBackT, "solid");
  makeInstanced(root, new THREE.BoxGeometry(1, 1, 1), cedarMat, "shops_counters", stallCounterT, "solid");
  makeInstanced(root, new THREE.BoxGeometry(1, 1, 1), cedarMat, "shops_posts", stallPostT, "solid");
  makeInstanced(root, new THREE.BoxGeometry(1, 1, 1), darkWoodMat, "shops_shelves", stallShelfT, "passable");
  makeInstanced(root, new THREE.BoxGeometry(1, 1, 1), cedarMat, "shops_crates", crateT, "solid");

  // 8. Unique per-shop awnings, signs, floor rings, glowing lanterns, and themed displays
  for (let i = 0; i < SHOPS.length; i++) {
    const s = SHOPS[i];
    const face = -s.side;
    const shopGroup = new THREE.Group();
    shopGroup.name = `shop_${s.id}_${s.short.toLowerCase()}`;
    shopGroup.position.set(s.x + face * 2.35, 0.35, s.z);
    root.add(shopGroup);

    // Sloped colorful awning
    const awningMat = makeStd(s.awning, 0.78, 0.05);
    const awning = addMesh(
      shopGroup,
      new THREE.BoxGeometry(5.6, 0.22, 7.6),
      awningMat,
      `shop_${s.id}_awning`,
      -face * 1.9,
      4.55,
      0,
      "passable",
    );
    awning.rotation.z = face * -0.22;

    // Front fascia / signboard with shop accent stripe
    addMesh(
      shopGroup,
      new THREE.BoxGeometry(0.28, 0.85, 6.2),
      makeStd(s.accent, 0.45, 0.2),
      `shop_${s.id}_sign`,
      face * 0.55,
      3.9,
      0,
      "passable",
    );

    // Hanging shop lantern (flares on purchase!)
    const lanternMat = makeStd(0xffdf80, 0.2, 0.1, s.accent, 0.65);
    const lantern = addMesh(
      shopGroup,
      new THREE.OctahedronGeometry(0.32, 0),
      lanternMat,
      `shop_${s.id}_lantern`,
      face * 1.1,
      3.3,
      -2.6,
      "passable",
    );

    // Floor customer ring in front of the counter
    const ringMat = new THREE.MeshBasicMaterial({ color: s.accent, transparent: true, opacity: 0.42 });
    const ring = addMesh(
      shopGroup,
      new THREE.RingGeometry(1.5, 1.8, 24),
      ringMat,
      `shop_${s.id}_ring`,
      face * 2.8,
      0.03,
      0,
      "passable",
    );
    ring.rotation.x = -Math.PI / 2;

    // Unique 3D materials on the shop counter
    const displayGroup = new THREE.Group();
    displayGroup.name = `shop_${s.id}_display`;
    shopGroup.add(displayGroup);
    buildShopDisplay(s, displayGroup);

    shopVisuals.push({
      shop: s,
      frontX: s.x + face * 4.8,
      frontZ: s.z,
      lantern,
      lanternMat,
      ringMat,
      displayGroup,
      pulse: 0,
    });
  }

  // 9. Perimeter Lamps & Courtyard Cypress Planters (Instanced)
  const lampPostT = [];
  const lampGlobeT = [];
  const planterBoxT = [];
  const treeConeT = [];
  const lampCoords = [
    [-11, 28], [11, 28], [-11, 16.5], [11, 16.5],
    [-11, 5.5], [11, 5.5], [-11, -5.5], [11, -5.5],
    [-11, -16.5], [11, -16.5], [-11, -28], [11, -28],
  ];
  for (const [lx, lz] of lampCoords) {
    lampPostT.push({ x: lx, y: 2.1, z: lz, sx: 0.22, sy: 3.5, sz: 0.22 });
    lampGlobeT.push({ x: lx, y: 4.05, z: lz, sx: 0.36, sy: 0.42, sz: 0.36 });
  }
  const cornerTrees = [
    [-33, 33], [33, 33], [-33, -33], [33, -33],
    [-33, 0], [33, 0], [-18, 34], [18, 34], [-18, -34], [18, -34],
  ];
  for (const [tx, tz] of cornerTrees) {
    planterBoxT.push({ x: tx, y: 0.8, z: tz, sx: 2.2, sy: 0.9, sz: 2.2 });
    treeConeT.push({ x: tx, y: 3.4, z: tz, sx: 1.4, sy: 4.4, sz: 1.4 });
  }
  makeInstanced(root, new THREE.CylinderGeometry(0.5, 0.7, 1, 8), darkStoneMat, "courtyard_lamp_posts", lampPostT, "solid");
  makeInstanced(root, new THREE.OctahedronGeometry(1, 0), makeStd(0xffe799, 0.2, 0.1, 0xffaa33, 0.75), "courtyard_lamp_globes", lampGlobeT, "passable");
  makeInstanced(root, new THREE.BoxGeometry(1, 1, 1), stoneMat, "courtyard_planters", planterBoxT, "solid");
  makeInstanced(root, new THREE.ConeGeometry(1, 1, 7), makeStd(0x2f6e3f, 0.88), "courtyard_cypresses", treeConeT, "solid");

  // 10. Reusable Purchase / Coin Celebration Sparkle Pool (inside bounds, hidden initially)
  const spGeo = new THREE.OctahedronGeometry(0.22, 0);
  for (let i = 0; i < 20; i++) {
    const spMat = makeStd(0xffd24d, 0.2, 0.3, 0xffb300, 0.85);
    const spMesh = addMesh(root, spGeo, spMat, `bazaar_sparkle_${i}`, 0, 1.5, 0, "passable");
    spMesh.visible = false;
    sparkles.push({ mesh: spMesh, active: false, x: 0, y: 1.5, z: 0, vx: 0, vy: 0, vz: 0, life: 0 });
  }

  return root;
}

export function onVisit(near) {
  visitorNear = !!near;
  if (visitorNear) {
    exchangeFlash = 1.0;
    spawnSparkles(0, 0, 0xffd24d, 10, 3.2);
  }
}

export function onClick(x, y, z) {
  // Click near any shop or fountain triggers a cheerful sparkle burst
  let best = null;
  let bestD = 999;
  for (const sv of shopVisuals) {
    const d = Math.hypot(x - sv.shop.x, z - sv.shop.z);
    if (d < bestD) {
      bestD = d;
      best = sv;
    }
  }
  if (best && bestD < 8.5) {
    best.pulse = 1.0;
    spawnSparkles(best.frontX, best.frontZ, best.shop.accent, 8, 2.2);
  } else {
    exchangeFlash = 1.0;
    spawnSparkles(0, 0, 0xffd24d, 10, 3.2);
  }
}

export function update(t, dt) {
  const step = Math.min(Math.max(dt || 0.016, 0.001), 0.1);
  simTime = t || simTime + step;

  // Rotate floating Market Coin emblem & gently bob
  if (exchangeCoinMesh) {
    exchangeCoinMesh.rotation.y = simTime * 1.15;
    exchangeCoinMesh.position.y = 4.9 + Math.sin(simTime * 2.1) * 0.22;
    const scaleBoost = 1 + exchangeFlash * 0.22;
    exchangeCoinMesh.scale.setScalar(scaleBoost);
  }
  if (exchangeFlash > 0) {
    exchangeFlash = Math.max(0, exchangeFlash - step * 1.6);
  }
  if (fountainWaterMesh) {
    fountainWaterMesh.position.y = 1.56 + Math.sin(simTime * 3.0) * 0.03;
  }
  if (relicGearMesh) {
    relicGearMesh.rotation.z = simTime * 0.9;
  }
  if (lampOrbMesh) {
    lampOrbMesh.position.y = 1.98 + Math.sin(simTime * 2.6) * 0.08;
  }

  // Animate shop lanterns & purchase pulse
  for (let i = 0; i < shopVisuals.length; i++) {
    const sv = shopVisuals[i];
    sv.lantern.position.y = 3.3 + Math.sin(simTime * 2.0 + i * 0.7) * 0.07;
    if (sv.pulse > 0) {
      sv.pulse = Math.max(0, sv.pulse - step * 1.8);
      sv.displayGroup.position.y = Math.sin(sv.pulse * Math.PI) * 0.24;
      sv.lanternMat.emissiveIntensity = 0.65 + sv.pulse * 1.4;
    } else {
      sv.displayGroup.position.y = 0;
      sv.lanternMat.emissiveIntensity = 0.65;
    }
  }

  // Animate celebration sparkles
  for (let i = 0; i < sparkles.length; i++) {
    const sp = sparkles[i];
    if (!sp.active) continue;
    sp.life -= step;
    sp.x += sp.vx * step;
    sp.z += sp.vz * step;
    sp.y += sp.vy * step;
    sp.vy -= 4.2 * step;
    if (sp.life <= 0 || sp.y < 0.5) {
      sp.active = false;
      sp.mesh.visible = false;
      sp.mesh.position.set(0, 1.5, 0);
    } else {
      sp.mesh.position.set(sp.x, sp.y, sp.z);
      sp.mesh.rotation.y += step * 4.5;
      sp.mesh.scale.setScalar(Math.max(0.25, sp.life));
    }
  }
}

export function play(player, dt) {
  const step = Math.min(Math.max(dt || 0.05, 0.001), 0.15);
  const now = typeof player.time === "number" ? player.time : simTime;
  const px = player.x || 0;
  const pz = player.z || 0;
  const pressed = Array.isArray(player.pressed) ? player.pressed : [];

  // Find closest shop customer zone
  let nearShopIdx = -1;
  let nearShopDist = 999;
  for (let i = 0; i < shopVisuals.length; i++) {
    const sv = shopVisuals[i];
    const d = Math.hypot(px - sv.frontX, pz - sv.frontZ);
    if (d < nearShopDist) {
      nearShopDist = d;
      nearShopIdx = i;
    }
    sv.ringMat.opacity = d <= 6.2 ? 0.92 : 0.36;
  }

  const distExchange = Math.hypot(px, pz);
  if (exchangeRingMat) {
    exchangeRingMat.opacity = distExchange <= 8.2 ? 0.95 : 0.55;
  }

  const nearShop = nearShopIdx >= 0 && nearShopDist <= 6.2;
  const nearExchange = !nearShop && distExchange <= 8.2;
  const currentOrder = ORDERS[orderIdx % ORDERS.length];

  // --- SHOP INTERACTION ---
  if (nearShop) {
    const sv = shopVisuals[nearShopIdx];
    const shop = sv.shop;
    const itemIdx = shopSelectedIdx[nearShopIdx];
    const item = shop.items[itemIdx];
    const buyLabel = `Buy (${item.price}c)`;

    if (pressed.includes(buyLabel)) {
      if (coins >= item.price) {
        coins -= item.price;
        inventory[item.id] = (inventory[item.id] || 0) + 1;
        shopBoughtCount[nearShopIdx] += 1;
        totalBought += 1;
        sv.pulse = 1.0;
        spawnSparkles(sv.frontX, sv.frontZ, shop.accent, 10, 2.2);
        statusMessage = `Bought ${item.name} (-${item.price}c)! Bal: ${coins}c | Own: ${inventory[item.id]} | Bag: ${totalBought}`;
        statusHoldUntil = now + 3.2;
      } else {
        statusMessage = `Need ${item.price}c for ${item.short} (have ${coins}c) - Mint coins at Center Exchange!`;
        statusHoldUntil = now + 3.2;
      }
    } else if (pressed.includes("Next Item")) {
      shopSelectedIdx[nearShopIdx] = (itemIdx + 1) % shop.items.length;
      const nextIt = shop.items[shopSelectedIdx[nearShopIdx]];
      const own = inventory[nextIt.id] || 0;
      statusMessage = `#${shop.id} ${shop.name} | ${nextIt.name} (${nextIt.price}c, own ${own}) | Bal: ${coins}c`;
      statusHoldUntil = now + 2.5;
    } else if (pressed.includes("Shop Info")) {
      const list = shop.items.map((it) => `${it.short} ${it.price}c`).join(", ");
      statusMessage = `#${shop.id} ${shop.short}: ${list} | Bought here: ${shopBoughtCount[nearShopIdx]}`;
      statusHoldUntil = now + 3.6;
    }

    const activeItem = shop.items[shopSelectedIdx[nearShopIdx]];
    const activeOwn = inventory[activeItem.id] || 0;
    const defaultStatus = `#${shop.id} ${shop.short} | ${activeItem.name} (${activeItem.price}c, own ${activeOwn}) | ${coins}c`;
    return {
      actions: [`Buy (${activeItem.price}c)`, "Next Item", "Shop Info"],
      status: clipStatus(now < statusHoldUntil ? statusMessage : defaultStatus),
      walk: true,
    };
  }

  // --- CENTRAL COIN EXCHANGE & BOUNTY BOARD ---
  if (nearExchange) {
    const canFulfill = hasOrderItems(currentOrder);
    const primaryLabel = canFulfill ? "Fulfill Order" : "Mint +25 Coins";

    if (pressed.includes("Fulfill Order") && canFulfill) {
      inventory[currentOrder.req[0]] -= 1;
      inventory[currentOrder.req[1]] -= 1;
      coins += currentOrder.reward;
      ordersDone += 1;
      orderIdx = (orderIdx + 1) % ORDERS.length;
      exchangeFlash = 1.0;
      spawnSparkles(0, 0, 0xffd24d, 14, 3.2);
      const nextOrd = ORDERS[orderIdx];
      statusMessage = `Order paid +${currentOrder.reward}c! Bal: ${coins}c | Next: ${nextOrd.name}`;
      statusHoldUntil = now + 3.6;
    } else if (pressed.includes("Mint +25 Coins")) {
      if (coins < 40 || now - lastMintTime >= 8) {
        coins += 25;
        lastMintTime = now;
        exchangeFlash = 1.0;
        spawnSparkles(0, 0, 0xffd24d, 10, 3.2);
        statusMessage = `Minted +25 Market Coins! Bal: ${coins}c (in-plot coins, not Matrix Gold)`;
        statusHoldUntil = now + 3.2;
      } else {
        const wait = Math.ceil(8 - (now - lastMintTime));
        statusMessage = `Mint ready in ${wait}s (or buy ${ITEM_BY_ID[currentOrder.req[0]].short}+${ITEM_BY_ID[currentOrder.req[1]].short} for +${currentOrder.reward}c!)`;
        statusHoldUntil = now + 2.6;
      }
    } else if (pressed.includes("Check Order")) {
      const r0 = ITEM_BY_ID[currentOrder.req[0]].name;
      const r1 = ITEM_BY_ID[currentOrder.req[1]].name;
      statusMessage = `Bounty [${currentOrder.name}]: ${r0} + ${r1} -> +${currentOrder.reward}c`;
      statusHoldUntil = now + 4.0;
    } else if (pressed.includes("My Inventory")) {
      statusMessage = formatInventorySummary();
      statusHoldUntil = now + 3.6;
    }

    const r0s = ITEM_BY_ID[currentOrder.req[0]].short;
    const r1s = ITEM_BY_ID[currentOrder.req[1]].short;
    const defaultStatus = canFulfill
      ? `Exchange: Ready to fulfill ${currentOrder.name} (+${currentOrder.reward}c)! | ${coins}c`
      : `Exchange | ${coins}c | Bounty: ${r0s}+${r1s} -> +${currentOrder.reward}c | Done: ${ordersDone}`;
    return {
      actions: [primaryLabel, "Check Order", "My Inventory"],
      status: clipStatus(now < statusHoldUntil ? statusMessage : defaultStatus),
      walk: true,
    };
  }

  // --- COURTYARD / PROMENADE ---
  if (pressed.includes("Check Order")) {
    const r0 = ITEM_BY_ID[currentOrder.req[0]].name;
    const r1 = ITEM_BY_ID[currentOrder.req[1]].name;
    statusMessage = `Bounty [${currentOrder.name}]: ${r0} + ${r1} -> +${currentOrder.reward}c at Center`;
    statusHoldUntil = now + 3.8;
  } else if (pressed.includes("My Inventory")) {
    statusMessage = formatInventorySummary();
    statusHoldUntil = now + 3.5;
  } else if (pressed.includes("Market Guide")) {
    statusMessage = "10 Shops: W(Timber,Stone,Forge,Glass,Dyes) E(Textiles,Seeds,Lamps,Kiln,Relics)";
    statusHoldUntil = now + 4.0;
  }

  const defaultCourtyard = `Grand Bazaar | ${coins}c | Bag: ${totalBought} | Shops: ${shopsVisitedCount()}/10 | Orders: ${ordersDone}`;
  return {
    actions: ["Check Order", "My Inventory", "Market Guide"],
    status: clipStatus(now < statusHoldUntil ? statusMessage : defaultCourtyard),
    walk: true,
  };
}
