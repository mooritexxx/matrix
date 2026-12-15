// Trusted WebGL renderer. Only validated scene data crosses into the browser.
import * as T from "three";
import { plotGroup, apply } from "../src/stream.js";
window.prepare = ({ data, angle }) => {
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setSize(768, 768);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color(0xc6e7e6);
  const group = plotGroup(data, new T.Vector3());
  scene.add(group);
  const bounds = new T.Box3();
  group.updateMatrixWorld();
  for (const object of group.children) {
    if (object.visible && object.material.opacity)
      bounds.expandByObject(object);
    object.castShadow = object.isMesh && !object.material.transparent;
  }
  const center = bounds.getCenter(new T.Vector3());
  const radius = Math.max(1, bounds.getBoundingSphere(new T.Sphere()).radius);
  const camera = new T.PerspectiveCamera(35, 1, 0.01, 2000);
  camera.position
    .setFromSphericalCoords(radius * 3.55, 1.14, (angle * Math.PI) / 180)
    .add(center);
  camera.lookAt(center);
  const ground = new T.Mesh(
    new T.PlaneGeometry(100, 100),
    new T.MeshStandardMaterial({ color: 0x70b79b }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  ground.receiveShadow = true;
  const sun = new T.DirectionalLight(0xfff1d0, 2.45);
  sun.position.set(-630, 610, 160).add(center);
  sun.target.position.copy(center);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -radius,
    right: radius,
    top: radius,
    bottom: -radius,
    far: 1900,
  });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = radius * 0.002;
  scene.add(
    ground,
    sun,
    sun.target,
    new T.HemisphereLight(0xfffaff, 0xc3dcfa, 1.35),
  );
  for (const l of data.lights ?? []) {
    const light = new T.PointLight(new T.Color().fromArray(l, 3), l[6], l[7]);
    light.position.fromArray(l);
    scene.add(light);
  }
  window.draw = ({ tick, format }) => {
    if (tick) apply(group, tick.frame ?? tick, tick.positions);
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL(format, 0.92).split(",")[1];
  };
};
