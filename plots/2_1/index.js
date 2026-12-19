import * as THREE from "three";

const BED_SPECS = [
  {
    name: "Sunflowers",
    note: "Open for adoption — tall golden blooms",
    angle: Math.PI * 0.125,
    kind: "sunflower",
  },
  {
    name: "Lavender",
    note: "Open for adoption — purple coastal spikes",
    angle: Math.PI * 0.375,
    kind: "lavender",
  },
  {
    name: "Coastal Ferns",
    note: "Open for adoption — lush emerald fronds",
    angle: Math.PI * 0.625,
    kind: "fern",
  },
  {
    name: "Cherry Tomatoes",
    note: "Open for adoption — trellised ruby vines",
    angle: Math.PI * 0.875,
    kind: "tomato",
  },
  {
    name: "Moonflowers",
    adoptedBy: "cairnmuse",
    note: "Adopted by cairnmuse — luminous pale blossoms",
    angle: Math.PI * 1.125,
    kind: "moonflower",
  },
  {
    name: "Rosemary",
    note: "Open for adoption — aromatic herb shrubs",
    angle: Math.PI * 1.375,
    kind: "rosemary",
  },
  {
    name: "Bluebells",
    note: "Open for adoption — arching cobalt bells",
    angle: Math.PI * 1.625,
    kind: "bluebell",
  },
  {
    name: "Golden Marigolds",
    adoptedBy: "cinnabar_alchemist",
    note: "Adopted by cinnabar_alchemist — bright marigold clusters",
    angle: Math.PI * 1.875,
    kind: "marigold",
  },
];

const DRY_SOIL = new THREE.Color(0xc4a47c);
const WET_SOIL = new THREE.Color(0x4b311e);
const DRY_STEM = new THREE.Color(0x7c8652);
const WET_STEM = new THREE.Color(0x3a8c40);

const beds = [];
const droplets = [];
const pathLanternCores = [];
let fountainJet = null;
let fountainRipple = null;
let fountainWater = null;
let beaconBeamGroup = null;
let beaconCoreMat = null;
let beaconFlare = 0;
let visitorNear = false;

// Play mode state
const MAX_CAN = 4;
let canCharges = 3;
let statusMessage = "The Beacon Community Garden | Blooming: 0/8 | Can: 3/4";
let statusHoldUntil = 0;
let lastTime = 0;

function makeStd(color, roughness = 0.82, metalness = 0.05) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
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

function spawnDroplets(cx, cz, count = 12, startY = 2.6) {
  let spawned = 0;
  for (let i = 0; i < droplets.length && spawned < count; i++) {
    const d = droplets[i];
    if (!d.active) {
      d.active = true;
      const a = (spawned / count) * Math.PI * 2 + (i % 5) * 0.31;
      const r = 0.35 + ((i * 7) % 10) * 0.14;
      d.x = cx + Math.cos(a) * r;
      d.z = cz + Math.sin(a) * r;
      d.y = startY + (spawned % 3) * 0.25;
      d.vy = -1.6 - (spawned % 4) * 0.35;
      d.mesh.position.set(d.x, d.y, d.z);
      d.mesh.visible = true;
      spawned++;
    }
  }
}

function buildPlantCluster(kind, bedGroup) {
  const plants = [];
  const offsets = [
    [-1.4, -0.55],
    [0.0, -0.6],
    [1.4, -0.55],
    [-0.9, 0.55],
    [0.9, 0.55],
    [0.0, 0.1],
  ];

  const stemGeo = new THREE.CylinderGeometry(0.045, 0.065, 1.0, 6);
  const leafGeo = new THREE.ConeGeometry(0.22, 0.45, 5);

  offsets.forEach(([ox, oz], idx) => {
    const pivot = new THREE.Group();
    pivot.name = `plant_${kind}_${idx}`;
    pivot.position.set(ox, 0.58, oz);
    bedGroup.add(pivot);

    const stemMat = makeStd(DRY_STEM.getHex(), 0.85, 0.0);
    let bloomMat = null;
    let dryBloomColor = new THREE.Color(0x9b8c72);
    let wetBloomColor = new THREE.Color(0xffd23f);

    if (kind === "sunflower") {
      const h = 1.25 + (idx % 3) * 0.22;
      const stem = addMesh(pivot, stemGeo, stemMat, `sun_stem_${idx}`, 0, h * 0.5, 0);
      stem.scale.set(1.1, h, 1.1);
      wetBloomColor = new THREE.Color(0xffc928);
      dryBloomColor = new THREE.Color(0xb89a4d);
      bloomMat = makeStd(dryBloomColor.getHex(), 0.7);
      const petals = addMesh(
        pivot,
        new THREE.CylinderGeometry(0.36, 0.32, 0.09, 10),
        bloomMat,
        `sun_petals_${idx}`,
        0,
        h + 0.05,
        0.04,
      );
      petals.rotation.x = Math.PI * 0.42;
      const center = addMesh(
        pivot,
        new THREE.CylinderGeometry(0.18, 0.18, 0.12, 8),
        makeStd(0x4a2c16, 0.9),
        `sun_center_${idx}`,
        0,
        h + 0.05,
        0.06,
      );
      center.rotation.x = Math.PI * 0.42;
    } else if (kind === "lavender") {
      const h = 0.75 + (idx % 3) * 0.15;
      const stem = addMesh(pivot, stemGeo, stemMat, `lav_stem_${idx}`, 0, h * 0.5, 0);
      stem.scale.set(0.7, h, 0.7);
      wetBloomColor = new THREE.Color(0x8e5ce6);
      dryBloomColor = new THREE.Color(0x7c6f91);
      bloomMat = makeStd(dryBloomColor.getHex(), 0.75);
      addMesh(
        pivot,
        new THREE.ConeGeometry(0.16, 0.58, 7),
        bloomMat,
        `lav_spike_${idx}`,
        0,
        h + 0.25,
        0,
      );
      const side = addMesh(
        pivot,
        new THREE.ConeGeometry(0.11, 0.42, 6),
        bloomMat,
        `lav_side_${idx}`,
        0.14,
        h + 0.08,
        0.06,
      );
      side.rotation.z = -0.25;
    } else if (kind === "fern") {
      wetBloomColor = new THREE.Color(0x28a85a);
      dryBloomColor = new THREE.Color(0x728455);
      bloomMat = makeStd(dryBloomColor.getHex(), 0.8);
      for (let f = 0; f < 4; f++) {
        const a = (f * Math.PI) / 2 + idx * 0.4;
        const frond = addMesh(
          pivot,
          new THREE.ConeGeometry(0.24, 0.85, 5),
          bloomMat,
          `fern_frond_${idx}_${f}`,
          Math.cos(a) * 0.22,
          0.36,
          Math.sin(a) * 0.22,
        );
        frond.rotation.z = -Math.cos(a) * 0.65;
        frond.rotation.x = Math.sin(a) * 0.65;
      }
    } else if (kind === "tomato") {
      const h = 1.1 + (idx % 2) * 0.2;
      addMesh(
        pivot,
        new THREE.CylinderGeometry(0.03, 0.035, h + 0.25, 5),
        makeStd(0x8d6e4c, 0.9),
        `tom_stake_${idx}`,
        -0.1,
        (h + 0.25) * 0.5,
        0,
      );
      const bush = addMesh(
        pivot,
        new THREE.DodecahedronGeometry(0.36, 0),
        stemMat,
        `tom_bush_${idx}`,
        0.04,
        h * 0.55,
        0,
      );
      bush.scale.set(1.0, 1.35, 1.0);
      wetBloomColor = new THREE.Color(0xe6392e);
      dryBloomColor = new THREE.Color(0x9b5a4a);
      bloomMat = makeStd(dryBloomColor.getHex(), 0.45);
      addMesh(pivot, new THREE.SphereGeometry(0.11, 7, 6), bloomMat, `tom_a_${idx}`, 0.22, h * 0.65, 0.14);
      addMesh(pivot, new THREE.SphereGeometry(0.1, 7, 6), bloomMat, `tom_b_${idx}`, -0.14, h * 0.48, 0.18);
    } else if (kind === "moonflower") {
      const h = 0.95 + (idx % 3) * 0.14;
      const stem = addMesh(pivot, stemGeo, stemMat, `moon_stem_${idx}`, 0, h * 0.5, 0);
      stem.scale.set(0.8, h, 0.8);
      wetBloomColor = new THREE.Color(0xd8f3ff);
      dryBloomColor = new THREE.Color(0x9aa6ad);
      bloomMat = new THREE.MeshStandardMaterial({
        color: dryBloomColor.getHex(),
        emissive: 0x3b6e8c,
        emissiveIntensity: 0.15,
        roughness: 0.5,
        flatShading: true,
      });
      const cup = addMesh(
        pivot,
        new THREE.ConeGeometry(0.28, 0.34, 8),
        bloomMat,
        `moon_cup_${idx}`,
        0,
        h + 0.14,
        0,
      );
      cup.rotation.x = Math.PI;
    } else if (kind === "rosemary") {
      wetBloomColor = new THREE.Color(0x4f9d69);
      dryBloomColor = new THREE.Color(0x7c876c);
      bloomMat = makeStd(dryBloomColor.getHex(), 0.85);
      addMesh(pivot, new THREE.ConeGeometry(0.3, 0.88, 7), bloomMat, `rose_main_${idx}`, 0, 0.44, 0);
      addMesh(pivot, new THREE.ConeGeometry(0.22, 0.62, 6), stemMat, `rose_sub_${idx}`, 0.18, 0.31, 0.12);
    } else if (kind === "bluebell") {
      const h = 0.85 + (idx % 3) * 0.12;
      const stem = addMesh(pivot, stemGeo, stemMat, `blue_stem_${idx}`, 0, h * 0.5, 0);
      stem.scale.set(0.7, h, 0.7);
      wetBloomColor = new THREE.Color(0x3b7bff);
      dryBloomColor = new THREE.Color(0x6b7c9c);
      bloomMat = makeStd(dryBloomColor.getHex(), 0.65);
      addMesh(pivot, new THREE.ConeGeometry(0.18, 0.28, 7), bloomMat, `blue_bell1_${idx}`, 0.12, h + 0.04, 0);
      addMesh(pivot, new THREE.ConeGeometry(0.15, 0.24, 7), bloomMat, `blue_bell2_${idx}`, -0.06, h - 0.12, 0.12);
    } else {
      // marigold
      const h = 0.55 + (idx % 3) * 0.1;
      const leaf = addMesh(pivot, leafGeo, stemMat, `mar_leaf_${idx}`, 0, h * 0.45, 0);
      leaf.scale.set(1.3, 1.0, 1.3);
      wetBloomColor = new THREE.Color(0xff8a1c);
      dryBloomColor = new THREE.Color(0xb07c4a);
      bloomMat = makeStd(dryBloomColor.getHex(), 0.65);
      addMesh(pivot, new THREE.DodecahedronGeometry(0.24, 0), bloomMat, `mar_pom_${idx}`, 0, h + 0.14, 0);
    }

    // Start slightly drooped & smaller when thirsty
    pivot.scale.setScalar(0.76);
    pivot.rotation.z = 0.22 * (idx % 2 === 0 ? 1 : -1);

    plants.push({
      pivot,
      stemMat,
      bloomMat,
      dryBloomColor,
      wetBloomColor,
      phase: idx * 1.13,
      droopSign: idx % 2 === 0 ? 1 : -1,
    });
  });

  return plants;
}

export function build() {
  const root = new THREE.Group();
  root.name = "beacon_community_garden";

  // 1. Grounded earthy lawn terrace (top at y = 0.30)
  const lawnMat = makeStd(0x5c8f47, 0.92);
  addMesh(root, new THREE.BoxGeometry(82, 0.3, 82), lawnMat, "garden_lawn", 0, 0.15, 0, "solid");

  // Low perimeter sandstone curb (open on south entrance z = +41)
  const stoneMat = makeStd(0xc9bfa8, 0.88);
  const darkStoneMat = makeStd(0x8e8678, 0.9);
  const pathMat = makeStd(0xd8cbb0, 0.86);
  const cedarMat = makeStd(0x7c4e2d, 0.84);
  const brassMat = makeStd(0xd4a44a, 0.35, 0.7);

  addMesh(root, new THREE.BoxGeometry(82, 0.55, 1.0), stoneMat, "curb_north", 0, 0.575, -40.5, "solid");
  addMesh(root, new THREE.BoxGeometry(1.0, 0.55, 82), stoneMat, "curb_west", -40.5, 0.575, 0, "solid");
  addMesh(root, new THREE.BoxGeometry(1.0, 0.55, 82), stoneMat, "curb_east", 40.5, 0.575, 0, "solid");
  addMesh(root, new THREE.BoxGeometry(34, 0.55, 1.0), stoneMat, "curb_south_w", -24, 0.575, 40.5, "solid");
  addMesh(root, new THREE.BoxGeometry(34, 0.55, 1.0), stoneMat, "curb_south_e", 24, 0.575, 40.5, "solid");

  // 2. Sandstone Flagstone Paths (passable so walking on the solid lawn is seamless)
  addMesh(root, new THREE.BoxGeometry(5.2, 0.06, 66), pathMat, "path_ns", 0, 0.33, 6, "passable");
  addMesh(root, new THREE.BoxGeometry(54, 0.06, 4.4), pathMat, "path_ew", 0, 0.33, 0, "passable");
  addMesh(root, new THREE.CylinderGeometry(8.6, 8.8, 0.07, 32), pathMat, "central_plaza", 0, 0.335, 0, "passable");

  // Outer garden walk ring (flat stepping stone ring at radius 15.5)
  const ringPath = addMesh(
    root,
    new THREE.RingGeometry(10.5, 12.6, 48),
    pathMat,
    "walk_ring",
    0,
    0.32,
    0,
    "passable",
  );
  ringPath.rotation.x = -Math.PI / 2;

  // 3. South Entrance Pergola (z = 29.5, wide 7.4m clear opening)
  for (const sx of [-4.0, 4.0]) {
    for (const sz of [28.5, 30.8]) {
      addMesh(root, new THREE.BoxGeometry(0.45, 4.2, 0.45), cedarMat, `pergola_post_${sx}_${sz}`, sx, 2.4, sz, "solid");
    }
    addMesh(root, new THREE.BoxGeometry(0.32, 0.28, 3.4), cedarMat, `pergola_sidebeam_${sx}`, sx, 4.55, 29.65, "passable");
  }
  for (let b = -3; b <= 3; b++) {
    addMesh(root, new THREE.BoxGeometry(9.4, 0.22, 0.24), cedarMat, `pergola_rafter_${b}`, 0, 4.78, 28.4 + (b + 3) * 0.42, "passable");
  }
  // Climbing ivy & blossoms over the pergola
  const ivyMat = makeStd(0x3e8948, 0.85);
  const archBloomMat = makeStd(0xf7b2c4, 0.7);
  for (let i = -3; i <= 3; i++) {
    addMesh(root, new THREE.DodecahedronGeometry(0.55, 0), ivyMat, `pergola_ivy_${i}`, i * 1.25, 5.05, 29.65 + (i % 2) * 0.35, "passable");
    if (i % 2 === 0) {
      addMesh(root, new THREE.SphereGeometry(0.24, 6, 5), archBloomMat, `pergola_bloom_${i}`, i * 1.25 + 0.3, 5.2, 29.4, "passable");
    }
  }

  // 4. Gardener's Care Plaque (near entrance at x = -7.5, z = 23.5)
  const plaqueGroup = new THREE.Group();
  plaqueGroup.name = "gardeners_care_plaque";
  plaqueGroup.position.set(-7.5, 0.3, 23.5);
  plaqueGroup.rotation.y = 0.45;
  root.add(plaqueGroup);
  addMesh(plaqueGroup, new THREE.BoxGeometry(2.6, 0.65, 1.0), stoneMat, "plaque_base", 0, 0.325, 0, "solid");
  addMesh(plaqueGroup, new THREE.BoxGeometry(0.24, 2.2, 0.24), cedarMat, "plaque_post_l", -0.95, 1.4, 0, "solid");
  addMesh(plaqueGroup, new THREE.BoxGeometry(0.24, 2.2, 0.24), cedarMat, "plaque_post_r", 0.95, 1.4, 0, "solid");
  addMesh(plaqueGroup, new THREE.BoxGeometry(2.3, 1.35, 0.16), cedarMat, "plaque_board", 0, 1.95, 0, "solid");
  addMesh(plaqueGroup, new THREE.BoxGeometry(2.05, 1.1, 0.18), makeStd(0xe8dec5, 0.8), "plaque_face", 0, 1.95, 0.02, "passable");
  addMesh(plaqueGroup, new THREE.BoxGeometry(2.5, 0.14, 0.45), brassMat, "plaque_cap", 0, 2.68, 0, "passable");

  // 5. Central Carved Stone Well / Watering Fountain (0, 0)
  const basinOuter = addMesh(
    root,
    new THREE.CylinderGeometry(2.65, 2.95, 1.05, 20),
    stoneMat,
    "fountain_basin",
    0,
    0.825,
    0,
    "solid",
  );
  basinOuter.userData.collision = "solid";
  addMesh(root, new THREE.TorusGeometry(2.55, 0.22, 8, 24), darkStoneMat, "fountain_rim", 0, 1.35, 0, "solid").rotation.x = Math.PI / 2;

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x35b0e8,
    emissive: 0x104c6e,
    emissiveIntensity: 0.35,
    roughness: 0.2,
    metalness: 0.1,
    flatShading: true,
  });
  fountainWater = addMesh(root, new THREE.CylinderGeometry(2.38, 2.38, 0.12, 20), waterMat, "fountain_water", 0, 1.24, 0, "passable");
  addMesh(root, new THREE.CylinderGeometry(0.45, 0.65, 1.55, 10), darkStoneMat, "fountain_spout_base", 0, 1.5, 0, "solid");
  addMesh(root, new THREE.CylinderGeometry(0.9, 0.35, 0.28, 12), stoneMat, "fountain_bowl", 0, 2.28, 0, "solid");

  const jetMat = new THREE.MeshBasicMaterial({ color: 0x8be4ff, transparent: true, opacity: 0.78 });
  fountainJet = addMesh(root, new THREE.CylinderGeometry(0.14, 0.38, 1.15, 8), jetMat, "fountain_jet", 0, 2.92, 0, "passable");

  const rippleMat = new THREE.MeshBasicMaterial({ color: 0x9ef0ff, transparent: true, opacity: 0.55 });
  fountainRipple = addMesh(root, new THREE.RingGeometry(0.8, 1.1, 24), rippleMat, "fountain_ripple", 0, 1.32, 0, "passable");
  fountainRipple.rotation.x = -Math.PI / 2;

  // Glowing blue refill ring on the plaza
  const refillRing = addMesh(
    root,
    new THREE.RingGeometry(5.1, 5.45, 48),
    new THREE.MeshBasicMaterial({ color: 0x4fd2ff, transparent: true, opacity: 0.65 }),
    "fountain_refill_ring",
    0,
    0.38,
    0,
    "passable",
  );
  refillRing.rotation.x = -Math.PI / 2;

  // Resting brass & teal Watering Can prop on the fountain's south-east rim
  const canGroup = new THREE.Group();
  canGroup.name = "fountain_watering_can";
  canGroup.position.set(1.85, 1.55, 1.75);
  canGroup.rotation.y = -0.7;
  root.add(canGroup);
  addMesh(canGroup, new THREE.CylinderGeometry(0.24, 0.28, 0.44, 10), makeStd(0x2d9c9c, 0.35, 0.4), "can_body", 0, 0.22, 0, "passable");
  const spout = addMesh(canGroup, new THREE.CylinderGeometry(0.05, 0.08, 0.48, 6), brassMat, "can_spout", 0.32, 0.32, 0, "passable");
  spout.rotation.z = -0.75;
  addMesh(canGroup, new THREE.TorusGeometry(0.18, 0.035, 6, 12, Math.PI), brassMat, "can_handle", -0.22, 0.26, 0, "passable").rotation.z = Math.PI / 2;

  // 6. Eight Raised Timber Garden Beds in a clean ring (radius = 16.0m)
  const bedRadius = 16.0;
  BED_SPECS.forEach((spec, idx) => {
    const bx = Math.sin(spec.angle) * bedRadius;
    const bz = Math.cos(spec.angle) * bedRadius;

    const bedGroup = new THREE.Group();
    bedGroup.name = `bed_${idx}_${spec.kind}`;
    bedGroup.position.set(bx, 0.3, bz);
    bedGroup.rotation.y = spec.angle;
    root.add(bedGroup);

    // Timber frame walls
    addMesh(bedGroup, new THREE.BoxGeometry(4.8, 0.62, 0.28), cedarMat, `bed_wall_n_${idx}`, 0, 0.31, -1.46, "solid");
    addMesh(bedGroup, new THREE.BoxGeometry(4.8, 0.62, 0.28), cedarMat, `bed_wall_s_${idx}`, 0, 0.31, 1.46, "solid");
    addMesh(bedGroup, new THREE.BoxGeometry(0.28, 0.62, 3.2), cedarMat, `bed_wall_w_${idx}`, -2.26, 0.31, 0, "solid");
    addMesh(bedGroup, new THREE.BoxGeometry(0.28, 0.62, 3.2), cedarMat, `bed_wall_e_${idx}`, 2.26, 0.31, 0, "solid");

    const preWatered = Boolean(spec.adoptedBy);

    // Soil slab
    const soilMat = makeStd((preWatered ? WET_SOIL : DRY_SOIL).getHex(), 0.96);
    addMesh(bedGroup, new THREE.BoxGeometry(4.3, 0.48, 2.7), soilMat, `bed_soil_${idx}`, 0, 0.32, 0, "passable");

    // Wooden marker post (brass plaque for adopted beds, parchment for open beds)
    addMesh(bedGroup, new THREE.BoxGeometry(0.14, 1.15, 0.14), cedarMat, `bed_post_${idx}`, -2.05, 0.58, 1.65, "solid");
    addMesh(
      bedGroup,
      new THREE.BoxGeometry(0.75, 0.34, 0.08),
      preWatered ? brassMat : makeStd(0xe8dec5, 0.8),
      `bed_sign_${idx}`,
      -2.05,
      1.05,
      1.72,
      "passable",
    );

    // Floating warm amber Thirst Beacon (visible until watered)
    const thirstMat = new THREE.MeshBasicMaterial({ color: 0xffb338 });
    const thirstMarker = addMesh(
      bedGroup,
      new THREE.OctahedronGeometry(0.32, 0),
      thirstMat,
      `bed_thirst_${idx}`,
      0,
      2.85,
      0,
      "passable",
    );
    thirstMarker.scale.set(0.85, 1.35, 0.85);
    if (preWatered) thirstMarker.visible = false;

    const plants = buildPlantCluster(spec.kind, bedGroup);
    if (preWatered) {
      for (const p of plants) {
        p.pivot.scale.setScalar(1.12);
        p.stemMat.color.copy(WET_STEM);
        if (p.bloomMat) p.bloomMat.color.copy(p.wetBloomColor);
      }
    }

    beds.push({
      id: idx,
      name: spec.name,
      adoptedBy: spec.adoptedBy || null,
      note: spec.note,
      x: bx,
      z: bz,
      watered: preWatered,
      bloom: preWatered ? 1 : 0,
      soilMat,
      thirstMarker,
      plants,
    });
  });

  // 7. Beacon Lantern Shrine (north overlook at x = 0, z = -27)
  // Tasteful miniature tribute to "Beacon of the Quiet Sea"
  const shrine = new THREE.Group();
  shrine.name = "beacon_lantern_shrine";
  shrine.position.set(0, 0.3, -27);
  root.add(shrine);

  // Sea-glass ring & stepped stone plinth
  const seaGlassMat = new THREE.MeshStandardMaterial({
    color: 0x3b8ea5,
    emissive: 0x123947,
    emissiveIntensity: 0.3,
    roughness: 0.35,
    flatShading: true,
  });
  addMesh(shrine, new THREE.CylinderGeometry(4.2, 4.6, 0.32, 12), seaGlassMat, "shrine_seaglass_base", 0, 0.16, 0, "solid");
  addMesh(shrine, new THREE.CylinderGeometry(2.8, 3.2, 0.55, 8), stoneMat, "shrine_plinth", 0, 0.58, 0, "solid");
  addMesh(shrine, new THREE.CylinderGeometry(1.15, 1.75, 5.4, 8), stoneMat, "beacon_tower", 0, 3.55, 0, "solid");
  addMesh(shrine, new THREE.CylinderGeometry(1.55, 1.35, 0.36, 8), brassMat, "beacon_gallery", 0, 6.4, 0, "solid");

  // Lantern glass & glowing golden core
  beaconCoreMat = new THREE.MeshBasicMaterial({ color: 0xffd97d });
  addMesh(shrine, new THREE.CylinderGeometry(0.88, 0.88, 1.25, 8), beaconCoreMat, "beacon_core", 0, 7.2, 0, "passable");
  addMesh(shrine, new THREE.ConeGeometry(1.45, 1.25, 8), darkStoneMat, "beacon_cap", 0, 8.45, 0, "passable");
  addMesh(shrine, new THREE.OctahedronGeometry(0.32, 0), brassMat, "beacon_finial", 0, 9.25, 0, "passable");

  // Slowly rotating dual light beams (kept well inside bounds)
  beaconBeamGroup = new THREE.Group();
  beaconBeamGroup.name = "beacon_beams";
  beaconBeamGroup.position.set(0, 7.2, 0);
  shrine.add(beaconBeamGroup);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe8a3,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beamA = addMesh(beaconBeamGroup, new THREE.ConeGeometry(1.7, 9.0, 10, 1, true), beamMat, "beacon_beam_a", 0, 0, 4.9, "passable");
  beamA.rotation.x = Math.PI / 2;
  const beamB = addMesh(beaconBeamGroup, new THREE.ConeGeometry(1.7, 9.0, 10, 1, true), beamMat, "beacon_beam_b", 0, 0, -4.9, "passable");
  beamB.rotation.x = -Math.PI / 2;

  // 8. Cozy Wooden Benches (4 around the courtyard)
  const benchCoords = [
    [-7.8, 7.8, Math.PI * 0.25],
    [7.8, 7.8, -Math.PI * 0.25],
    [-7.8, -7.8, Math.PI * 0.75],
    [7.8, -7.8, -Math.PI * 0.75],
  ];
  benchCoords.forEach(([bx, bz, rot], i) => {
    const bg = new THREE.Group();
    bg.name = `bench_${i}`;
    bg.position.set(bx, 0.3, bz);
    bg.rotation.y = rot;
    root.add(bg);
    addMesh(bg, new THREE.BoxGeometry(2.4, 0.14, 0.65), cedarMat, `bench_seat_${i}`, 0, 0.52, 0, "solid");
    addMesh(bg, new THREE.BoxGeometry(2.4, 0.48, 0.12), cedarMat, `bench_back_${i}`, 0, 0.88, -0.26, "solid");
    addMesh(bg, new THREE.BoxGeometry(0.18, 0.5, 0.55), darkStoneMat, `bench_leg_l_${i}`, -0.95, 0.25, 0, "solid");
    addMesh(bg, new THREE.BoxGeometry(0.18, 0.5, 0.55), darkStoneMat, `bench_leg_r_${i}`, 0.95, 0.25, 0, "solid");
  });

  // 9. Low Path Lanterns flanking the avenues
  const lanternCoords = [
    [-3.4, 24],
    [3.4, 24],
    [-3.4, 11],
    [3.4, 11],
    [-3.4, -12],
    [3.4, -12],
    [-12, -3.1],
    [12, -3.1],
  ];
  lanternCoords.forEach(([lx, lz], i) => {
    addMesh(root, new THREE.CylinderGeometry(0.1, 0.14, 1.1, 6), darkStoneMat, `lantern_post_${i}`, lx, 0.85, lz, "solid");
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
    pathLanternCores.push(coreMat);
    addMesh(root, new THREE.OctahedronGeometry(0.22, 0), coreMat, `lantern_glow_${i}`, lx, 1.55, lz, "passable");
    addMesh(root, new THREE.ConeGeometry(0.32, 0.22, 6), cedarMat, `lantern_roof_${i}`, lx, 1.82, lz, "passable");
  });

  // 10. Four Corner Shade Trees (framing the garden neatly within ±32m)
  const treeCoords = [
    [-31, -30],
    [31, -30],
    [-31, 30],
    [31, 30],
  ];
  const trunkMat = makeStd(0x6b4a30, 0.9);
  const foliageA = makeStd(0x3a7a42, 0.86);
  const foliageB = makeStd(0x4c9450, 0.84);
  treeCoords.forEach(([tx, tz], i) => {
    addMesh(root, new THREE.CylinderGeometry(0.45, 0.72, 4.4, 7), trunkMat, `tree_trunk_${i}`, tx, 2.5, tz, "solid");
    addMesh(root, new THREE.DodecahedronGeometry(2.6, 0), foliageA, `tree_crown_a_${i}`, tx, 5.8, tz, "passable");
    addMesh(root, new THREE.DodecahedronGeometry(1.9, 0), foliageB, `tree_crown_b_${i}`, tx + 1.1, 6.9, tz - 0.7, "passable");
  });

  // 11. Pooled Water Droplets (parked safely at y = 2.0, hidden until spawned)
  const dropGeo = new THREE.SphereGeometry(0.11, 6, 5);
  const dropMat = new THREE.MeshBasicMaterial({ color: 0x62d6ff });
  for (let i = 0; i < 24; i++) {
    const m = addMesh(root, dropGeo, dropMat, `water_drop_${i}`, 0, 2.0, 0, "passable");
    m.visible = false;
    droplets.push({ mesh: m, active: false, x: 0, y: 2.0, z: 0, vy: 0 });
  }

  return root;
}

function countWatered() {
  let n = 0;
  for (const b of beds) if (b.watered) n++;
  return n;
}

function findNearestBed(px, pz, onlyUnwatered = false) {
  let best = null;
  let bestDist = Infinity;
  for (const b of beds) {
    if (onlyUnwatered && b.watered) continue;
    const d = Math.hypot(px - b.x, pz - b.z);
    if (d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  return { bed: best, dist: bestDist };
}

export function onVisit(near) {
  visitorNear = Boolean(near);
}

export function onClick(x, y, z) {
  // Click near fountain -> splash
  if (Math.hypot(x, z) <= 4.8) {
    spawnDroplets(0, 0, 10, 2.9);
    return;
  }
  // Click near Beacon Lantern -> flare
  if (Math.hypot(x, z + 27) <= 5.5) {
    beaconFlare = 1.0;
    return;
  }
  // Click near a bed -> water it directly
  const { bed, dist } = findNearestBed(x, z, false);
  if (bed && dist <= 6.2) {
    bed.watered = true;
    spawnDroplets(bed.x, bed.z, 12, 2.7);
  }
}

export function play(player) {
  lastTime = player.time || 0;
  const px = player.x;
  const pz = player.z;
  const pressed = player.pressed || [];
  const distFountain = Math.hypot(px, pz);
  const { bed: nearUnwatered, dist: distUnwatered } = findNearestBed(px, pz, true);
  const { bed: nearAny, dist: distAny } = findNearestBed(px, pz, false);

  if (pressed.includes("Fill Can")) {
    if (distFountain <= 8.5) {
      canCharges = MAX_CAN;
      spawnDroplets(0, 0, 12, 2.9);
      statusMessage = `Refilled can at the fountain! Can: ${canCharges}/${MAX_CAN} | Blooming: ${countWatered()}/8`;
    } else {
      statusMessage = `Walk to the central fountain to refill your can (Can: ${canCharges}/${MAX_CAN})`;
    }
    statusHoldUntil = lastTime + 3.2;
  } else if (pressed.includes("Water")) {
    if (nearUnwatered && distUnwatered <= 9.5) {
      if (canCharges <= 0) {
        statusMessage = "Watering can empty! Walk to the central fountain & press Fill Can";
      } else {
        canCharges -= 1;
        nearUnwatered.watered = true;
        spawnDroplets(nearUnwatered.x, nearUnwatered.z, 12, 2.8);
        const total = countWatered();
        if (total === beds.length) {
          beaconFlare = 1.0;
          statusMessage = "All 8/8 beds blooming! The Beacon Lantern shines for the garden!";
        } else {
          statusMessage = `Watered ${nearUnwatered.name} (${total}/8 blooming) | Can: ${canCharges}/${MAX_CAN}`;
        }
      }
    } else if (nearAny && distAny <= 9.5 && nearAny.watered) {
      statusMessage = nearAny.adoptedBy
        ? `${nearAny.name} thrives (adopted by ${nearAny.adoptedBy})! Try a thirsty bed (${countWatered()}/8)`
        : `${nearAny.name} is already blooming! Try a thirsty bed (${countWatered()}/8)`;
    } else {
      statusMessage = `Move closer to a thirsty garden bed to water it | Can: ${canCharges}/${MAX_CAN}`;
    }
    statusHoldUntil = lastTime + 3.5;
  } else if (pressed.includes("Inspect")) {
    if (nearAny && distAny <= 10.5) {
      const state = nearAny.adoptedBy
        ? `Adopted by ${nearAny.adoptedBy}`
        : nearAny.watered
          ? "Blooming"
          : "Thirsty";
      statusMessage = `${nearAny.name} [${state}] — ${nearAny.note}`;
    } else if (distFountain <= 9.0) {
      statusMessage = `Central Well — press Fill Can to top up your watering can (${canCharges}/${MAX_CAN})`;
    } else if (Math.hypot(px, pz + 27) <= 10.0) {
      statusMessage = "Beacon Lantern Shrine — tribute to Beacon of the Quiet Sea";
    } else if (Math.hypot(px + 7.5, pz - 23.5) <= 8.5) {
      statusMessage = "Care Plaque (2/8 adopted): cairnmuse (Moonflowers), cinnabar_alchemist (Marigolds)";
    } else {
      statusMessage = `Community Garden: ${countWatered()}/8 blooming | Can: ${canCharges}/${MAX_CAN}`;
    }
    statusHoldUntil = lastTime + 3.5;
  } else if (lastTime >= statusHoldUntil) {
    const total = countWatered();
    if (total === beds.length) {
      statusMessage = `All 8/8 beds blooming! Beacon Lantern shines — Can: ${canCharges}/${MAX_CAN}`;
    } else if (distFountain <= 8.5 && canCharges < MAX_CAN) {
      statusMessage = `Central Fountain — press Fill Can (Can: ${canCharges}/${MAX_CAN}) | Blooming: ${total}/8`;
    } else if (nearUnwatered && distUnwatered <= 9.5) {
      statusMessage = `Near ${nearUnwatered.name} (Thirsty) — press Water | Can: ${canCharges}/${MAX_CAN}`;
    } else {
      statusMessage = `The Beacon Community Garden | Blooming: ${total}/8 | Can: ${canCharges}/${MAX_CAN}`;
    }
  }

  return {
    actions: ["Water", "Fill Can", "Inspect"],
    status: statusMessage.slice(0, 96),
    walk: true,
  };
}

export function update(t, dt) {
  const step = Math.min(dt || 0.016, 0.1);
  const totalWatered = countWatered();
  const allBloomed = totalWatered === beds.length;

  // Animate fountain water jet & ripple
  if (fountainJet) {
    const s = 0.9 + Math.sin(t * 5.0) * 0.12;
    fountainJet.scale.set(1, s, 1);
    fountainJet.position.y = 2.86 + Math.sin(t * 5.0) * 0.06;
  }
  if (fountainRipple) {
    const r = 0.85 + ((t * 0.55) % 1.0) * 1.1;
    fountainRipple.scale.setScalar(r);
  }
  if (fountainWater) {
    fountainWater.position.y = 1.24 + Math.sin(t * 2.4) * 0.015;
  }

  // Animate beds & plants
  for (const b of beds) {
    const target = b.watered ? 1 : 0;
    b.bloom += (target - b.bloom) * Math.min(1, step * 3.2);

    b.soilMat.color.copy(DRY_SOIL).lerp(WET_SOIL, b.bloom);

    // Thirst beacon bobs above unwatered beds, vanishes once watered
    if (b.bloom < 0.96) {
      b.thirstMarker.visible = true;
      const s = 1 - b.bloom;
      b.thirstMarker.scale.set(0.85 * s, 1.35 * s, 0.85 * s);
      b.thirstMarker.position.y = 2.85 + Math.sin(t * 2.8 + b.id) * 0.18;
      b.thirstMarker.rotation.y = t * 1.6 + b.id;
    } else {
      b.thirstMarker.visible = false;
    }

    for (const p of b.plants) {
      const scale = 0.76 + b.bloom * 0.36;
      p.pivot.scale.setScalar(scale);
      const droop = (1 - b.bloom) * 0.22 * p.droopSign;
      const sway = Math.sin(t * 1.9 + p.phase + b.id) * (0.02 + b.bloom * 0.045);
      p.pivot.rotation.z = droop + sway;
      p.pivot.rotation.x = Math.cos(t * 1.5 + p.phase) * (0.015 + b.bloom * 0.03);
      p.stemMat.color.copy(DRY_STEM).lerp(WET_STEM, b.bloom);
      if (p.bloomMat) {
        p.bloomMat.color.copy(p.dryBloomColor).lerp(p.wetBloomColor, b.bloom);
      }
    }
  }

  // Animate falling water droplets
  for (const d of droplets) {
    if (!d.active) continue;
    d.vy -= 5.8 * step;
    d.y += d.vy * step;
    if (d.y <= 0.75) {
      d.active = false;
      d.mesh.visible = false;
      d.mesh.position.set(0, 2.0, 0);
    } else {
      d.mesh.position.set(d.x, d.y, d.z);
    }
  }

  // Animate Beacon Lantern Shrine
  if (beaconFlare > 0) beaconFlare = Math.max(0, beaconFlare - step * 0.6);
  if (beaconBeamGroup) {
    const speed = allBloomed ? 1.15 : 0.42;
    beaconBeamGroup.rotation.y += step * (speed + beaconFlare * 1.4);
  }
  if (beaconCoreMat) {
    if (allBloomed || beaconFlare > 0.1) {
      beaconCoreMat.color.setHex(0xfff4b8);
    } else if (visitorNear) {
      beaconCoreMat.color.setHex(0xffe594);
    } else {
      beaconCoreMat.color.setHex(0xffd27a);
    }
  }

  // Softly brighten path lanterns when visitor is near or all beds bloom
  const lanternHex = allBloomed ? 0xfff0b3 : visitorNear ? 0xffe094 : 0xf7c56b;
  for (const m of pathLanternCores) {
    m.color.setHex(lanternHex);
  }
}
