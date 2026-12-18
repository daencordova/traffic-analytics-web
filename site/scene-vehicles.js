/* Shared low-poly-but-refined vehicle factory, glow sprites, shadows and palms.
   Used by both scenes. Purely illustrative geometry, 100% procedural. */

import * as THREE from "./assets/vendor/three/three.module.min.js";

export const PALETTE = {
  blue: 0x2f7bf6,
  white: 0xe9eef0,
  silver: 0x9da9b3,
  pink: 0xcc79a7,
  green: 0x009e73,
  orange: 0xd55e00,
  red: 0xb92f2a,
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
  [0, "rgba(0,0,0,0.78)"],
  [0.55, "rgba(0,0,0,0.44)"],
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

function makeBeamTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "rgba(255,240,205,0.55)");
  g.addColorStop(0.35, "rgba(255,235,195,0.22)");
  g.addColorStop(1, "rgba(255,230,180,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
let beamMaterial = null;
let beamGeometry = null;
function addHeadlightBeam(parent, width, length, zNear) {
  if (!beamMaterial) {
    beamMaterial = new THREE.MeshBasicMaterial({
      map: makeBeamTexture(),
      color: 0xffe4b4,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    beamGeometry = new THREE.PlaneGeometry(1, 1);
    beamGeometry.rotateX(-Math.PI / 2);
  }
  // One material per beam so scenes can modulate brightness (e.g. at night)
  // without affecting every vehicle.
  const material = beamMaterial.clone();
  const mesh = new THREE.Mesh(beamGeometry, material);
  mesh.userData.beam = true;
  mesh.scale.set(width, 1, length);
  mesh.position.set(0, 0.045, zNear + length / 2);
  mesh.renderOrder = 1;
  parent.add(mesh);
  return mesh;
}
export function makeBlobShadow(width, length) {
  const mesh = new THREE.Mesh(blobGeometry, blobMaterial);
  mesh.position.y = 0.03;
  mesh.scale.set(width, 1, length);
  mesh.renderOrder = 1;
  return mesh;
}

/* ---------- Materials & geometries ---------- */

const materialCache = new Map();
function cachedMat(key, build) {
  if (!materialCache.has(key)) materialCache.set(key, build());
  return materialCache.get(key);
}
export function stdMat(key, params) {
  return cachedMat(key, () => new THREE.MeshStandardMaterial(params));
}
function paint(color) {
  return cachedMat(`physpaint-${color}`, () =>
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.3,
      metalness: 0.55,
      clearcoat: 1,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.25,
    }),
  );
}
export function paintMaterial(color) {
  return paint(color);
}
const trimMat = () => stdMat("trim", { color: 0x161c22, roughness: 0.58, metalness: 0.3, envMapIntensity: 0.7 });
const chromeMat = () =>
  cachedMat("chrome", () =>
    new THREE.MeshStandardMaterial({ color: 0xb9c4cc, roughness: 0.18, metalness: 0.95, envMapIntensity: 1.4 }),
  );
const glassMat = () =>
  cachedMat("glass", () =>
    new THREE.MeshPhysicalMaterial({
      color: 0x0d1b26,
      roughness: 0.08,
      metalness: 0.5,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.6,
    }),
  );
const whiteMat = () => stdMat("white", { color: 0xe3e8e8, roughness: 0.42, metalness: 0.25, envMapIntensity: 0.8 });
const cargoMat = () => stdMat("cargo", { color: 0x9fa8ab, roughness: 0.68, metalness: 0.18, envMapIntensity: 0.65 });
const wheelMat = () => stdMat("wheel", { color: 0x0b0e11, roughness: 0.9, metalness: 0.05 });
const hubMat = () => stdMat("hub", { color: 0x8b959c, roughness: 0.35, metalness: 0.8 });
const suitMat = () => stdMat("suit", { color: 0x222c34, roughness: 0.85, metalness: 0.05 });
const skinMat = () => stdMat("skin", { color: 0xc98f63, roughness: 0.8, metalness: 0.0 });
const hairMat = () => stdMat("hair", { color: 0x16110e, roughness: 0.9, metalness: 0.0 });
const helmetMat = () =>
  cachedMat("helmet", () =>
    new THREE.MeshPhysicalMaterial({ color: 0xeef2f3, roughness: 0.2, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }),
  );

const headLampMat = new THREE.MeshBasicMaterial({ color: 0xfff2c8, toneMapped: false });
const signLampMat = new THREE.MeshBasicMaterial({ color: 0xffb648, toneMapped: false });

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const wheelGeos = new Map();
function wheelGeo(radius, width) {
  const key = `${radius}-${width}`;
  if (!wheelGeos.has(key)) {
    wheelGeos.set(key, new THREE.CylinderGeometry(radius, radius, width, 18));
  }
  return wheelGeos.get(key);
}
const headSphere = new THREE.SphereGeometry(0.19, 14, 10);
const mirrorCap = new THREE.SphereGeometry(0.09, 8, 6);

function addBox(parent, material, w, h, d, x, y, z) {
  const mesh = new THREE.Mesh(unitBox, material);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function addWheel(parent, radius, width, x, z, wheels) {
  const pivot = new THREE.Group();
  pivot.position.set(x, radius, z);
  const tire = new THREE.Mesh(wheelGeo(radius, width), wheelMat());
  tire.rotation.z = Math.PI / 2;
  pivot.add(tire);
  const hub = new THREE.Mesh(wheelHubGeo(radius, width), hubMat());
  hub.rotation.z = Math.PI / 2;
  pivot.add(hub);
  // Alloy spokes so wheel rotation reads clearly on the move
  for (const angle of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
    const spoke = new THREE.Mesh(unitBox, hubMat());
    spoke.scale.set(width + 0.018, radius * 0.1, radius * 1.72);
    spoke.rotation.x = angle;
    pivot.add(spoke);
  }
  pivot.userData.radius = radius;
  parent.add(pivot);
  wheels.push(pivot);
  return pivot;
}
const hubGeos = new Map();
function wheelHubGeo(radius, width) {
  const key = `${radius}-${width}`;
  if (!hubGeos.has(key)) hubGeos.set(key, new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, width + 0.02, 12));
  return hubGeos.get(key);
}

/* Side-profile extrude helper: points are [z, y] in metres, front is +Z. */
function profileMesh(parent, points, width, material, bevel = 0.045) {
  const shape = new THREE.Shape();
  points.forEach(([z, y], i) => {
    if (i === 0) shape.moveTo(z, y);
    else shape.lineTo(z, y);
  });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, width - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    steps: 1,
    curveSegments: 4,
  });
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  geo.rotateY(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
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

const CAR_VARIANTS = [
  {
    // Sedan
    body: [
      [-2.05, 0.36],
      [-2.05, 0.8],
      [-1.9, 0.93],
      [-1.15, 0.98],
      [1.25, 0.98],
      [1.82, 0.88],
      [2.06, 0.72],
      [2.06, 0.42],
      [1.92, 0.3],
      [-1.88, 0.3],
    ],
    cabin: [
      [-1.22, 0.96],
      [-0.78, 1.42],
      [-0.12, 1.46],
      [0.5, 1.38],
      [1.02, 0.96],
    ],
    roof: [1.46, 0.07, 0.98, 1.435, -0.26],
    top: 1.52,
    length: 4.0,
    width: 1.79,
    wheelR: 0.33,
    wheelZ: 1.28,
  },
  {
    // Hatch / crossover
    body: [
      [-2.0, 0.4],
      [-2.0, 0.92],
      [-1.85, 1.02],
      [-1.2, 1.06],
      [1.2, 1.04],
      [1.78, 0.96],
      [2.02, 0.78],
      [2.02, 0.46],
      [1.88, 0.34],
      [-1.85, 0.34],
    ],
    cabin: [
      [-1.82, 1.02],
      [-1.58, 1.62],
      [-0.3, 1.68],
      [0.48, 1.56],
      [1.0, 1.02],
    ],
    roof: [1.46, 0.07, 1.25, 1.655, -0.58],
    top: 1.74,
    length: 4.0,
    width: 1.84,
    wheelR: 0.36,
    wheelZ: 1.26,
  },
  {
    // Pickup / utility
    body: [
      [-2.05, 0.42],
      [-2.05, 0.94],
      [-1.9, 1.02],
      [-0.35, 1.04],
      [1.2, 1.04],
      [1.78, 0.96],
      [2.02, 0.78],
      [2.02, 0.46],
      [1.88, 0.34],
      [-1.85, 0.34],
    ],
    cabin: [
      [-0.28, 1.02],
      [-0.12, 1.58],
      [0.42, 1.62],
      [0.98, 1.02],
    ],
    roof: [1.46, 0.07, 0.62, 1.595, 0.16],
    bed: [1.52, 0.1, 1.5, 0, 1.06, -1.18],
    top: 1.68,
    length: 4.0,
    width: 1.86,
    wheelR: 0.36,
    wheelZ: 1.26,
  },
  {
    // Van / minibus
    body: [
      [-2.1, 0.4],
      [-2.1, 1.12],
      [-1.95, 1.22],
      [-1.1, 1.26],
      [1.25, 1.22],
      [1.85, 1.05],
      [2.1, 0.82],
      [2.1, 0.46],
      [1.94, 0.34],
      [-1.88, 0.34],
    ],
    cabin: [
      [-1.98, 1.2],
      [-1.88, 1.84],
      [-0.75, 1.9],
      [0.62, 1.84],
      [1.32, 1.2],
    ],
    roof: [1.75, 0.07, 1.5, 1.875, -0.58],
    top: 1.94,
    length: 4.2,
    width: 1.9,
    wheelR: 0.36,
    wheelZ: 1.36,
  },
];

function createCar(colorHex, opts) {
  const g = new THREE.Group();
  const wheels = [];
  const variant = CAR_VARIANTS[(opts.variant ?? Math.abs(colorHex) ?? 0) % CAR_VARIANTS.length];
  const body = paint(colorHex);
  const trim = trimMat();
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xc92a22, toneMapped: false });
  profileMesh(g, variant.body, variant.width, body, 0.06);
  profileMesh(g, variant.cabin, variant.width - 0.22, glassMat(), 0.04);
  // Roof skin in body colour
  addBox(g, body, variant.roof[0], variant.roof[1], variant.roof[2], 0, variant.roof[3], variant.roof[4]);
  if (variant.bed) addBox(g, trim, ...variant.bed);
  // Bumpers, sill and mirrors
  addBox(g, trim, variant.width + 0.02, 0.16, 0.18, 0, 0.45, variant.length / 2 + 0.01);
  addBox(g, trim, variant.width + 0.02, 0.18, 0.18, 0, 0.48, -variant.length / 2 - 0.01);
  addBox(g, trim, variant.width + 0.03, 0.13, variant.length * 0.82, 0, 0.31, 0);
  for (const sx of [-1, 1]) {
    addBox(g, body, 0.16, 0.09, 0.22, sx * (variant.width / 2 + 0.08), 1.04, 0.62);
    // B-pillar on the side glazing and chrome door handle
    addBox(g, trim, 0.045, 0.44, 0.12, sx * (variant.width / 2 - 0.1), 1.22, -0.18);
    addBox(g, chromeMat(), 0.035, 0.035, 0.2, sx * (variant.width / 2 + 0.005), 0.88, 0.15);
    addWheel(g, variant.wheelR, 0.24, sx * (variant.width / 2 - 0.02), variant.wheelZ, wheels);
    addWheel(g, variant.wheelR, 0.24, sx * (variant.width / 2 - 0.02), -variant.wheelZ, wheels);
    // dark wheel-arch flares
    for (const wz of [variant.wheelZ, -variant.wheelZ]) {
      addBox(g, trim, 0.07, 0.2, 0.88, sx * (variant.width / 2 + 0.01), variant.wheelR + 0.06, wz);
    }
  }
  // Lamps, plate and chrome strip
  const indicatorMats = [];
  const indicatorsPos = [];
  const indicatorsNeg = [];
  for (const sx of [-0.54, 0.54]) {
    addBox(g, headLampMat, 0.34, 0.1, 0.07, sx, 0.74, variant.length / 2 + 0.02);
    addBox(g, tailMat, 0.36, 0.1, 0.07, sx, 0.82, -variant.length / 2 - 0.02);
  }
  for (const sx of [-1, 1]) {
    const indMat = new THREE.MeshBasicMaterial({ color: 0xffb020, toneMapped: false });
    indicatorMats.push(indMat);
    for (const iz of [variant.length / 2 + 0.035, -variant.length / 2 - 0.035]) {
      const ind = addBox(g, indMat, 0.14, 0.07, 0.05, sx * (variant.width / 2 - 0.12), 0.75, iz);
      ind.visible = false;
      (sx > 0 ? indicatorsPos : indicatorsNeg).push(ind);
    }
  }
  addBox(g, chromeMat(), 0.72, 0.035, 0.03, 0, 0.62, -variant.length / 2 - 0.045);
  addBox(g, whiteMat(), 0.38, 0.11, 0.03, 0, 0.56, -variant.length / 2 - 0.04);
  addBox(g, whiteMat(), 0.38, 0.11, 0.03, 0, 0.53, variant.length / 2 + 0.045);
  addBox(g, trim, 0.82, 0.1, 0.05, 0, 0.62, variant.length / 2 + 0.04);
  if (opts.halos) addHeadlightBeam(g, variant.width * 1.35, 4.6, variant.length / 2 - 0.1);
  if (opts.halos) {
    addHalos(
      g,
      [
        [-0.54, 0.74, variant.length / 2 + 0.1, 0xffe2a8, 1.0],
        [0.54, 0.74, variant.length / 2 + 0.1, 0xffe2a8, 1.0],
        [-0.54, 0.82, -variant.length / 2 - 0.1, 0xff3a2a, 0.7],
        [0.54, 0.82, -variant.length / 2 - 0.1, 0xff3a2a, 0.7],
      ],
      opts.haloScale,
    );
  }
  if (opts.blob) g.add(makeBlobShadow(2.5, 5.0));
  return {
    group: g,
    top: variant.top,
    length: variant.length,
    width: variant.width,
    wheels,
    brakeMat: tailMat,
    indicators: { pos: indicatorsPos, neg: indicatorsNeg, posMat: indicatorMats[1], negMat: indicatorMats[0] },
  };
}

function createMoto(colorHex, opts) {
  const g = new THREE.Group();
  const wheels = [];
  const body = paint(colorHex);
  const dark = trimMat();
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xc92a22, toneMapped: false });
  const rider = opts.riderColor
    ? stdMat(`rider-${opts.riderColor}`, { color: opts.riderColor, roughness: 0.8, metalness: 0.05 })
    : suitMat();
  profileMesh(
    g,
    [
      [-0.78, 0.56],
      [-0.5, 0.78],
      [0.06, 0.84],
      [0.52, 0.78],
      [0.86, 0.7],
      [0.82, 0.52],
      [0.38, 0.44],
      [-0.5, 0.44],
    ],
    0.3,
    body,
    0.04,
  );
  addBox(g, dark, 0.34, 0.09, 0.6, 0, 0.84, -0.32);
  addBox(g, dark, 0.08, 0.56, 0.08, 0, 0.86, 0.62);
  addBox(g, dark, 0.66, 0.045, 0.05, 0, 1.14, 0.62);
  addWheel(g, 0.3, 0.13, 0, 0.66, wheels);
  addWheel(g, 0.3, 0.13, 0, -0.64, wheels);
  // Rider
  for (const sx of [-1, 1]) {
    addBox(g, suitMat(), 0.14, 0.42, 0.2, sx * 0.23, 0.74, 0.04);
    addBox(g, rider, 0.11, 0.36, 0.12, sx * 0.29, 1.22, 0.28).rotation.x = -0.85;
  }
  addBox(g, rider, 0.46, 0.56, 0.33, 0, 1.16, -0.1);
  const head = new THREE.Mesh(headSphere, opts.helmet === false ? skinMat() : helmetMat());
  head.position.set(0, 1.61, -0.07);
  head.castShadow = true;
  g.add(head);
  if (opts.helmet === false) {
    addBox(g, hairMat(), 0.3, 0.11, 0.3, 0, 1.76, -0.1);
    addBox(g, hairMat(), 0.32, 0.2, 0.1, 0, 1.65, -0.23);
  } else {
    addBox(g, glassMat(), 0.25, 0.1, 0.08, 0, 1.63, 0.1);
  }
  addBox(g, headLampMat, 0.14, 0.11, 0.05, 0, 0.82, 0.88);
  addBox(g, tailMat, 0.14, 0.09, 0.05, 0, 0.78, -0.82);
  if (opts.halos) {
    addHeadlightBeam(g, 0.9, 3.0, 0.75);
    addHalos(
      g,
      [
        [0, 0.82, 0.96, 0xffe2a8, 0.85],
        [0, 0.78, -0.9, 0xff3a2a, 0.55],
      ],
      opts.haloScale,
    );
  }
  if (opts.blob) {
    const blob = makeBlobShadow(1.2, 2.3);
    blob.position.set(0, 0.03, 0.0);
    g.add(blob);
  }
  return { group: g, top: 1.95, length: 1.85, width: 0.72, wheels, brakeMat: tailMat };
}

function createBus(colorHex, opts) {
  const g = new THREE.Group();
  const wheels = [];
  const body = paint(colorHex);
  const white = whiteMat();
  const glass = glassMat();
  const trim = trimMat();
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xc92a22, toneMapped: false });
  profileMesh(
    g,
    [
      [-3.18, 0.42],
      [-3.18, 2.68],
      [-2.92, 2.92],
      [2.62, 2.92],
      [3.14, 2.56],
      [3.18, 0.5],
      [2.88, 0.32],
      [-2.9, 0.32],
    ],
    2.14,
    body,
    0.09,
  );
  addBox(g, white, 2.17, 0.16, 6.3, 0, 0.5, 0);
  addBox(g, trim, 2.17, 0.16, 6.2, 0, 0.37, 0);
  addBox(g, white, 1.9, 0.14, 4.4, 0, 3.0, -0.3); // roof AC unit
  // Side glazing bands
  for (const sx of [-1, 1]) {
    addBox(g, glass, 0.04, 0.78, 5.1, sx * 1.075, 1.86, -0.22);
    addBox(g, trim, 0.05, 0.06, 5.2, sx * 1.08, 1.42, -0.22);
    addWheel(g, 0.46, 0.3, sx * 0.98, 2.0, wheels);
    addWheel(g, 0.46, 0.3, sx * 0.98, -2.0, wheels);
  }
  addBox(g, glass, 1.86, 0.82, 0.06, 0, 1.78, 3.16);
  addBox(g, glass, 1.8, 0.68, 0.06, 0, 1.82, -3.18);
  addBox(g, signLampMat, 1.25, 0.22, 0.05, 0, 2.44, 3.14);
  addBox(g, trim, 2.15, 0.22, 0.16, 0, 0.46, 3.18);
  addBox(g, trim, 2.15, 0.24, 0.16, 0, 0.46, -3.19);
  for (const sx of [-0.68, 0.68]) {
    addBox(g, headLampMat, 0.36, 0.14, 0.06, sx, 0.72, 3.2);
    addBox(g, tailMat, 0.32, 0.14, 0.06, sx, 0.74, -3.21);
  }
  // Mirrors
  for (const sx of [-1, 1]) {
    addBox(g, trim, 0.08, 0.32, 0.16, sx * 1.24, 2.0, 3.02);
    addBox(g, trim, 0.22, 0.06, 0.06, sx * 1.14, 2.12, 3.02);
  }
  if (opts.halos) addHeadlightBeam(g, 3.1, 6.0, 3.12);
  if (opts.halos) {
    addHalos(
      g,
      [
        [-0.68, 0.72, 3.28, 0xffe2a8, 1.15],
        [0.68, 0.72, 3.28, 0xffe2a8, 1.15],
        [-0.68, 0.74, -3.3, 0xff3a2a, 0.8],
        [0.68, 0.74, -3.3, 0xff3a2a, 0.8],
      ],
      opts.haloScale,
    );
  }
  if (opts.blob) g.add(makeBlobShadow(3.0, 7.4));
  return { group: g, top: 3.05, length: 6.4, width: 2.2, wheels, brakeMat: tailMat };
}

function createTruck(colorHex, opts) {
  const g = new THREE.Group();
  const wheels = [];
  const cab = paint(colorHex);
  const cargo = cargoMat();
  const glass = glassMat();
  const trim = trimMat();
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xc92a22, toneMapped: false });
  // Chassis
  addBox(g, trim, 1.86, 0.26, 6.5, 0, 0.56, 0);
  // Cargo box with chamfered silhouette
  profileMesh(
    g,
    [
      [-3.36, 0.62],
      [-3.36, 2.92],
      [-3.2, 3.1],
      [0.82, 3.1],
      [0.98, 2.92],
      [0.98, 0.62],
    ],
    2.2,
    cargo,
    0.07,
  );
  // Roof rail + ribs
  addBox(g, whiteMat(), 1.92, 0.08, 4.1, 0, 3.14, -1.19);
  for (const z of [-2.8, -2.0, -1.2, -0.4, 0.4]) {
    addBox(g, trim, 2.21, 0.05, 0.06, 0, 1.9, z);
  }
  // Cab
  profileMesh(
    g,
    [
      [1.12, 0.45],
      [1.12, 2.62],
      [1.42, 2.96],
      [3.02, 2.96],
      [3.3, 2.56],
      [3.3, 0.56],
      [3.02, 0.35],
      [1.12, 0.35],
    ],
    2.04,
    cab,
    0.07,
  );
  addBox(g, glass, 1.82, 0.62, 0.06, 0, 1.86, 3.27);
  for (const sx of [-1, 1]) {
    addBox(g, glass, 0.04, 0.56, 0.86, sx * 1.035, 1.86, 2.62);
    addWheel(g, 0.46, 0.3, sx * 0.97, 2.22, wheels);
    addWheel(g, 0.46, 0.3, sx * 0.97, -1.9, wheels);
    addWheel(g, 0.46, 0.3, sx * 0.97, -2.75, wheels);
  }
  addBox(g, trim, 2.12, 0.2, 0.18, 0, 0.5, 3.24);
  addBox(g, trim, 2.12, 0.2, 0.18, 0, 0.52, -3.38);
  addBox(g, chromeMat(), 1.1, 0.16, 0.06, 0, 1.08, 3.33);
  for (const sx of [-0.68, 0.68]) {
    addBox(g, headLampMat, 0.34, 0.14, 0.06, sx, 0.8, 3.29);
    addBox(g, tailMat, 0.3, 0.13, 0.06, sx, 0.78, -3.4);
  }
  for (const sx of [-1, 1]) {
    addBox(g, trim, 0.08, 0.34, 0.16, sx * 1.18, 2.05, 3.1);
    addBox(g, trim, 0.22, 0.06, 0.06, sx * 1.08, 2.17, 3.1);
  }
  if (opts.halos) addHeadlightBeam(g, 3.2, 6.4, 3.2);
  if (opts.halos) {
    addHalos(
      g,
      [
        [-0.68, 0.8, 3.36, 0xffe2a8, 1.15],
        [0.68, 0.8, 3.36, 0xffe2a8, 1.15],
        [-0.68, 0.78, -3.48, 0xff3a2a, 0.85],
        [0.68, 0.78, -3.48, 0xff3a2a, 0.85],
      ],
      opts.haloScale,
    );
  }
  if (opts.blob) {
    const blob = makeBlobShadow(3.1, 7.8);
    blob.position.set(0, 0.03, -0.2);
    g.add(blob);
  }
  return { group: g, top: 3.18, length: 6.8, width: 2.22, wheels, brakeMat: tailMat };
}

/* createVehicle("car" | "moto" | "bus" | "truck", colorHex, options)
   options: { halos = true, haloScale = 1, blob = false, shadow = false,
              helmet (moto), riderColor (moto), variant (car) } */
export function createVehicle(kind, colorHex, options = {}) {
  const opts = {
    halos: options.halos !== false,
    haloScale: options.haloScale ?? 1,
    blob: Boolean(options.blob),
    shadow: Boolean(options.shadow),
    helmet: options.helmet !== false,
    riderColor: options.riderColor,
    variant: options.variant,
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

  // Expose per-vehicle brake glow sprites and headlight beams with independent
  // materials so scenes can drive them without touching shared resources.
  built.brakeGlows = [];
  built.beams = [];
  if (opts.halos) {
    built.group.traverse((child) => {
      if (child.isSprite && child.material?.color?.getHex() === 0xff3a2a) {
        child.material = child.material.clone();
        child.userData.baseOpacity = child.material.opacity;
        child.material.opacity = 0;
        child.visible = false;
        built.brakeGlows.push(child);
      } else if (child.isMesh && child.userData.beam) {
        built.beams.push(child);
      }
    });
  }
  return built;
}

/* ---------- Palms ---------- */

const frondGeoCache = new Map();
export function makeFrondGeometry(length = 3.0, width = 0.62, segments = 7) {
  const key = `${length}-${width}-${segments}`;
  if (frondGeoCache.has(key)) return frondGeoCache.get(key);
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const y = t * length;
    const z = t * t * 1.15;
    const w = width * Math.sin(Math.PI * Math.min(1, 0.14 + t * 0.86)) * (1 - 0.18 * t) + 0.02;
    positions.push(-w / 2, y, z, w / 2, y, z);
    uvs.push(0, t, 1, t);
    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  frondGeoCache.set(key, geo);
  return geo;
}

const palmTrunkGeo = new THREE.CylinderGeometry(0.13, 0.25, 1, 9);
const coconutGeo = new THREE.SphereGeometry(0.15, 8, 6);
const trunkMatCache = new Map();
const leafMatCache = new Map();
function leafMat(color) {
  if (!leafMatCache.has(color)) {
    leafMatCache.set(
      color,
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.85,
        metalness: 0.0,
        side: THREE.DoubleSide,
        envMapIntensity: 0.6,
      }),
    );
  }
  return leafMatCache.get(color);
}
function trunkMat(color) {
  if (!trunkMatCache.has(color)) {
    const tex = createTrunkTexture(color);
    trunkMatCache.set(
      color,
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0.0 }),
    );
  }
  return trunkMatCache.get(color);
}
function createTrunkTexture(color) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#" + color.toString(16).padStart(6, "0");
  ctx.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 12) {
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(0, y, 64, 3);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(0, y + 3, 64, 2);
  }
  for (let i = 0; i < 160; i++) {
    const x = (i * 37) % 64;
    const y = (i * 97) % 256;
    ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.1)";
    ctx.fillRect(x, y, 1, 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/* createPalm({ scale, trunkColor, leafColors, rnd }) -> { group, crown } */
export function createPalm({ scale = 1, trunkColor = 0x6b5138, leafColors = [0x16583e, 0x22774f], rnd = Math.random } = {}) {
  const group = new THREE.Group();
  const height = 4.8 * scale;
  const trunk = new THREE.Mesh(palmTrunkGeo, trunkMat(trunkColor));
  trunk.scale.set(scale, height, scale);
  trunk.position.y = height / 2;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);
  const crown = new THREE.Group();
  crown.position.y = height - 0.06 * scale;
  group.add(crown);
  const mats = leafColors.map((c) => leafMat(c));
  const frondGeo = makeFrondGeometry(3.0, 0.68, 7);
  // Two rings: outer drooping, inner more upright
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(frondGeo, mats[i % mats.length]);
    leaf.scale.set(scale * (0.95 + rnd() * 0.2), scale * (0.92 + rnd() * 0.22), scale * (0.92 + rnd() * 0.18));
    leaf.rotation.set(1.02 + rnd() * 0.2, (i / 7) * Math.PI * 2 + rnd() * 0.2, 0, "YXZ");
    leaf.castShadow = true;
    crown.add(leaf);
  }
  for (let i = 0; i < 5; i++) {
    const leaf = new THREE.Mesh(frondGeo, mats[(i + 1) % mats.length]);
    leaf.scale.set(scale * 0.8, scale * (0.74 + rnd() * 0.16), scale * 0.76);
    leaf.rotation.set(0.52 + rnd() * 0.15, (i / 5) * Math.PI * 2 + 0.55, 0, "YXZ");
    leaf.castShadow = true;
    crown.add(leaf);
  }
  const nutMat = stdMat("coconut", { color: 0x4b3421, roughness: 0.95 });
  for (let i = 0; i < 3; i++) {
    const nut = new THREE.Mesh(coconutGeo, nutMat);
    const a = (i / 3) * Math.PI * 2;
    nut.position.set(Math.cos(a) * 0.24 * scale, -0.1 * scale, Math.sin(a) * 0.24 * scale);
    crown.add(nut);
  }
  return { group, crown };
}

/* Small palm-like sphere foliage helper (kept for compatibility). */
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

export { unitBox, mirrorCap };
