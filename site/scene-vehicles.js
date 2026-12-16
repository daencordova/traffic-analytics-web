/* Shared low-poly vehicle factory, glow sprites and blob shadows.
   Used by both the current scene (scene-actual.js) and the conceptual
   scene (scene-concept.js). Purely illustrative geometry. */

import * as THREE from "./assets/vendor/three/three.module.min.js";

export const PALETTE = {
  blue: 0x2f7bf6,
  white: 0xe9eef0,
  silver: 0x9da9b3,
  pink: 0xe85aa6,
  green: 0x0bbf7a,
  orange: 0xf08a24,
  red: 0xd8332a,
  yellow: 0xf0c040,
  dark: 0x27323b,
};

/* ---------- Shared textures ---------- */

function radialTexture(stops) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [offset, color] of stops) g.addColorStop(offset, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const glowTexture = radialTexture([
  [0, "rgba(255,255,255,1)"],
  [0.22, "rgba(255,255,255,0.82)"],
  [0.5, "rgba(255,255,255,0.24)"],
  [1, "rgba(255,255,255,0)"],
]);

const blobTexture = radialTexture([
  [0, "rgba(0,0,0,0.72)"],
  [0.55, "rgba(0,0,0,0.42)"],
  [1, "rgba(0,0,0,0)"],
]);

const glowMaterials = new Map();
export function makeGlowSprite(color, sx, sy = sx, opacity = 1) {
  const key = `${color}-${opacity}`;
  let material = glowMaterials.get(key);
  if (!material) {
    material = new THREE.SpriteMaterial({
      map: glowTexture,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    glowMaterials.set(key, material);
  }
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(sx, sy, 1);
  return sprite;
}

const blobGeometry = new THREE.PlaneGeometry(1, 1);
blobGeometry.rotateX(-Math.PI / 2);
const blobMaterial = new THREE.MeshBasicMaterial({
  map: blobTexture,
  transparent: true,
  depthWrite: false,
  toneMapped: false,
});
export function makeBlobShadow(width, length) {
  const mesh = new THREE.Mesh(blobGeometry, blobMaterial);
  mesh.position.y = 0.03;
  mesh.scale.set(width, 1, length);
  mesh.renderOrder = 1;
  return mesh;
}

/* ---------- Materials & geometries ---------- */

const materialCache = new Map();
function stdMat(key, params) {
  if (!materialCache.has(key)) {
    materialCache.set(key, new THREE.MeshStandardMaterial(params));
  }
  return materialCache.get(key);
}
function paint(color) {
  return stdMat(`paint-${color}`, { color, roughness: 0.3, metalness: 0.55 });
}
const trimMat = () => stdMat("trim", { color: 0x1a2128, roughness: 0.62, metalness: 0.25 });
const glassMat = () => stdMat("glass", { color: 0x13202b, roughness: 0.12, metalness: 0.65 });
const whiteMat = () => stdMat("white", { color: 0xe6eaea, roughness: 0.45, metalness: 0.25 });
const cargoMat = () => stdMat("cargo", { color: 0xcfd6d8, roughness: 0.7, metalness: 0.15 });
const wheelMat = () => stdMat("wheel", { color: 0x0b0e11, roughness: 0.92, metalness: 0.05 });
const suitMat = () => stdMat("suit", { color: 0x222c34, roughness: 0.85, metalness: 0.05 });
const skinMat = () => stdMat("skin", { color: 0xc98f63, roughness: 0.8, metalness: 0.0 });
const hairMat = () => stdMat("hair", { color: 0x16110e, roughness: 0.9, metalness: 0.0 });
const helmetMat = () => stdMat("helmet", { color: 0xeef2f3, roughness: 0.2, metalness: 0.35 });

const headLampMat = new THREE.MeshBasicMaterial({ color: 0xfff2c8, toneMapped: false });
const tailLampMat = new THREE.MeshBasicMaterial({ color: 0xff4136, toneMapped: false });
const signLampMat = new THREE.MeshBasicMaterial({ color: 0xffb648, toneMapped: false });

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const wheelSmall = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 14);
const wheelLarge = new THREE.CylinderGeometry(0.46, 0.46, 0.3, 14);
const wheelMoto = new THREE.CylinderGeometry(0.3, 0.3, 0.12, 12);
const headSphere = new THREE.SphereGeometry(0.19, 14, 10);
const mirrorCap = new THREE.SphereGeometry(0.09, 8, 6);

function addBox(parent, material, w, h, d, x, y, z) {
  const mesh = new THREE.Mesh(unitBox, material);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function addWheel(parent, geometry, x, y, z) {
  const wheel = new THREE.Mesh(geometry, wheelMat());
  wheel.position.set(x, y, z);
  wheel.rotation.z = Math.PI / 2;
  parent.add(wheel);
  return wheel;
}

function addHalos(group, points, scale = 1) {
  for (const [x, y, z, color, size] of points) {
    const halo = makeGlowSprite(color, size * scale, size * scale * 0.72);
    halo.position.set(x, y, z);
    halo.renderOrder = 6;
    group.add(halo);
  }
}

/* ---------- Vehicle builders (front faces local +Z) ---------- */

function createCar(colorHex, opts) {
  const g = new THREE.Group();
  const body = paint(colorHex);
  const trim = trimMat();
  addBox(g, body, 1.72, 0.44, 4.0, 0, 0.6, 0);
  addBox(g, trim, 1.76, 0.2, 4.04, 0, 0.39, 0);
  addBox(g, body, 1.68, 0.2, 1.12, 0, 0.9, 1.32);
  addBox(g, body, 1.68, 0.2, 0.86, 0, 0.9, -1.5);
  addBox(g, glassMat(), 1.47, 0.5, 1.85, 0, 1.1, -0.12);
  addBox(g, body, 1.42, 0.1, 1.52, 0, 1.39, -0.12);
  addBox(g, trim, 1.74, 0.16, 0.16, 0, 0.48, 2.01);
  addBox(g, trim, 1.74, 0.16, 0.16, 0, 0.48, -2.01);
  for (const sx of [-1, 1]) {
    addBox(g, body, 0.16, 0.09, 0.22, sx * 0.93, 1.04, 0.62);
    addWheel(g, wheelSmall, sx * 0.88, 0.33, 1.28);
    addWheel(g, wheelSmall, sx * 0.88, 0.33, -1.3);
  }
  for (const sx of [-0.55, 0.55]) {
    addBox(g, headLampMat, 0.3, 0.1, 0.06, sx, 0.73, 2.0);
    addBox(g, tailLampMat, 0.3, 0.1, 0.06, sx, 0.75, -2.0);
  }
  if (opts.halos) {
    addHalos(
      g,
      [
        [-0.55, 0.73, 2.08, 0xffe2a8, 1.15],
        [0.55, 0.73, 2.08, 0xffe2a8, 1.15],
        [-0.55, 0.75, -2.08, 0xff3a2a, 0.85],
        [0.55, 0.75, -2.08, 0xff3a2a, 0.85],
      ],
      opts.haloScale,
    );
  }
  if (opts.blob) g.add(makeBlobShadow(2.5, 5.0));
  return { group: g, top: 1.5, length: 4.0, width: 1.76 };
}

function createMoto(colorHex, opts) {
  const g = new THREE.Group();
  const body = paint(colorHex);
  const dark = trimMat();
  const rider = opts.riderColor
    ? stdMat(`rider-${opts.riderColor}`, { color: opts.riderColor, roughness: 0.8, metalness: 0.05 })
    : suitMat();
  addBox(g, body, 0.42, 0.3, 1.5, 0, 0.62, 0);
  addBox(g, dark, 0.36, 0.1, 0.62, 0, 0.82, -0.34);
  addBox(g, dark, 0.1, 0.52, 0.1, 0, 0.8, 0.6);
  addBox(g, dark, 0.64, 0.05, 0.06, 0, 1.12, 0.6);
  addWheel(g, wheelMoto, 0, 0.3, 0.66);
  addWheel(g, wheelMoto, 0, 0.3, -0.64);
  // Rider: legs, torso, arms
  for (const sx of [-1, 1]) {
    addBox(g, suitMat(), 0.15, 0.42, 0.2, sx * 0.25, 0.7, 0.02);
    addBox(g, rider, 0.12, 0.36, 0.12, sx * 0.29, 1.2, 0.26).rotation.x = -0.85;
  }
  addBox(g, rider, 0.48, 0.56, 0.34, 0, 1.14, -0.12);
  const head = new THREE.Mesh(headSphere, opts.helmet === false ? skinMat() : helmetMat());
  head.position.set(0, 1.6, -0.08);
  g.add(head);
  if (opts.helmet === false) {
    // Bare head: visible hair, no helmet shell or visor
    addBox(g, hairMat(), 0.3, 0.11, 0.3, 0, 1.75, -0.11);
    addBox(g, hairMat(), 0.32, 0.2, 0.1, 0, 1.64, -0.24);
  } else {
    addBox(g, glassMat(), 0.25, 0.1, 0.08, 0, 1.62, 0.09);
  }
  addBox(g, headLampMat, 0.14, 0.11, 0.05, 0, 0.82, 0.77);
  addBox(g, tailLampMat, 0.14, 0.09, 0.05, 0, 0.78, -0.76);
  if (opts.halos) {
    addHalos(
      g,
      [
        [0, 0.82, 0.86, 0xffe2a8, 0.85],
        [0, 0.78, -0.86, 0xff3a2a, 0.55],
      ],
      opts.haloScale,
    );
  }
  if (opts.blob) {
    const blob = makeBlobShadow(1.2, 2.3);
    blob.position.set(0, 0.03, 0.0);
    g.add(blob);
  }
  return { group: g, top: 1.95, length: 1.8, width: 0.7 };
}

function createBus(colorHex, opts) {
  const g = new THREE.Group();
  const body = paint(colorHex);
  const white = whiteMat();
  const glass = glassMat();
  const trim = trimMat();
  addBox(g, body, 2.15, 2.12, 6.4, 0, 1.34, 0);
  addBox(g, white, 2.17, 0.16, 6.42, 0, 0.5, 0);
  addBox(g, white, 2.18, 0.16, 6.2, 0, 2.46, 0);
  addBox(g, glass, 2.19, 0.72, 5.0, 0, 1.78, -0.25);
  addBox(g, glass, 1.84, 0.78, 0.06, 0, 1.68, 3.21);
  addBox(g, glass, 1.8, 0.66, 0.06, 0, 1.74, -3.21);
  addBox(g, signLampMat, 1.3, 0.22, 0.05, 0, 2.3, 3.22);
  addBox(g, trim, 2.17, 0.24, 0.16, 0, 0.46, 3.22);
  addBox(g, trim, 2.17, 0.24, 0.16, 0, 0.46, -3.22);
  for (const sx of [-1, 1]) {
    addWheel(g, wheelLarge, sx * 0.98, 0.46, 2.0);
    addWheel(g, wheelLarge, sx * 0.98, 0.46, -2.0);
  }
  for (const sx of [-0.68, 0.68]) {
    addBox(g, headLampMat, 0.34, 0.14, 0.06, sx, 0.72, 3.22);
    addBox(g, tailLampMat, 0.32, 0.14, 0.06, sx, 0.74, -3.22);
  }
  if (opts.halos) {
    addHalos(
      g,
      [
        [-0.68, 0.72, 3.3, 0xffe2a8, 1.3],
        [0.68, 0.72, 3.3, 0xffe2a8, 1.3],
        [-0.68, 0.74, -3.3, 0xff3a2a, 0.95],
        [0.68, 0.74, -3.3, 0xff3a2a, 0.95],
      ],
      opts.haloScale,
    );
  }
  if (opts.blob) g.add(makeBlobShadow(3.0, 7.4));
  return { group: g, top: 2.75, length: 6.4, width: 2.2 };
}

function createTruck(colorHex, opts) {
  const g = new THREE.Group();
  const cab = paint(colorHex);
  const cargo = cargoMat();
  const glass = glassMat();
  const trim = trimMat();
  addBox(g, trim, 1.9, 0.32, 6.5, 0, 0.56, 0);
  addBox(g, cab, 2.1, 1.74, 1.9, 0, 1.32, 2.25);
  addBox(g, glass, 1.85, 0.62, 0.06, 0, 1.72, 3.21);
  addBox(g, glass, 2.13, 0.52, 0.9, 0, 1.74, 2.62);
  addBox(g, cargo, 2.2, 2.38, 4.4, 0, 1.52, -1.15);
  addBox(g, cab, 2.22, 0.22, 4.42, 0, 0.94, -1.15);
  addBox(g, whiteMat(), 2.21, 0.1, 4.41, 0, 2.72, -1.15);
  addBox(g, trim, 2.14, 0.2, 0.18, 0, 0.52, 3.24);
  addBox(g, trim, 2.14, 0.2, 0.18, 0, 0.52, -3.4);
  for (const sx of [-1, 1]) {
    addWheel(g, wheelLarge, sx * 0.98, 0.46, 2.3);
    addWheel(g, wheelLarge, sx * 0.98, 0.46, -1.9);
  }
  for (const sx of [-0.68, 0.68]) {
    addBox(g, headLampMat, 0.32, 0.14, 0.06, sx, 0.78, 3.22);
    addBox(g, tailLampMat, 0.3, 0.13, 0.06, sx, 0.78, -3.38);
  }
  if (opts.halos) {
    addHalos(
      g,
      [
        [-0.68, 0.78, 3.3, 0xffe2a8, 1.25],
        [0.68, 0.78, 3.3, 0xffe2a8, 1.25],
        [-0.68, 0.78, -3.46, 0xff3a2a, 0.95],
        [0.68, 0.78, -3.46, 0xff3a2a, 0.95],
      ],
      opts.haloScale,
    );
  }
  if (opts.blob) {
    const blob = makeBlobShadow(3.1, 7.8);
    blob.position.set(0, 0.03, -0.2);
    g.add(blob);
  }
  return { group: g, top: 2.95, length: 6.8, width: 2.2 };
}

/* createVehicle("car" | "moto" | "bus" | "truck", colorHex, options)
   options: { halos = true, haloScale = 1, blob = false, shadow = false,
              helmet (moto), riderColor (moto) } */
export function createVehicle(kind, colorHex, options = {}) {
  const opts = {
    halos: options.halos !== false,
    haloScale: options.haloScale ?? 1,
    blob: Boolean(options.blob),
    shadow: Boolean(options.shadow),
    helmet: options.helmet !== false,
    riderColor: options.riderColor,
  };
  let built;
  if (kind === "moto") built = createMoto(colorHex, opts);
  else if (kind === "bus") built = createBus(colorHex, opts);
  else if (kind === "truck") built = createTruck(colorHex, opts);
  else built = createCar(colorHex, opts);

  if (opts.shadow) {
    built.group.traverse((child) => {
      if (child.isMesh && child.geometry !== blobGeometry) child.castShadow = true;
    });
  }
  return built;
}

/* Small palm-like sphere foliage helper shared by both scenes. */
export function makeCrownCluster(color, radius, count = 3) {
  const material = stdMat(`crown-${color}`, { color, roughness: 0.9, metalness: 0.0 });
  const sphere = new THREE.SphereGeometry(radius, 7, 5);
  const group = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const mesh = new THREE.Mesh(sphere, material);
    mesh.position.set(Math.cos(a) * radius * 0.65, (i % 2) * radius * 0.4, Math.sin(a) * radius * 0.65);
    mesh.scale.set(1, 0.8, 1);
    group.add(mesh);
  }
  return group;
}

export { unitBox, stdMat, mirrorCap };
