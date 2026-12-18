/* Conceptual scene: illustrative coastal city intersection with traffic lights,
   pedestrians, red-light running, speeding, a helmetless motorcyclist and
   simulated plate readings.

   IMPORTANT: this scene shows features that are NOT implemented in the current
   prototype. All data, plates and events are simulated and the UI labels this
   scene as "Conceptual · aún no implementado". Loaded on demand by scene.js. */

import * as THREE from "./assets/vendor/three/three.module.min.js";
import {
  PALETTE,
  createVehicle,
  createPalm,
  makeGlowSprite,
  unitBox,
} from "./scene-vehicles.js";
import { createEnvMap, createSkyDome, normalMapFromCanvas } from "./scene-env.js";
import { createTrackingOverlay } from "./scene-overlay.js";
import { createSceneRuntime } from "./scene-runtime.js";
import { createPostFX } from "./scene-postfx.js";
import { postfxProfileFor, qualityPixelRatioCap, qualityState } from "./scene-quality.js";

/* Deterministic procedural textures are generated once and reused when the
   scene is recreated (concept is discarded on every switch). Three re-uploads
   canvas textures to a fresh context automatically. */
const texCache = new Map();
function cachedTexture(key, make) {
  if (!texCache.has(key)) texCache.set(key, make());
  return texCache.get(key);
}

export function createConceptScene({ canvas, chipsEl, hero, onReady, onContextLost }) {
  const params = new URLSearchParams(window.location.search);
  const captureMode = params.has("capture");
  const mobileQuery = window.matchMedia("(max-width: 760px)");
  let isMobile = mobileQuery.matches;
  const sceneEl = canvas.parentElement;

  let seed = 48217;
  const rnd = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  /* ---------- Intersection constants ---------- */
  const ROAD_HALF = 5.0;
  const STOP = 7.7;
  const ROUTE = 48;
  const SPAN = ROUTE * 2;
  const CROSS = 6.2;
  const PED_END = 6.15;
  const EW_GREEN = 6.5;
  const EW_YELLOW = 8.0;
  const NS_GREEN = 8.6;
  const NS_YELLOW = 15.1;
  const NS_YELLOW_END = 16.6;
  const CYCLE = 17.2;

  const ewSignal = (t) => {
    const p = ((t % CYCLE) + CYCLE) % CYCLE;
    if (p < EW_GREEN) return "green";
    if (p < EW_YELLOW) return "yellow";
    return "red";
  };
  const nsSignal = (t) => {
    const p = ((t % CYCLE) + CYCLE) % CYCLE;
    if (p < NS_GREEN) return "red";
    if (p < NS_YELLOW) return "green";
    if (p < NS_YELLOW_END) return "yellow";
    return "red";
  };
  const phaseOf = (t) => ((t % CYCLE) + CYCLE) % CYCLE;

  /* ---------- Renderer ---------- */
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
    stencil: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const useShadows = !isMobile;
  const shadowSize = isMobile ? 0 : window.innerWidth < 1024 ? 1024 : 2048;
  if (useShadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  function canvasTexture(width, height, draw, repeat = [1, 1], repeatY = true) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    draw(c.getContext("2d"), width, height);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = repeatY ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = repeatY ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
    tex.anisotropy = maxAniso;
    return tex;
  }


  const scene = new THREE.Scene();
  const skyDome = createSkyDome("concept", 200);
  scene.add(skyDome.mesh);
  scene.fog = new THREE.FogExp2(0x5a445c, 0.0068);
  const envMap = createEnvMap(renderer, "concept");
  scene.environment = envMap;
  scene.environmentIntensity = 0.85;

  /* ---------- Ground / road textures ---------- */
  const asphaltTex = cachedTexture("concept-asphalt", () => canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#242b35";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1700; i++) {
        const bright = rnd() > 0.54;
        ctx.fillStyle = bright
          ? `rgba(255,255,255,${0.02 + rnd() * 0.06})`
          : `rgba(0,0,0,${0.04 + rnd() * 0.12})`;
        ctx.fillRect(rnd() * w, rnd() * h, 0.6 + rnd() * 1.4, 0.6 + rnd() * 1.4);
      }
      ctx.strokeStyle = "rgba(8,11,16,0.3)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        let x = rnd() * w;
        let y = rnd() * h;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let k = 0; k < 4; k++) {
          x += (rnd() - 0.5) * 44;
          y += 22 + rnd() * 40;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
    [10, 10],
  ));

  const sidewalkTex = cachedTexture("concept-sidewalk", () => canvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = "#666d78";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) {
        ctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.09)";
        ctx.fillRect(rnd() * w, rnd() * h, 1.6, 1.6);
      }
      ctx.strokeStyle = "rgba(22,26,34,0.45)";
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
    },
    [14, 14],
  ));

  const poolTex = cachedTexture("concept-pool", () => canvasTexture(
    128,
    128,
    (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      g.addColorStop(0, "rgba(255,198,128,0.58)");
      g.addColorStop(0.5, "rgba(255,166,96,0.18)");
      g.addColorStop(1, "rgba(255,150,90,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
    [1, 1],
  ));

  /* ---------- Camera ---------- */
  // Three CCTV-style presets: default corner view, overhead view and a
  // street-level pedestrian angle. Transitions are eased in applyCamera().
  const CAM_PRESETS = [
    {
      name: "Cruce",
      pos: new THREE.Vector3(18.4, 8.6, 24.6),
      target: new THREE.Vector3(-2.2, 2.0, -2.2),
      compactPos: new THREE.Vector3(20.0, 12.4, 29.5),
      compactTarget: new THREE.Vector3(0.0, 1.2, -1.4),
    },
    {
      name: "Cenital",
      pos: new THREE.Vector3(0.6, 33.0, -4.5),
      target: new THREE.Vector3(0.0, 0.0, -7.0),
      compactPos: new THREE.Vector3(0.6, 35.0, -1.5),
      compactTarget: new THREE.Vector3(0.0, 0.0, -7.0),
    },
    {
      name: "Peatón",
      pos: new THREE.Vector3(13.8, 2.5, 13.2),
      target: new THREE.Vector3(-0.8, 1.4, -5.8),
      compactPos: new THREE.Vector3(12.8, 2.7, 11.8),
      compactTarget: new THREE.Vector3(0.0, 1.2, -5.2),
    },
  ];
  let camIndex = 0;
  const camPos = CAM_PRESETS[0].pos.clone();
  const camTarget = CAM_PRESETS[0].target.clone();
  const camera = new THREE.PerspectiveCamera(37, 16 / 9, 0.1, 260);
  const trackingCanvas = sceneEl.querySelector("[data-scene-tracking]");
  const overlay = trackingCanvas
    ? createTrackingOverlay({ canvas: trackingCanvas, sceneEl, camera })
    : null;
  const postfx = createPostFX(renderer, {
    enabled: true,
    supports: () => postfxProfileFor(qualityState.profile, window.innerWidth) !== "off",
    profile: captureMode
      ? "high"
      : postfxProfileFor(qualityState.profile, window.innerWidth),
    bloom: 0.68,
    threshold: 0.6,
  });

  /* ---------- Lights ---------- */
  const hemi = new THREE.HemisphereLight(0x9fa8ff, 0x2b2438, 0.65);
  scene.add(hemi);
  const keyLight = new THREE.DirectionalLight(0xffa678, 2.75);
  keyLight.position.set(-22, 11, -18);
  keyLight.target.position.set(0, 0, 0);
  scene.add(keyLight);
  scene.add(keyLight.target);
  if (useShadows) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    const sc = keyLight.shadow.camera;
    sc.left = -30;
    sc.right = 30;
    sc.top = 28;
    sc.bottom = -28;
    sc.near = 1;
    sc.far = 100;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.03;
  }
  const fill = new THREE.DirectionalLight(0x6f9cff, 0.42);
  fill.position.set(18, 14, 24);
  scene.add(fill);

  /* ---------- Small helpers ---------- */
  const matCache = new Map();
  function mat(color, roughness = 0.86, metalness = 0.05) {
    const key = `${color}-${roughness}-${metalness}`;
    if (!matCache.has(key)) {
      matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness }));
    }
    return matCache.get(key);
  }
  function basicMat(color, opacity = 1, transparent = false) {
    const key = `b-${color}-${opacity}-${transparent}`;
    if (!matCache.has(key)) {
      matCache.set(key, new THREE.MeshBasicMaterial({ color, opacity, transparent, depthWrite: !transparent, toneMapped: false }));
    }
    return matCache.get(key);
  }
  function box(parent, w, h, d, material, x, y, z) {
    const mesh = new THREE.Mesh(unitBox, material);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  function plane(parent, w, h, material, x, y, z, rotX = -Math.PI / 2, rotY = 0) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.rotation.set(rotX, rotY, 0, "YXZ");
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  /* ---------- Ground, roads, sidewalks ---------- */
  plane(scene, 260, 260, mat(0x1b222e, 0.98, 0.0), 0, -0.07, -20);
  const asphaltNormal = cachedTexture("concept-asphalt-normal", () => normalMapFromCanvas(
    renderer,
    (ctx, w, h) => {
      ctx.fillStyle = "#808080";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1800; i++) {
        const v = rnd() > 0.5 ? 190 : 70;
        ctx.fillStyle = `rgba(${v},${v},${v},0.25)`;
        ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
      }
    },
      256,
      1.5,
      [10, 10],
    ),
  );
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    normalMap: asphaltNormal,
    normalScale: new THREE.Vector2(0.38, 0.38),
    color: 0xe8eef7,
    roughness: 0.34,
    metalness: 0.18,
    envMapIntensity: 1.25,
  });
  plane(scene, 116, ROAD_HALF * 2, roadMat, 0, 0, 0);
  plane(scene, ROAD_HALF * 2, 92, roadMat, 0, 0.008, -12);

  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    color: 0xb9c0cb,
    roughness: 0.55,
    metalness: 0.06,
    envMapIntensity: 0.75,
  });
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    box(scene, 30, 0.28, 30, sidewalkMat, sx * 20.05, 0, sz * 20.05);
  }
  // Wet-road puddles reflecting the dusk sky and signals
  {
    const puddleGeo = new THREE.CircleGeometry(1, 22);
    const puddleMat = new THREE.MeshStandardMaterial({
      color: 0x101a26,
      roughness: 0.05,
      metalness: 0.55,
      envMapIntensity: 1.9,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    for (const [x, z, sx, sz] of [
      [17, 2.3, 2.6, 1.0],
      [-15, -2.4, 2.2, 0.9],
      [2.8, 18, 1.0, 2.4],
      [-2.6, -16, 0.9, 2.1],
      [27, -3.1, 2.0, 0.8],
      [-26, 3.2, 1.9, 0.85],
    ]) {
      const p = new THREE.Mesh(puddleGeo, puddleMat);
      p.rotation.x = -Math.PI / 2;
      p.position.set(x, 0.05, z);
      p.scale.set(sx, sz, 1);
      p.renderOrder = 1;
      scene.add(p);
    }
  }
  // Street-level curb strips
  const curbMat = mat(0x8b929d, 0.86, 0.05);
  for (const s of [-1, 1]) {
    for (const zSide of [-1, 1]) {
      box(scene, 30, 0.2, 0.24, curbMat, s * 20.05, 0.1, zSide * 5.08);
    }
    for (const xSide of [-1, 1]) {
      box(scene, 0.24, 0.2, 30, curbMat, xSide * 5.08, 0.1, s * 20.05);
    }
  }

  /* ---------- Lane markings, stop lines, crosswalks ---------- */
  const yellowMat = basicMat(0xe6b93f, 0.84, true);
  const whiteMat = basicMat(0xe8edf2, 0.9, true);
  const paleMat = basicMat(0xdfe6ee, 0.62, true);

  // Double yellow center lines (outside the intersection box)
  for (const off of [-0.13, 0.13]) {
    for (const dir of [-1, 1]) {
      plane(scene, 47, 0.1, yellowMat, dir * (9.0 + 23.5), 0.022, off);
      plane(scene, 0.1, 47, yellowMat, off, 0.03, dir * (9.0 + 23.5));
    }
  }

  // Dashed lane dividers between inner and outer lanes
  {
    const dashGeo = new THREE.PlaneGeometry(1, 1);
    dashGeo.rotateX(-Math.PI / 2);
    const positions = [];
    for (const lane of [-2.5, 2.5]) {
      for (let x = -52; x <= 52; x += 4.4) {
        if (Math.abs(x) < 9.6) continue;
        positions.push([x, 0.024, lane, 1.9, 0.11]);
      }
      for (let z = -52; z <= 28; z += 4.4) {
        if (Math.abs(z) < 9.6) continue;
        positions.push([lane, 0.032, z, 0.11, 1.9]);
      }
    }
    const dashes = new THREE.InstancedMesh(dashGeo, paleMat, positions.length);
    const d = new THREE.Object3D();
    positions.forEach(([x, y, z, sx, sz], i) => {
      d.position.set(x, y, z);
      d.scale.set(sx, sz, 1);
      d.updateMatrix();
      dashes.setMatrixAt(i, d.matrix);
    });
    dashes.instanceMatrix.needsUpdate = true;
    scene.add(dashes);
  }

  // Stop lines on incoming lanes only
  plane(scene, 0.44, 4.5, whiteMat, -STOP, 0.036, 2.5);
  plane(scene, 0.44, 4.5, whiteMat, STOP, 0.036, -2.5);
  plane(scene, 4.5, 0.44, whiteMat, -2.5, 0.04, -STOP);
  plane(scene, 4.5, 0.44, whiteMat, 2.5, 0.042, STOP);

  // Zebra crosswalks on all four approaches
  {
    const stripeGeo = new THREE.PlaneGeometry(1, 1);
    stripeGeo.rotateX(-Math.PI / 2);
    const stripes = [];
    for (let i = 0; i < 9; i++) {
      const off = -4.4 + i * 1.1;
      for (const s of [-1, 1]) {
        stripes.push([off, s * CROSS, 0.62, 2.1]); // across the NS road
        stripes.push([s * CROSS, off, 2.1, 0.62]); // across the EW road
      }
    }
    const crossMesh = new THREE.InstancedMesh(stripeGeo, whiteMat, stripes.length);
    const d = new THREE.Object3D();
    stripes.forEach(([x, z, sx, sz], i) => {
      d.position.set(x, 0.038, z);
      d.scale.set(sx, sz, 1);
      d.updateMatrix();
      crossMesh.setMatrixAt(i, d.matrix);
    });
    crossMesh.instanceMatrix.needsUpdate = true;
    scene.add(crossMesh);
  }

  /* ---------- Buildings with lit windows ---------- */
  const BASE_Y = 0.14;
  const bodyMats = [
    mat(0x2e3648, 0.9, 0.05),
    mat(0x3b3040, 0.9, 0.05),
    mat(0x283b41, 0.9, 0.05),
    mat(0x3f3a52, 0.9, 0.05),
  ];
  const roofMat = mat(0x1a2030, 0.92, 0.05);
  const shopWarm = basicMat(0xffb770, 0.8, true);
  const shopCool = basicMat(0x7fd8e8, 0.62, true);
  const shopTeal = basicMat(0x66e0c2, 0.58, true);
  const awningMats = [mat(0x7a2b2b, 0.85, 0.05), mat(0x1f4a63, 0.85, 0.05), mat(0x4a3566, 0.85, 0.05)];
  const windowItems = [];

  function addBuilding(x, z, w, d, h, variant, faces) {
    box(scene, w, h, d, bodyMats[variant % 4], x, BASE_Y + h / 2, z);
    box(scene, w + 0.34, 0.24, d + 0.34, roofMat, x, BASE_Y + h + 0.1, z);
    box(scene, 1.5, 0.95, 1.25, roofMat, x + w * 0.2, BASE_Y + h + 0.68, z - d * 0.16);
    box(scene, 0.34, 0.8, 0.34, roofMat, x - w * 0.24, BASE_Y + h + 0.6, z + d * 0.18);

    for (const face of faces) {
      const alongX = face.endsWith("x"); // wall whose normal is ±X
      const span = alongX ? d : w;
      const cols = Math.max(2, Math.floor((span - 1.3) / 1.5));
      const spacing = (span - 1.3) / cols;
      const rows = Math.max(2, Math.floor((h - 2.6) / 1.85));
      const shop = face === "+x" || face === "+z" ? (variant % 3 === 0 ? shopWarm : variant % 3 === 1 ? shopCool : shopTeal) : shopWarm;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const off = -((cols - 1) * spacing) / 2 + c * spacing;
          const wy = BASE_Y + 2.15 + r * 1.85;
          if (wy > BASE_Y + h - 0.9) continue;
          if (face === "+x") windowItems.push({ x: x + w / 2 + 0.035, y: wy, z: z + off, ry: Math.PI / 2 });
          else if (face === "-x") windowItems.push({ x: x - w / 2 - 0.035, y: wy, z: z + off, ry: -Math.PI / 2 });
          else if (face === "+z") windowItems.push({ x: x + off, y: wy, z: z + d / 2 + 0.035, ry: 0 });
          else windowItems.push({ x: x + off, y: wy, z: z - d / 2 - 0.035, ry: Math.PI });
        }
      }
      // Ground-floor storefront strip
      const sw = span * 0.7;
      const sy = BASE_Y + 0.95;
      const aw = awningMats[variant % awningMats.length];
      if (face === "+x") {
        plane(scene, sw, 1.15, shop, x + w / 2 + 0.04, sy, z, 0, Math.PI / 2);
        box(scene, 0.34, 0.1, sw + 0.25, aw, x + w / 2 + 0.15, BASE_Y + 1.62, z);
      } else if (face === "-x") {
        plane(scene, sw, 1.15, shop, x - w / 2 - 0.04, sy, z, 0, -Math.PI / 2);
        box(scene, 0.34, 0.1, sw + 0.25, aw, x - w / 2 - 0.15, BASE_Y + 1.62, z);
      } else if (face === "+z") {
        plane(scene, sw, 1.15, shop, x, sy, z + d / 2 + 0.04, 0, 0);
        box(scene, sw + 0.25, 0.1, 0.34, aw, x, BASE_Y + 1.62, z + d / 2 + 0.15);
      } else {
        plane(scene, sw, 1.15, shop, x, sy, z - d / 2 - 0.04, 0, Math.PI);
        box(scene, sw + 0.25, 0.1, 0.34, aw, x, BASE_Y + 1.62, z - d / 2 - 0.15);
      }
    }
    // Cornice band, vertical pilasters and rooftop antenna
    box(scene, w + 0.22, 0.16, d + 0.22, roofMat, x, BASE_Y + h - 0.45, z);
    box(scene, 0.2, h, 0.2, bodyMats[(variant + 1) % 4], x + w / 2 - 0.14, BASE_Y + h / 2, z + d / 2 - 0.14);
    box(scene, 0.2, h, 0.2, bodyMats[(variant + 1) % 4], x - w / 2 + 0.14, BASE_Y + h / 2, z - d / 2 + 0.14);
    box(scene, 0.05, 1.8, 0.05, roofMat, x - w * 0.28, BASE_Y + h + 0.95, z + d * 0.26);
    box(scene, 0.9, 0.04, 0.04, roofMat, x - w * 0.28, BASE_Y + h + 1.42, z + d * 0.26);
  }

  const buildingDefs = [
    [-15, -15, 14, 12, 11.6, 0, ["+x", "+z"]],
    [15, -16, 13, 13, 9.2, 1, ["+z"]],
    [-15, 15, 12, 11, 8.2, 2, ["+x"]],
    [-31, -12, 11, 10, 13.6, 3, ["+x", "+z"]],
    [-32, 13, 12, 9, 10.2, 1, ["+x"]],
    [32, -12, 12, 10, 8.8, 2, ["+z"]],
    [32, 15, 12, 12, 7.8, 0, ["-x"]],
    // Distant skyline blocks (kept clear of both road corridors)
    [-16, -42, 13, 11, 11.6, 1, ["+z"]],
    [-34, -40, 12, 10, 13.4, 0, ["+z"]],
    [16, -42, 13, 11, 10.8, 3, ["+z"]],
    [34, -40, 12, 10, 12.2, 2, ["+z"]],
    [-46, -22, 10, 12, 11.0, 2, ["+x"]],
    [46, -22, 10, 12, 10.4, 1, ["-x"]],
  ];
  for (const def of buildingDefs) {
    if (isMobile && Math.abs(def[0]) > 40) continue;
    addBuilding(...def);
  }

  // Storefront neon signs with soft bloom-like halos
  {
    const signBacking = new THREE.MeshStandardMaterial({
      color: 0x10141c,
      roughness: 0.6,
      metalness: 0.3,
    });
    function addNeonSign(x, y, z, ry, w, h, color) {
      const g = new THREE.Group();
      const backing = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.09), signBacking);
      g.add(backing);
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color, toneMapped: false }),
      );
      face.position.z = 0.052;
      g.add(face);
      const glow = makeGlowSprite(color, w * 2.0, h * 3.2, 0.42);
      glow.position.z = 0.22;
      g.add(glow);
      g.position.set(x, y, z);
      g.rotation.y = ry;
      scene.add(g);
    }
    addNeonSign(-7.9, BASE_Y + 2.8, -13.0, Math.PI / 2, 2.4, 0.55, 0xff5a7a);
    addNeonSign(-18.0, BASE_Y + 3.1, -8.88, 0, 2.0, 0.5, 0x6fe8ff);
    addNeonSign(13.5, BASE_Y + 2.85, -9.38, 0, 2.6, 0.55, 0x66ffd0);
    addNeonSign(-8.88, BASE_Y + 2.9, 14.5, Math.PI / 2, 2.2, 0.55, 0xffc46b);
    addNeonSign(25.88, BASE_Y + 2.9, 15.0, -Math.PI / 2, 2.2, 0.5, 0xff7fd0);
    addNeonSign(25.88, BASE_Y + 2.75, -13.0, -Math.PI / 2, 2.0, 0.5, 0x7fa8ff);
  }

  // Window instances with warm / cool / dark tones
  {
    const tones = [0xffc878, 0xe79a58, 0x86d6dc, 0x1b2536, 0xffd79a, 0xffb86a, 0x1b2536];
    const winMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const winGeo = new THREE.PlaneGeometry(0.66, 0.9);
    const winMesh = new THREE.InstancedMesh(winGeo, winMat, windowItems.length);
    const d = new THREE.Object3D();
    const col = new THREE.Color();
    windowItems.forEach((w, i) => {
      d.position.set(w.x, w.y, w.z);
      d.rotation.set(0, w.ry, 0);
      d.updateMatrix();
      winMesh.setMatrixAt(i, d.matrix);
      col.setHex(tones[Math.floor(rnd() * tones.length)]);
      winMesh.setColorAt(i, col);
    });
    winMesh.instanceMatrix.needsUpdate = true;
    if (winMesh.instanceColor) winMesh.instanceColor.needsUpdate = true;
    scene.add(winMesh);
  }

  /* ---------- Street lamps ---------- */
  const poleMat = mat(0x1c2430, 0.7, 0.35);
  const lampHeadMat = basicMat(0xffe2ae);
  const poolMat = new THREE.MeshBasicMaterial({
    map: poolTex,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  const poleGeo = new THREE.CylinderGeometry(0.07, 0.11, 1, 7);
  function addLamp(x, z, armX, armZ, height = 5.2) {
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.scale.y = height;
    pole.position.set(x, BASE_Y + height / 2, z);
    scene.add(pole);
    const ax = x + armX * 0.7;
    const az = z + armZ * 0.7;
    if (armX) box(scene, 1.4, 0.07, 0.07, poleMat, ax, BASE_Y + height - 0.05, z);
    else box(scene, 0.07, 0.07, 1.4, poleMat, x, BASE_Y + height - 0.05, az);
    const headX = x + armX * 1.35;
    const headZ = z + armZ * 1.35;
    box(scene, 0.44, 0.14, 0.28, lampHeadMat, headX, BASE_Y + height - 0.16, headZ);
    const glow = makeGlowSprite(0xffc27a, 2.5, 2.0, 0.85);
    glow.position.set(headX, BASE_Y + height - 0.22, headZ);
    scene.add(glow);
    plane(scene, 6.4, 6.4, poolMat, headX, 0.046, headZ).renderOrder = 1;
  }
  addLamp(-8.6, 9.2, 1, 0, 5.3);
  addLamp(9.2, -8.6, 0, 1, 5.3);
  addLamp(-9.4, -10.6, 1, 0, 5.1);
  addLamp(11.4, -26, 0, 1, 5.0);
  addLamp(-24, 7.4, 0, -1, 5.0);
  if (!isMobile) addLamp(26, 7.4, 0, -1, 5.0);

  /* ---------- Palms ---------- */
  const palms = [];
  function addPalm(x, z, scale, phase) {
    box(scene, 1.25, 0.28, 1.25, mat(0x565d69, 0.9, 0.05), x, BASE_Y + 0.1, z);
    const { group, crown } = createPalm({
      scale,
      trunkColor: 0x5e4a3a,
      leafColors: [0x2c7a52, 0x1f5e43, 0x3a8f5d],
      rnd,
    });
    group.position.set(x, BASE_Y + 0.1, z);
    group.rotation.y = phase;
    scene.add(group);
    palms.push({ crown, phase });
  }
  addPalm(-9.6, 12.4, 0.98, 0.4);
  addPalm(12.4, -10.6, 1.04, 1.7);
  addPalm(-12.4, -10.2, 1.0, 2.9);
  addPalm(23.8, 8.8, 0.94, 4.1);
  addPalm(-24.5, 8.6, 0.96, 5.3);
  if (!isMobile) addPalm(-9.2, 25.5, 1.0, 0.9);

  /* ---------- Traffic signals ---------- */
  const LENS = {
    red: { on: 0xff4438, off: 0x3a1512, glow: 0xff4438 },
    yellow: { on: 0xffb62e, off: 0x3a2c12, glow: 0xffb62e },
    green: { on: 0x32e391, off: 0x0e3124, glow: 0x32e391 },
  };
  const signalHeads = { ew: [], ns: [] };
  const signalHousingMat = mat(0x0d1117, 0.72, 0.25);
  const signalBackMat = mat(0x161b23, 0.8, 0.15);
  const signalPoleMat = mat(0x252c36, 0.65, 0.4);

  function makeSignalHead(kind, x, z, faceRight) {
    const group = new THREE.Group();
    group.position.set(x, 5.35 + BASE_Y, z);
    if (faceRight) group.rotation.y = Math.PI / 2;
    box(group, 0.78, 1.78, 0.09, signalBackMat, 0, 0, 0.02);
    box(group, 0.54, 1.54, 0.34, signalHousingMat, 0, 0, 0.2);
    // Small hoods above each lens
    for (const y of [0.47, 0, -0.47]) {
      box(group, 0.56, 0.06, 0.24, signalHousingMat, 0, y + 0.19, 0.44);
    }
    const lenses = {};
    for (const [key, y] of [["red", 0.47], ["yellow", 0], ["green", -0.47]]) {
      const lensMat = new THREE.MeshBasicMaterial({ color: LENS[key].off, toneMapped: false });
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.165, 18), lensMat);
      lens.position.set(0, y, 0.375);
      group.add(lens);
      const glow = makeGlowSprite(LENS[key].glow, 1.15, 1.15, 0.9);
      glow.position.set(0, y, 0.52);
      glow.visible = false;
      group.add(glow);
      lenses[key] = { mat: lensMat, glow };
    }
    scene.add(group);
    const head = { lenses };
    signalHeads[kind].push(head);
    return head;
  }

  function addSignalPole(x, z, height, armDx, armDz) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 1, 8), signalPoleMat);
    pole.scale.y = height;
    pole.position.set(x, BASE_Y + height / 2, z);
    scene.add(pole);
    box(scene, 0.26, 0.22, 0.26, signalPoleMat, x, BASE_Y + 0.12, z);
    if (armDx) box(scene, Math.abs(armDx), 0.1, 0.1, signalPoleMat, x + armDx / 2, BASE_Y + height - 0.1, z);
    if (armDz) box(scene, 0.1, 0.1, Math.abs(armDz), signalPoleMat, x, BASE_Y + height - 0.1, z + armDz / 2);
  }

  // Near corner: two poles with mast arms over the approaches (facing the camera)
  addSignalPole(5.85, 7.75, 6.4, 0, -3.6);
  makeSignalHead("ew", 5.85, 4.2, false);
  addSignalPole(7.75, 5.85, 6.4, -3.6, 0);
  makeSignalHead("ns", 4.2, 5.85, true);
  // Far corner: matching heads seen across the intersection
  addSignalPole(-5.85, -7.75, 6.4, 0, 3.6);
  makeSignalHead("ew", -5.85, -4.2, false);
  addSignalPole(-7.75, -5.85, 6.4, 3.6, 0);
  makeSignalHead("ns", -4.2, -5.85, true);

  // Wet-road signal reflections (additive gradient streaks)
  const streakTex = canvasTexture(64, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(255,255,255,0.85)");
    g.addColorStop(0.45, "rgba(255,255,255,0.28)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  function makeSignalStreak(x, z, w, l) {
    const material = new THREE.MeshBasicMaterial({
      map: streakTex,
      color: 0xff4438,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, l), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.062, z);
    mesh.renderOrder = 2;
    scene.add(mesh);
    return material;
  }
  const streakEw = makeSignalStreak(3.4, 4.4, 1.4, 8.5);
  const streakNs = makeSignalStreak(1.9, 4.0, 1.4, 8.5);

  let lastEw = "";
  let lastNs = "";
  function applySignal(kind, state) {
    if (!state) return;
    for (const head of signalHeads[kind]) {
      for (const key of ["red", "yellow", "green"]) {
        const on = key === state;
        head.lenses[key].mat.color.setHex(on ? LENS[key].on : LENS[key].off);
        head.lenses[key].glow.visible = on;
      }
    }
    const streak = kind === "ew" ? streakEw : streakNs;
    streak.color.setHex(LENS[state].on);
  }
  function updateSignals(t) {
    const ew = ewSignal(t);
    const ns = nsSignal(t);
    if (ew !== lastEw) {
      lastEw = ew;
      applySignal("ew", ew);
    }
    if (ns !== lastNs) {
      lastNs = ns;
      applySignal("ns", ns);
    }
  }

  /* ---------- Pedestrians ---------- */
  const legGeo = new THREE.CapsuleGeometry(0.075, 0.5, 3, 8);
  legGeo.translate(0, -0.32, 0);
  const armGeo = new THREE.CapsuleGeometry(0.052, 0.44, 3, 6);
  armGeo.translate(0, -0.27, 0);
  const bodyGeo = new THREE.CapsuleGeometry(0.2, 0.32, 3, 10);
  const headGeo = new THREE.SphereGeometry(0.155, 12, 10);
  const hairGeo = new THREE.SphereGeometry(0.165, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const pedJacks = [0xd8584a, 0x3b7bd8, 0xe0b14a, 0x4aa987, 0xb05fc9, 0xe3e6ee];
  const pedPants = [0x262d3a, 0x3c3340, 0x2a3a46, 0x343042, 0x1e2632, 0x4a3b33];
  const skinMat = mat(0xc98f63, 0.82, 0.0);

  function makePedestrian(x, z, axis, dir, speed, groupKey, jitter, delay, index) {
    const group = new THREE.Group();
    const jacket = mat(pedJacks[index % pedJacks.length], 0.86, 0.02);
    const pants = mat(pedPants[index % pedPants.length], 0.88, 0.02);
    const legL = new THREE.Mesh(legGeo, pants);
    const legR = new THREE.Mesh(legGeo, pants);
    legL.position.set(-0.11, 0.66, 0);
    legR.position.set(0.11, 0.66, 0);
    const body = new THREE.Mesh(bodyGeo, jacket);
    body.position.y = 1.0;
    body.scale.z = 0.72;
    body.castShadow = true;
    const armL = new THREE.Mesh(armGeo, jacket);
    const armR = new THREE.Mesh(armGeo, jacket);
    armL.position.set(-0.27, 1.26, 0);
    armR.position.set(0.27, 1.26, 0);
    legL.castShadow = true;
    legR.castShadow = true;
    armL.castShadow = true;
    armR.castShadow = true;
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 1.49;
    const hair = new THREE.Mesh(hairGeo, mat(index % 2 ? 0x1b1410 : 0x3a2a1d, 0.92, 0.0));
    hair.position.y = 1.5;
    group.add(legL, legR, body, armL, armR, head, hair);
    group.scale.setScalar(1.04);
    scene.add(group);
    const ped = {
      group, legL, legR, armL, armR, axis, jitter,
      pos: dir > 0 ? -PED_END : PED_END,
      dir, speed, groupKey, delay, walking: false, pending: Infinity, walkTime: 0,
    };
    peds.push(ped);
    return ped;
  }

  const peds = [];
  // Group A crosses the NS road when EW traffic has green.
  makePedestrian(0, 0, "x", 1, 1.88, "A", -0.42, 0.08, 0);
  makePedestrian(0, 0, "x", 1, 1.84, "A", 0.05, 0.3, 1);
  makePedestrian(0, 0, "x", -1, 1.8, "A", 0.46, 0.52, 2);
  // Group B crosses the EW road when NS traffic has green.
  makePedestrian(0, 0, "z", 1, 1.86, "B", -0.4, 0.1, 3);
  makePedestrian(0, 0, "z", -1, 1.82, "B", 0.02, 0.34, 4);
  makePedestrian(0, 0, "z", 1, 1.8, "B", 0.44, 0.56, 5);

  function armPeds(groupKey) {
    for (const ped of peds) {
      if (ped.groupKey !== groupKey || ped.walking) continue;
      ped.pending = ped.delay + (rnd() - 0.5) * 0.06;
    }
  }

  function posePed(ped, bob = 0) {
    if (ped.axis === "x") {
      ped.group.position.set(ped.pos, 0.03 + bob, CROSS + ped.jitter);
      ped.group.rotation.y = ped.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      ped.group.position.set(CROSS + ped.jitter, 0.03 + bob, ped.pos);
      ped.group.rotation.y = ped.dir > 0 ? 0 : Math.PI;
    }
    const onRoad = Math.abs(ped.pos) < ROAD_HALF;
    ped.group.position.y = onRoad ? 0.02 + bob : BASE_Y + bob;
  }

  let prevWalkA = null;
  let prevWalkB = null;
  const peds0 = peds;
  function stepPeds(dt) {
    const phase = phaseOf(simTime);
    const walkA = phase < EW_GREEN;
    const walkB = phase >= NS_GREEN && phase < NS_YELLOW;
    if (walkA && !prevWalkA) armPeds("A");
    if (walkB && !prevWalkB) armPeds("B");
    prevWalkA = walkA;
    prevWalkB = walkB;
    for (const ped of peds0) {
      if (ped.walking) {
        ped.pos += ped.dir * ped.speed * dt;
        ped.walkTime += dt;
        if (ped.pos >= PED_END) {
          ped.pos = PED_END;
          ped.walking = false;
          ped.dir = -1;
          ped.pending = Infinity;
        } else if (ped.pos <= -PED_END) {
          ped.pos = -PED_END;
          ped.walking = false;
          ped.dir = 1;
          ped.pending = Infinity;
        }
        const swing = Math.sin(ped.walkTime * ped.speed * 3.6);
        ped.legL.rotation.x = swing * 0.55;
        ped.legR.rotation.x = -swing * 0.55;
        ped.armL.rotation.x = -swing * 0.4;
        ped.armR.rotation.x = swing * 0.4;
        posePed(ped, Math.abs(Math.sin(ped.walkTime * ped.speed * 3.6)) * 0.025);
      } else {
        if (ped.pending !== Infinity) {
          ped.pending -= dt;
          if (ped.pending <= 0) {
            ped.pending = Infinity;
            ped.walking = true;
            ped.walkTime = 0;
          }
        }
        ped.legL.rotation.x = 0;
        ped.legR.rotation.x = 0;
        ped.armL.rotation.x = 0;
        ped.armR.rotation.x = 0;
        posePed(ped, 0);
      }
    }
  }

  /* ---------- Vehicles / entities ---------- */
  const CLASS_META = { car: { initial: "C" }, moto: { initial: "M" }, bus: { initial: "B" }, truck: { initial: "T" } };
  const vehicleDefs = [
    { kind: "car", color: "red", axis: "x", lane: 1.3, dir: 1, cruise: 23.3, event: "speed", plate: "SIM-217", startFrac: 0.28 },
    { kind: "car", color: "dark", axis: "x", lane: 3.7, dir: 1, cruise: 13.2, event: "red", plate: "SIM-301", ignoreSignals: true, startFrac: 0.86 },
    { kind: "moto", color: "pink", axis: "z", lane: -1.3, dir: 1, cruise: 10.8, event: "helmet", plate: "SIM-482", helmet: false, startFrac: 0.18 },
    { kind: "car", color: "blue", axis: "x", lane: -3.7, dir: -1, cruise: 11.4, startFrac: 0.44 },
    { kind: "bus", color: "green", axis: "x", lane: -1.3, dir: -1, cruise: 9.5, startFrac: 0.12 },
    { kind: "car", color: "white", axis: "z", lane: -3.7, dir: 1, cruise: 11.2, startFrac: 0.56 },
    { kind: "truck", color: "orange", axis: "z", lane: 1.3, dir: -1, cruise: 9.3, startFrac: 0.33 },
    { kind: "car", color: "silver", axis: "x", lane: -1.3, dir: -1, cruise: 9.9, startFrac: 0.67 },
    { kind: "moto", color: "pink", axis: "z", lane: 3.7, dir: -1, cruise: 10.6, helmet: true, startFrac: 0.74 },
  ];

  const ALERT_COLORS = { speed: 0xffb24a, red: 0xff5a4c, helmet: 0x7fb0ff };
  const alertRingGeo = new THREE.RingGeometry(1.02, 1.24, 32);

  const mobileLimits = isMobile ? { car: 3, moto: 2, bus: 1, truck: 1 } : null;
  const kept = { car: 0, moto: 0, bus: 0, truck: 0 };
  const vehicles = [];
  const activeVehicles = [];

  vehicleDefs.forEach((def, index) => {
    const { group, top, length, width, wheels, brakeMat, brakeGlows } = createVehicle(
      def.kind,
      PALETTE[def.color] ?? PALETTE.white,
      {
        halos: true,
        haloScale: isMobile ? 0.84 : 1,
        blob: true,
        shadow: useShadows,
        helmet: def.helmet !== false,
        riderColor: def.riderColor,
        variant: index,
      },
    );
    let hidden = false;
    if (mobileLimits) {
      if (kept[def.kind] < mobileLimits[def.kind]) kept[def.kind] += 1;
      else hidden = true;
    }
    const start = -ROUTE + def.startFrac * SPAN;
    const vehicle = {
      ...def,
      index,
      hidden,
      mesh: group,
      top,
      length,
      width,
      wheels,
      brakeMat,
      stopCoord: -def.dir * STOP,
      pos: start,
      speed: def.cruise,
      flags: { speed: false, red: false, helmet: false },
      stageCycle: -1,
      leader: null,
      chip: null,
      brakeGlows,
    };
    if (!hidden) {
      activeVehicles.push(vehicle);
      scene.add(group);
      if (def.event) {
        const ring = new THREE.Mesh(
          alertRingGeo,
          new THREE.MeshBasicMaterial({
            color: ALERT_COLORS[def.event],
            transparent: true,
            opacity: 0.68,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false,
            fog: false,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.07;
        ring.visible = false;
        ring.renderOrder = 2;
        scene.add(ring);
        vehicle.alertRing = ring;
      }
    }
    vehicles.push(vehicle);
  });

  function syncVehicleMesh(v) {
    const x = v.axis === "x" ? v.pos : v.lane;
    const z = v.axis === "z" ? v.pos : v.lane;
    v.mesh.position.set(x, 0, z);
    v.mesh.rotation.y =
      v.axis === "x"
        ? v.dir === 1 ? Math.PI / 2 : -Math.PI / 2
        : v.dir === 1 ? 0 : Math.PI;
  }
  for (const v of activeVehicles) syncVehicleMesh(v);

  /* ---------- Rain (optional, simulated, toggleable) ---------- */
  const RAIN_AREA = { x: 34, z: 34, top: 26 };
  const RAIN_COUNT = isMobile ? 220 : 700;
  const SPLASH_COUNT = isMobile ? 60 : 160;
  const rainGroup = new THREE.Group();
  rainGroup.visible = false;
  scene.add(rainGroup);

  const rainTex = cachedTexture("concept-rain-streak", () =>
    canvasTexture(8, 64, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "rgba(190,215,255,0)");
      g.addColorStop(0.55, "rgba(190,215,255,0.85)");
      g.addColorStop(1, "rgba(190,215,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }),
  );
  const splashTex = cachedTexture("concept-rain-splash", () =>
    canvasTexture(16, 16, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, "rgba(200,224,255,0.9)");
      g.addColorStop(0.55, "rgba(160,195,240,0.35)");
      g.addColorStop(1, "rgba(140,180,230,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }),
  );

  {
    const positions = new Float32Array(RAIN_COUNT * 3);
    for (let i = 0; i < RAIN_COUNT; i++) {
      positions[i * 3] = (rnd() - 0.5) * RAIN_AREA.x;
      positions[i * 3 + 1] = rnd() * RAIN_AREA.top;
      positions[i * 3 + 2] = -14 + (rnd() - 0.5) * RAIN_AREA.z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: rainTex,
      color: 0xbfd4ff,
      transparent: true,
      opacity: 0.42,
      size: 0.6,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    rainGroup.add(points);
    rainGroup.userData.rainPoints = points;
    rainGroup.userData.rainMat = mat;
  }
  {
    const positions = new Float32Array(SPLASH_COUNT * 3);
    for (let i = 0; i < SPLASH_COUNT; i++) {
      positions[i * 3] = (rnd() - 0.5) * RAIN_AREA.x * 0.92;
      positions[i * 3 + 1] = 0.06;
      positions[i * 3 + 2] = -14 + (rnd() - 0.5) * RAIN_AREA.z * 0.92;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: splashTex,
      color: 0x9fc0e8,
      transparent: true,
      opacity: 0.32,
      size: 0.3,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    rainGroup.add(points);
    rainGroup.userData.splashMat = mat;
  }

  /* ---------- Chips (vehicles + pedestrians) ---------- */
  const chips = [];
  const eventChips = {};
  let chipCountLimit = isMobile ? 3 : 5;
  if (chipsEl) {
    chipsEl.innerHTML = "";
    for (const v of activeVehicles) {
      const meta = CLASS_META[v.kind];
      const chip = document.createElement("div");
      const isEvent = Boolean(v.event);
      chip.className = `map-chip${isEvent ? (v.event === "red" ? " is-alert" : " is-event") : ""}`;
      chip.innerHTML = `<span class="map-chip-badge ${v.kind}"></span><span class="map-chip-primary"></span><span class="map-chip-unit"></span><span class="map-chip-dot"></span>`;
      const badge = chip.querySelector(".map-chip-badge");
      const primary = chip.querySelector(".map-chip-primary");
      const unit = chip.querySelector(".map-chip-unit");
      const dot = chip.querySelector(".map-chip-dot");
      badge.textContent = meta.initial;
      if (v.event === "speed") {
        primary.textContent = v.plate;
        unit.textContent = "84 km/h";
        dot.classList.add("warn");
      } else if (v.event === "red") {
        primary.textContent = v.plate;
        unit.textContent = "Luz roja";
        dot.classList.add("alert");
      } else if (v.event === "helmet") {
        primary.textContent = v.plate;
        unit.textContent = "Sin casco";
        dot.classList.add("warn");
      } else {
        primary.textContent = String(Math.round(v.cruise * 3.6));
        unit.textContent = "km/h";
      }
      chip.style.display = "none";
      chipsEl.appendChild(chip);
      v.chip = {
        el: chip,
        dot,
        primary,
        unit,
        entity: v,
        type: "vehicle",
        half: isEvent ? 65 : 44,
        lastKmh: v.event ? null : Math.round(v.cruise * 3.6),
        lastX: "",
        lastY: "",
        shown: false,
      };
      if (v.event) eventChips[v.event] = chip;
      chips.push(v.chip);
    }
    for (const ped of peds) {
      const chip = document.createElement("div");
      chip.className = "map-chip";
      chip.innerHTML = `<span class="map-chip-badge ped">P</span><span class="map-chip-primary">Peatón</span><span class="map-chip-unit">espera</span><span class="map-chip-dot"></span>`;
      chip.style.display = "none";
      chipsEl.appendChild(chip);
      ped.chip = {
        el: chip,
        dot: chip.querySelector(".map-chip-dot"),
        primary: chip.querySelector(".map-chip-primary"),
        unit: chip.querySelector(".map-chip-unit"),
        entity: ped,
        type: "ped",
        half: 76,
        lastX: "",
        lastY: "",
        shown: false,
      };
      chips.push(ped.chip);
    }
  }

  /* ---------- Simulated HUD + conceptual event feed ---------- */
  const hud = {
    total: document.querySelector('[data-concept-hud="total"]'),
    avg: document.querySelector('[data-concept-hud="avg"]'),
    events: document.querySelector('[data-concept-hud="events"]'),
  };
  const eventEls = Array.from(document.querySelectorAll("[data-concept-events] li"));
  const eventTextEls = eventEls.map((li) => li.querySelector(".event-text"));
  const eventAnnouncer = document.querySelector("[data-concept-announcer]");
  const EVENT_INDEX = { speed: 0, red: 1, helmet: 2 };
  const eventFlashUntil = { speed: 0, red: 0, helmet: 0 };

  let simTime = 0;
  let totalPassed = 0;
  let totalEvents = 0;
  let warming = false;
  let lastAnnounceMs = -10000;
  const passedSpeeds = [];
  let hudDirty = true;

  function announceEvent(type, detail) {
    if (!eventAnnouncer || warming || sceneEl.hidden) return;
    const now = performance.now();
    if (now - lastAnnounceMs < 6000) return;
    lastAnnounceMs = now;
    const message =
      type === "speed"
        ? `Evento simulado: exceso de velocidad, placa SIM-217, ${detail} km/h.`
        : type === "red"
          ? "Evento simulado: luz roja, placa SIM-301."
          : "Evento simulado: motociclista sin casco, placa SIM-482.";
    eventAnnouncer.textContent = message;
  }

  function triggerEvent(type, detail) {
    totalEvents += 1;
    const idx = EVENT_INDEX[type];
    if (typeof idx === "number" && eventTextEls[idx]) {
      if (type === "speed") eventTextEls[idx].textContent = `${detail} km/h · Placa SIM-217`;
      else if (type === "red") eventTextEls[idx].textContent = "Placa SIM-301";
      else if (type === "helmet") eventTextEls[idx].textContent = "Placa SIM-482 · sin casco";
    }
    eventFlashUntil[type] = simTime + 2.4;
    for (const [key, idx2] of Object.entries(EVENT_INDEX)) {
      eventEls[idx2]?.classList.toggle("is-live", eventFlashUntil[key] > simTime);
    }
    hudDirty = true;
    announceEvent(type, detail);
  }

  function updateHud() {
    hudDirty = false;
    if (hud.total) hud.total.textContent = String(totalPassed);
    if (hud.events) hud.events.textContent = String(totalEvents);
    if (hud.avg) {
      if (passedSpeeds.length) {
        const avg = passedSpeeds.reduce((a, b) => a + b, 0) / passedSpeeds.length;
        hud.avg.innerHTML = `${Math.round(avg)} <small>km/h</small>`;
      } else {
        hud.avg.innerHTML = "– <small>km/h</small>";
      }
    }
  }

  function sweepEventFlashes() {
    for (const [key, idx2] of Object.entries(EVENT_INDEX)) {
      const live = eventFlashUntil[key] > simTime;
      eventEls[idx2]?.classList.toggle("is-live", live);
      eventChips[key]?.classList.toggle("is-live", live);
    }
  }

  /* ---------- Simulation ---------- */
  function assignLeaders() {
    for (const v of activeVehicles) {
      v.leader = null;
      let best = Infinity;
      for (const other of activeVehicles) {
        if (other === v) continue;
        if (other.axis !== v.axis || other.lane !== v.lane || other.dir !== v.dir) continue;
        let d = v.dir * (other.pos - v.pos);
        if (d <= 0) d += SPAN;
        if (d < best) {
          best = d;
          v.leader = other;
        }
      }
      v.leaderGap = best;
    }
  }

  function crossed(oldPos, newPos, line) {
    return oldPos < line && newPos >= line ? 1 : oldPos > line && newPos <= line ? -1 : 0;
  }

  function stepVehicle(v, dt, phase) {
    // Red-light runner: staged just after EW turns red so it crosses on red.
    if (v.event === "red") {
      const cycle = Math.floor(simTime / CYCLE);
      if (phase >= 8.06 && phase < 8.5 && v.stageCycle !== cycle) {
        v.stageCycle = cycle;
        v.pos = v.stopCoord - v.dir * 11.8;
        v.speed = v.cruise;
        v.flags.speed = v.flags.red = v.flags.helmet = false;
      }
    }
    const old = v.pos;
    const distToStop = v.dir * (v.stopCoord - v.pos);
    let mustStop = false;
    if (!v.ignoreSignals && distToStop > -0.02) {
      const sig = v.axis === "x" ? ewSignal(simTime) : nsSignal(simTime);
      if (sig === "red") mustStop = true;
      else if (sig === "yellow" && distToStop > v.speed * 0.82 + 1.4) mustStop = true;
    }
    let target = v.cruise;
    if (mustStop) {
      const safe = Math.sqrt(2 * 7.2 * Math.max(0, Math.max(0, distToStop) - 0.12));
      target = Math.min(target, safe);
    }
    if (v.leader && v.leaderGap < Infinity) {
      const minGap = (v.length + v.leader.length) / 2 + 2.1;
      if (v.leaderGap < minGap + 8) {
        const close = Math.max(0, (v.leaderGap - minGap) / 8);
        target = Math.min(target, v.leader.speed * Math.max(0.3, close));
      }
    }
    if (v.speed < target) {
      v.speed = Math.min(target, v.speed + (v.event === "speed" ? 6.4 : 4.6) * dt);
    } else {
      v.speed = Math.max(target, v.speed - 12 * dt);
    }
    if (v.speed < 0.02 && target <= 0.05) v.speed = 0;

    let next = v.pos + v.dir * v.speed * dt;
    if (mustStop && distToStop > -0.02 && v.dir * (next - v.stopCoord) > 0) {
      next = v.stopCoord;
      v.speed = 0;
    }
    if (v.leader) {
      const minGap = (v.length + v.leader.length) / 2 + 2.0;
      let gap = v.dir * (v.leader.pos - next);
      if (gap <= 0) gap += SPAN;
      if (gap < minGap) {
        next = v.leader.pos - v.dir * minGap;
        while (next > ROUTE) next -= SPAN;
        while (next < -ROUTE) next += SPAN;
        v.speed = Math.min(v.speed, v.leader.speed);
      }
    }

    let wrapped = false;
    if (next > ROUTE) {
      next -= SPAN;
      wrapped = true;
    } else if (next < -ROUTE) {
      next += SPAN;
      wrapped = true;
    }
    v.pos = next;
    if (wrapped) v.flags.speed = v.flags.red = v.flags.helmet = false;

    if (!wrapped) {
      const c0 = crossed(old, next, 0);
      if (c0 !== 0) {
        totalPassed += 1;
        passedSpeeds.push(v.speed * 3.6);
        if (passedSpeeds.length > 120) passedSpeeds.shift();
        hudDirty = true;
      }
      if (v.event === "speed" && !v.flags.speed && v.axis === "x" && v.dir === 1) {
        if (crossed(old, next, -18) === 1 && v.speed * 3.6 >= 75) {
          v.flags.speed = true;
          triggerEvent("speed", Math.round(v.speed * 3.6));
        }
      }
      if (v.event === "red" && !v.flags.red && crossed(old, next, v.stopCoord) === 1) {
        if (ewSignal(simTime) === "red") {
          v.flags.red = true;
          triggerEvent("red");
        }
      }
      if (v.event === "helmet" && !v.flags.helmet && v.axis === "z" && crossed(old, next, v.stopCoord) === 1) {
        v.flags.helmet = true;
        triggerEvent("helmet");
      }
    }
    if (v.wheels) {
      for (const wheel of v.wheels) {
        wheel.rotation.x -= (v.speed * dt) / (wheel.userData.radius || 0.33);
      }
    }
    if (v.brakeMat) {
      const braking = v.speed < v.cruise * 0.7 || v.speed < 1.2;
      v.brakeMat.color.setHex(braking ? 0xff6a58 : 0xc92a22);
      for (const glow of v.brakeGlows) {
        const base = glow.userData.baseOpacity || 0.7;
        glow.visible = braking;
        glow.material.opacity = braking ? base * 1.35 : 0;
      }
    }
    syncVehicleMesh(v);
  }

  function stepSim(dt) {
    simTime += dt;
    const phase = phaseOf(simTime);
    assignLeaders();
    for (const v of activeVehicles) stepVehicle(v, dt, phase);
    stepPeds(dt);
    updateSignals(simTime);
    sweepEventFlashes();
  }

  function updateAlertMarkers() {
    for (const v of activeVehicles) {
      const ring = v.alertRing;
      if (!ring) continue;
      const flagged = Boolean(v.flags[v.event]);
      ring.visible = flagged;
      if (!flagged) continue;
      ring.position.set(v.axis === "x" ? v.pos : v.lane, 0.07, v.axis === "z" ? v.pos : v.lane);
      ring.scale.setScalar(1 + 0.09 * Math.sin(simTime * 5.6 + v.index));
    }
  }

  /* ---------- Projected chips (kept clear of overlays) ---------- */
  const copyEl = hero?.querySelector(".hero-copy") || null;
  const metricsEl = hero?.querySelector(".hero-metrics:not([hidden])") || null;
  const bottomEl = hero?.querySelector(".hero-bottom") || null;
  const topStrip = hero?.querySelector(".stage-mode") || null;
  let boxesOn = true;
  const projected = new THREE.Vector3();
  let viewWidth = 1;

  let blockerCache = [];
  let blockerCacheAt = 0;
  let blockerCacheKey = "";
  function collectBlockers() {
    const sr = sceneEl.getBoundingClientRect();
    const out = [];
    const addRect = (r, padX, padY) => {
      if (r.width < 1 || r.height < 1) return;
      out.push({
        left: r.left - sr.left - padX,
        right: r.right - sr.left + padX,
        top: r.top - sr.top - padY,
        bottom: r.bottom - sr.top + padY,
      });
    };
    const addEl = (el, padX = 8, padY = 8) => {
      if (!el) return;
      addRect(el.getBoundingClientRect(), padX, padY);
    };
    const addText = (el, padX = 5, padY = 5) => {
      if (!el) return;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (!node.nodeValue.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) addRect(r, padX, padY);
      }
    };
    if (copyEl) {
      copyEl.querySelectorAll(".eyebrow, h1, .lead").forEach((el) => addText(el, 5, 5));
      copyEl.querySelectorAll(".hero-tags li, .hero-actions .btn").forEach((el) => addEl(el, 6, 6));
    }
    addEl(metricsEl, 8, 8);
    addEl(topStrip, 8, 8);
    addEl(hero ? hero.querySelector("[data-concept-badge]:not([hidden])") : null, 8, 8);
    return out;
  }
  function getBlockers(now) {
    const sr = sceneEl.getBoundingClientRect();
    const key = `${Math.round(sr.width)}x${Math.round(sr.height)}:${Math.round(sr.left)},${Math.round(sr.top)}`;
    if (!blockerCache.length || key !== blockerCacheKey || now - blockerCacheAt > 220) {
      blockerCache = collectBlockers();
      blockerCacheKey = key;
      blockerCacheAt = now;
    }
    return blockerCache;
  }

  function updateChips() {
    if (!chipsEl) return;
    if (!chips.length || chipsEl.classList.contains("is-off")) {
      for (const chip of chips) chip.el.style.display = "none";
      return;
    }
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;
    const sceneRect = sceneEl.getBoundingClientRect();
    const blockers = getBlockers(performance.now());
    const limitByBottom = bottomEl
      ? bottomEl.getBoundingClientRect().top - sceneRect.top - 10
      : rect.height - 8;
    const maxBottom = Math.min(rect.height - 6, limitByBottom);
    const minTop = 76;
    const chipTopOffset = 29;
    const chipBottomOffset = 7;
    const candidates = [];
    for (const chip of chips) {
      const e = chip.entity;
      let wx, wy, wz;
      if (chip.type === "vehicle") {
        wx = e.axis === "x" ? e.pos : e.lane;
        wy = e.top + 0.35;
        wz = e.axis === "z" ? e.pos : e.lane;
      } else {
        wx = e.group.position.x;
        wy = 2.05;
        wz = e.group.position.z;
      }
      projected.set(wx, wy, wz).project(camera);
      if (projected.z < -1 || projected.z > 1) continue;
      if (projected.x < -1.05 || projected.x > 1.05 || projected.y < -1.06 || projected.y > 1.06) continue;
      const half = chip.half;
      if (rect.width < half * 2 + 12 || maxBottom - minTop < 40) continue;
      const rawX = (projected.x * 0.5 + 0.5) * rect.width;
      const rawY = (-projected.y * 0.5 + 0.5) * rect.height;
      const priority =
        chip.type === "ped"
          ? e.walking
            ? 660
            : 600
          : e.event === "red"
            ? 1200
            : e.event
              ? 1000
              : 0;
      // Event chips try nearby clear spots so a live alert stays visible even
      // when the vehicle is passing behind the headline or the tag row.
      const offsets =
        chip.type === "vehicle" && e.event
          ? [
              [0, 0],
              [78, 0],
              [-78, 0],
              [0, 48],
              [0, 84],
              [110, 0],
              [-110, 0],
              [58, 48],
              [-58, 48],
            ]
          : [[0, 0]];
      let best = null;
      for (const [dx, dy] of offsets) {
        // Keep the label inside the stage, even when its vehicle is near an edge.
        const sx = Math.min(Math.max(rawX + dx, half + 5), rect.width - half - 5);
        const sy = Math.min(Math.max(rawY + dy, minTop + chipTopOffset), maxBottom + chipBottomOffset);
        const box = {
          left: sx - half,
          right: sx + half,
          top: sy - chipTopOffset,
          bottom: sy - chipBottomOffset,
        };
        const blocked = blockers.some(
          (r) => box.left < r.right && box.right > r.left && box.top < r.bottom && box.bottom > r.top,
        );
        if (blocked) continue;
        const shift = Math.abs(sx - rawX) + Math.abs(sy - rawY) * 1.15;
        if (!best || shift < best.shift) best = { chip, sx, sy, box, shift };
      }
      if (!best) continue;
      best.score =
        priority + best.sy - Math.abs(best.sx - rect.width * 0.6) * 0.12 - best.shift * 0.4;
      candidates.push(best);
    }
    candidates.sort((a, b) => b.score - a.score);
    const selected = [];
    for (const c of candidates) {
      if (selected.length >= chipCountLimit) break;
      // One aggregated pedestrian chip only: avoids duplicate "espera" labels.
      if (c.chip.type === "ped" && selected.some((s) => s.chip.type === "ped")) continue;
      const gap = 5;
      const overlaps = selected.some(
        (s) =>
          c.box.left < s.box.right + gap &&
          c.box.right > s.box.left - gap &&
          c.box.top < s.box.bottom + gap &&
          c.box.bottom > s.box.top - gap,
      );
      if (!overlaps) selected.push(c);
    }
    const chosen = new Map(selected.map((s) => [s.chip, s]));
    for (const chip of chips) {
      const item = chosen.get(chip);
      if (!item) {
        if (chip.shown) {
          chip.shown = false;
          chip.el.style.display = "none";
        }
        continue;
      }
      // Live simulated speed for ordinary vehicles; only write to the DOM
      // when the position, speed or state actually changed.
      if (chip.type === "vehicle" && !chip.entity.event && chip.lastKmh !== null) {
        const kmh = Math.round(chip.entity.speed * 3.6);
        if (chip.lastKmh !== kmh) {
          chip.lastKmh = kmh;
          chip.primary.textContent = String(kmh);
        }
      }
      if (!chip.shown) {
        chip.shown = true;
        chip.el.style.display = "inline-flex";
      }
      const left = `${item.sx.toFixed(1)}px`;
      const top = `${item.sy.toFixed(1)}px`;
      if (chip.lastX !== left) {
        chip.lastX = left;
        chip.el.style.left = left;
      }
      if (chip.lastY !== top) {
        chip.lastY = top;
        chip.el.style.top = top;
      }
      if (chip.type === "ped") {
        const walking = chip.entity.walking;
        let count = 0;
        for (const ped of peds) if (ped.walking === walking) count += 1;
        if (count > 1) {
          chip.primary.textContent = `${count} peatones`;
          chip.unit.textContent = walking ? "cruzan" : "esperan";
        } else {
          chip.primary.textContent = "Peatón";
          chip.unit.textContent = walking ? "cruza" : "espera";
        }
        chip.dot.classList.toggle("cross", walking);
      }
    }
  }

  /* ---------- Shared runtime / camera ---------- */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

  function applyCamera(drift = 0) {
    const compact = camera.aspect < 1.4;
    const preset = CAM_PRESETS[camIndex];
    const targetPos = compact ? preset.compactPos : preset.pos;
    const targetTarget = compact ? preset.compactTarget : preset.target;
    const ease = Math.min(1, 0.035 + drift * 0.02);
    camPos.lerp(targetPos, ease);
    camTarget.lerp(targetTarget, ease);
    camera.position.set(
      camPos.x + pointer.x * 0.85 + drift * 0.22,
      camPos.y - pointer.y * 0.3,
      camPos.z + pointer.x * 0.3,
    );
    camera.lookAt(
      camTarget.x + pointer.x * 0.35 + drift * 0.22,
      camTarget.y - pointer.y * 0.12,
      camTarget.z,
    );
  }

  function setCamera(index) {
    camIndex = ((index % CAM_PRESETS.length) + CAM_PRESETS.length) % CAM_PRESETS.length;
  }

  let labelsOn = true;
  let lastHud = 0;

  function syncLabels() {
    chipsEl?.classList.toggle("is-off", !labelsOn);
  }

  function prewarm(seconds) {
    const dt = 1 / 30;
    const steps = Math.round(seconds / dt);
    warming = true;
    for (let i = 0; i < steps; i++) stepSim(dt);
    warming = false;
    for (const key of Object.keys(EVENT_INDEX)) eventFlashUntil[key] = 0;
    sweepEventFlashes();
    updateHud();
  }

  function updateOverlay() {
    if (!overlay) return;
    overlay.draw({
      vehicles: activeVehicles.map((v) => ({
        object: v.mesh,
        width: v.width,
        length: v.length,
        top: v.top,
        speedKmh: v.speed * 3.6,
        hidden: Boolean(v.hidden),
        vehicle: v,
      })),
      showBoxes: boxesOn,
      mobile: viewWidth < 700,
    });
  }

  const runtime = createSceneRuntime({
    canvas,
    sceneEl,
    scene,
    camera,
    renderer,
    pointerTarget: hero,
    pointer,
    captureMode,
    fov: { wide: 37, medium: 44, narrow: 50 },
    pixelRatioCap: (width) =>
      captureMode ? 1.5 : qualityPixelRatioCap(qualityState.profile, width),
    onResize: (w) => {
      viewWidth = w;
      chipCountLimit = w < 700 ? 3 : 5;
      blockerCacheAt = 0;
      postfx.setProfile(
        captureMode ? "high" : postfxProfileFor(qualityState.profile, w),
      );
      applyCamera(0);
    },
    tick: (delta) => {
      skyDome.uniforms.uTime.value = simTime + delta;
      stepSim(delta);
      updateAlertMarkers();
      if (rainGroup.visible) {
        rainGroup.userData.rainPoints.position.y = -((simTime * 26) % RAIN_AREA.top);
        rainGroup.userData.splashMat.opacity = 0.24 + 0.12 * Math.sin(simTime * 27.0);
      }
      for (const palm of palms) {
        palm.crown.rotation.z = Math.sin(simTime * 1.05 + palm.phase) * 0.04;
        palm.crown.rotation.x = Math.sin(simTime * 0.8 + palm.phase * 1.5) * 0.026;
      }
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;
      const drift = captureMode ? 0 : Math.sin(simTime * 0.17) * 0.3;
      applyCamera(drift);
    },
    render: (delta) => postfx.render(scene, camera, simTime, delta),
    afterFrame: (now) => {
      updateChips();
      updateOverlay();
      if (now - lastHud > 250) {
        if (!runtime.isPaused() && hudDirty) updateHud();
        lastHud = now;
      }
    },
    onReady,
    onContextLost,
  });

  prewarm(11.5);
  syncLabels();
  updateSignals(simTime);
  applyCamera(0);
  runtime.start();

  /* ---------- Public controller ---------- */
  return {
    setActive(value) {
      runtime.setActive(value);
    },
    setPaused(value) {
      runtime.setPaused(value);
    },
    setLabels(value) {
      labelsOn = Boolean(value);
      syncLabels();
    },
    setBoxes(value) {
      boxesOn = Boolean(value);
    },
    setGate(value) {
      // Concept scene has no virtual gate; the control is hidden for this scene.
      void value;
    },
    setRain(value) {
      rainGroup.visible = Boolean(value);
      runtime.invalidate();
    },
    setCamera(index) {
      setCamera(index);
      runtime.invalidate();
    },
    setQuality(profile) {
      runtime.setPixelRatioCap((w) =>
        captureMode ? 1.5 : qualityPixelRatioCap(profile, w),
      );
      postfx.setProfile(
        captureMode ? "high" : postfxProfileFor(profile, viewWidth || window.innerWidth),
      );
    },
    destroy() {
      runtime.destroy();
      overlay?.destroy();
      postfx.dispose();
      envMap.dispose?.();
      renderer.forceContextLoss?.();
      renderer.dispose();
    },
  };
}
