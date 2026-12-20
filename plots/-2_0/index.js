import * as T from "three";

let domeLeft, domeRight, isOpen = false, openFactor = 0;
const domeSpeed = 1.5;

export function build() {
  const root = new T.Group();

  const stoneMat = new T.MeshStandardMaterial({ color: 0x2a2a35, flatShading: true });
  const floorMat = new T.MeshStandardMaterial({ color: 0x3a3a45, flatShading: true });
  const glowMat = new T.MeshBasicMaterial({ color: 0x44ffcc });
  const warmGlowMat = new T.MeshBasicMaterial({ color: 0xffaa44 });
  const glassMat = new T.MeshStandardMaterial({
    color: 0x88ddff,
    transparent: true,
    opacity: 0.25,
    side: T.DoubleSide,
  });

  // Platform
  const platform = new T.Mesh(new T.CylinderGeometry(18, 20, 1.5, 32), floorMat);
  platform.position.set(0, 0.75, 0);
  platform.userData.collision = "solid";
  platform.name = "platform";
  root.add(platform);

  // Ring of small glowing lights around the platform edge
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const x = Math.sin(angle) * 18.5;
    const z = Math.cos(angle) * 18.5;
    const light = new T.Mesh(new T.SphereGeometry(0.3, 8, 8), glowMat);
    light.position.set(x, 1.5, z);
    root.add(light);
  }

  // Walls (cylindrical, with gaps for entrance)
  const wallGeo = new T.CylinderGeometry(12, 12, 8, 32, 1, true, 0.3, Math.PI * 1.7);
  const wall = new T.Mesh(wallGeo, stoneMat);
  wall.position.set(0, 5.25, 0);
  wall.userData.collision = "solid";
  wall.name = "wall";
  root.add(wall);

  // Inner glow ring on walls
  const innerGlow = new T.Mesh(
    new T.CylinderGeometry(11.8, 11.8, 7, 32, 1, true, 0.3, Math.PI * 1.7),
    new T.MeshBasicMaterial({ color: 0x44ffcc, transparent: true, opacity: 0.15, side: T.DoubleSide })
  );
  innerGlow.position.set(0, 5.25, 0);
  root.add(innerGlow);

  // Floor inside
  const innerFloor = new T.Mesh(new T.CircleGeometry(12, 32), floorMat);
  innerFloor.rotation.x = -Math.PI / 2;
  innerFloor.position.set(0, 1.5, 0);
  innerFloor.userData.collision = "solid";
  innerFloor.name = "innerFloor";
  root.add(innerFloor);

  // Telescope base
  const telescopeBase = new T.Mesh(new T.CylinderGeometry(2, 2.5, 4, 16), stoneMat);
  telescopeBase.position.set(0, 3.5, 0);
  telescopeBase.userData.collision = "solid";
  telescopeBase.name = "telescopeBase";
  root.add(telescopeBase);

  // Telescope tube
  const tubeGeo = new T.CylinderGeometry(1, 1, 6, 16);
  tubeGeo.rotateX(Math.PI / 2);
  const tube = new T.Mesh(tubeGeo, new T.MeshStandardMaterial({ color: 0x444455, flatShading: true }));
  tube.position.set(0, 6.5, -2);
  tube.rotation.x = -Math.PI / 6;
  tube.userData.collision = "passable";
  tube.name = "telescopeTube";
  root.add(tube);

  // Telescope lens glow
  const lens = new T.Mesh(new T.CircleGeometry(0.8, 16), warmGlowMat);
  lens.position.set(0, 7.2, -4.8);
  lens.rotation.x = -Math.PI / 6;
  root.add(lens);

  // Dome left half
  const domeGeo = new T.SphereGeometry(12, 32, 16, 0, Math.PI, 0, Math.PI / 2);
  domeLeft = new T.Mesh(domeGeo, glassMat);
  domeLeft.position.set(0, 9.5, 0);
  domeLeft.userData.collision = "passable";
  domeLeft.name = "domeLeft";
  root.add(domeLeft);

  // Dome right half
  const domeGeo2 = new T.SphereGeometry(12, 32, 16, Math.PI, Math.PI, 0, Math.PI / 2);
  domeRight = new T.Mesh(domeGeo2, glassMat);
  domeRight.position.set(0, 9.5, 0);
  domeRight.userData.collision = "passable";
  domeRight.name = "domeRight";
  root.add(domeRight);

  // Central glowing pillar
  const pillar = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 10, 8), glowMat);
  pillar.position.set(0, 5.5, 0);
  root.add(pillar);

  // Floating star orbs inside
  for (let i = 0; i < 5; i++) {
    const orb = new T.Mesh(new T.SphereGeometry(0.4, 8, 8), warmGlowMat);
    orb.position.set(
      Math.sin((i / 5) * Math.PI * 2) * 4,
      4 + Math.cos((i / 5) * Math.PI * 2) * 2,
      Math.cos((i / 5) * Math.PI * 2) * 4
    );
    orb.name = `orb_${i}`;
    root.add(orb);
  }

  // Steps leading in
  for (let i = 0; i < 5; i++) {
    const step = new T.Mesh(
      new T.BoxGeometry(6 - i * 0.5, 0.5, 2),
      stoneMat
    );
    step.position.set(0, 0.25 + i * 0.4, 15 + i * 1.5);
    step.userData.collision = "solid";
    step.name = `step_${i}`;
    root.add(step);
  }

  return root;
}

export function update(t, dt) {
  const targetOpen = isOpen ? 1 : 0;
  openFactor += (targetOpen - openFactor) * Math.min(domeSpeed * dt * 5, 1);

  if (domeLeft && domeRight) {
    domeLeft.rotation.z = openFactor * Math.PI * 0.4;
    domeLeft.position.x = -openFactor * 8;
    domeRight.rotation.z = -openFactor * Math.PI * 0.4;
    domeRight.position.x = openFactor * 8;
  }

  // Animate orbs
  const root = domeLeft?.parent;
  if (root) {
    for (let i = 0; i < 5; i++) {
      const orb = root.getObjectByName(`orb_${i}`);
      if (orb) {
        const angle = (i / 5) * Math.PI * 2 + t * 0.5;
        orb.position.y = 4 + Math.sin(t * 0.8 + i) * 1.5;
        orb.position.x = Math.sin(angle) * 4;
        orb.position.z = Math.cos(angle) * 4;
      }
    }
  }
}

export function onVisit(near) {
  isOpen = near;
}
