/* Current scene: illustrative coastal avenue at dusk, inspired by Cumaná.
   Purely decorative and simulated: it uses no video and no real data.
   Loaded on demand by scene.js (dynamic import) so the initial page stays light. */

import * as THREE from "./assets/vendor/three/three.module.min.js";
import { PALETTE, createVehicle, makeGlowSprite, unitBox } from "./scene-vehicles.js";

export function createActualScene({ canvas, chipsEl, hero, onReady }) {
  const params = new URLSearchParams(window.location.search);
  const captureMode = params.has("capture");
  const mobileQuery = window.matchMedia("(max-width: 760px)");
  let isMobile = mobileQuery.matches;

  /* ---------- Seeded random for repeatable textures ---------- */
  let seed = 20261216;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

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
  renderer.toneMappingExposure = 1.3;

  const useShadows = !isMobile;
  if (useShadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  function canvasTexture(width, height, draw, repeat = [1, 1], repeatY = true) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    const ctx = c.getContext("2d");
    draw(ctx, width, height);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = repeatY ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = repeatY ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
    tex.anisotropy = maxAniso;
    return tex;
  }

  /* ---------- Sky, water and ground textures ---------- */
  function makeSkyTexture() {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 512;
    const ctx = c.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, "#061423");
    grad.addColorStop(0.1, "#0c263c");
    grad.addColorStop(0.2, "#1b4159");
    grad.addColorStop(0.27, "#4f5a68");
    grad.addColorStop(0.305, "#b8735f");
    grad.addColorStop(0.33, "#f0a56e");
    grad.addColorStop(0.352, "#fbd29a");
    grad.addColorStop(0.385, "#d18a62");
    grad.addColorStop(0.45, "#6a5050");
    grad.addColorStop(0.6, "#29343c");
    grad.addColorStop(1, "#111b22");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    const softEllipse = (x, y, rx, ry, color) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(rx / 60, ry / 60);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 60);
      g.addColorStop(0, color);
      g.addColorStop(0.6, color.replace(/[\d.]+\)$/, "0.18)"));
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    // High cool clouds
    for (let i = 0; i < 16; i++) {
      const x = rnd() * 1024;
      const y = 14 + rnd() * 92;
      softEllipse(x, y, 70 + rnd() * 160, 6 + rnd() * 12, `rgba(14,38,60,${0.35 + rnd() * 0.25})`);
    }
    // Low warm cloud bands near the horizon
    for (let i = 0; i < 22; i++) {
      const x = rnd() * 1024;
      const y = 118 + rnd() * 48;
      softEllipse(x, y, 80 + rnd() * 170, 4 + rnd() * 8, `rgba(255,196,148,${0.24 + rnd() * 0.28})`);
    }
    for (let i = 0; i < 10; i++) {
      const x = rnd() * 1024;
      const y = 104 + rnd() * 36;
      softEllipse(x, y, 90 + rnd() * 150, 5 + rnd() * 8, "rgba(52,48,66,0.62)");
    }

    // Sun halo + disc on the right of centre, low over the horizon
    const sx = 582;
    const sy = 172;
    const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, 290);
    halo.addColorStop(0, "rgba(255,240,208,0.95)");
    halo.addColorStop(0.12, "rgba(255,206,142,0.78)");
    halo.addColorStop(0.38, "rgba(255,152,92,0.3)");
    halo.addColorStop(1, "rgba(255,130,80,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 1024, 512);
    const disc = ctx.createRadialGradient(sx, sy, 0, sx, sy, 23);
    disc.addColorStop(0, "#fffaf0");
    disc.addColorStop(0.6, "#ffe8bb");
    disc.addColorStop(1, "rgba(255,214,150,0)");
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(sx, sy, 23, 0, Math.PI * 2);
    ctx.fill();

    // Long reflection sheen under the sun on the horizon
    const sheen = ctx.createLinearGradient(sx - 190, 0, sx + 190, 0);
    sheen.addColorStop(0, "rgba(255,190,130,0)");
    sheen.addColorStop(0.5, "rgba(255,224,176,0.4)");
    sheen.addColorStop(1, "rgba(255,190,130,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(sx - 190, 190, 380, 20);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  const skyTex = makeSkyTexture();
  const scene = new THREE.Scene();
  scene.background = skyTex;
  scene.fog = new THREE.FogExp2(0x3a3e4e, 0.0084);

  const asphaltTex = canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#252d35";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1800; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const s = 0.6 + rnd() * 1.5;
        const bright = rnd() > 0.52;
        ctx.fillStyle = bright
          ? `rgba(255,255,255,${0.02 + rnd() * 0.07})`
          : `rgba(0,0,0,${0.04 + rnd() * 0.12})`;
        ctx.fillRect(x, y, s, s);
      }
      ctx.strokeStyle = "rgba(8,12,16,0.32)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        let x = rnd() * w;
        let y = rnd() * h;
        ctx.moveTo(x, y);
        for (let k = 0; k < 4; k++) {
          x += (rnd() - 0.5) * 42;
          y += 22 + rnd() * 42;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
    [2, 16],
  );

  const sidewalkTex = canvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = "#6d7473";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 320; i++) {
        ctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.08)";
        ctx.fillRect(rnd() * w, rnd() * h, 1.5, 1.5);
      }
      ctx.strokeStyle = "rgba(20,26,30,0.4)";
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();
    },
    [1, 38],
  );

  const waterTex = canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#1c5877");
      g.addColorStop(0.5, "#2a7d9c");
      g.addColorStop(1, "#194a63");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 190; i++) {
        const warm = rnd() > 0.55;
        ctx.fillStyle = warm
          ? `rgba(255,182,122,${0.05 + rnd() * 0.16})`
          : `rgba(190,236,255,${0.04 + rnd() * 0.12})`;
        ctx.fillRect(rnd() * w, rnd() * h, 8 + rnd() * 56, 1 + rnd() * 1.6);
      }
    },
    [5, 16],
  );

  const glitterTex = canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < 150; i++) {
        ctx.fillStyle =
          rnd() > 0.35
            ? `rgba(255,224,170,${0.35 + rnd() * 0.6})`
            : `rgba(190,235,255,${0.3 + rnd() * 0.5})`;
        ctx.fillRect(rnd() * w, rnd() * h, 3 + rnd() * 14, 1.3);
      }
    },
    [4, 14],
  );

  const poolTex = canvasTexture(
    128,
    128,
    (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      g.addColorStop(0, "rgba(255,206,142,0.55)");
      g.addColorStop(0.5, "rgba(255,180,110,0.18)");
      g.addColorStop(1, "rgba(255,170,100,0)");
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
    [1, 1],
  );

  /* ---------- Camera ---------- */
  const CAM_POS = new THREE.Vector3(10.8, 6.7, 20.5);
  const CAM_TARGET = new THREE.Vector3(-4.2, 3.1, -16.0);
  const CAM_COMPACT_POS = new THREE.Vector3(10.4, 7.5, 23.5);
  const CAM_COMPACT_TARGET = new THREE.Vector3(-3.0, 3.0, -14.0);
  const camera = new THREE.PerspectiveCamera(41, 16 / 9, 0.1, 240);

  /* ---------- Lights ---------- */
  const hemi = new THREE.HemisphereLight(0xffd7b2, 0x243c48, 1.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffb176, 3.2);
  sun.position.set(-26, 22, 6);
  sun.target.position.set(0, 0, -12);
  scene.add(sun);
  scene.add(sun.target);
  if (useShadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera;
    sc.left = -27;
    sc.right = 27;
    sc.top = 26;
    sc.bottom = -26;
    sc.near = 1;
    sc.far = 95;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
  }
  const fill = new THREE.DirectionalLight(0x86bfff, 0.7);
  fill.position.set(16, 12, 22);
  scene.add(fill);

  /* ---------- Material helpers ---------- */
  const matCache = new Map();
  function mat(color, roughness = 0.7, metalness = 0.05) {
    const key = `${color}-${roughness}-${metalness}`;
    if (!matCache.has(key)) {
      matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness }));
    }
    return matCache.get(key);
  }
  function basicMat(color, opacity = 1, transparent = false) {
    const key = `b-${color}-${opacity}-${transparent}`;
    if (!matCache.has(key)) {
      matCache.set(
        key,
        new THREE.MeshBasicMaterial({ color, opacity, transparent, depthWrite: !transparent }),
      );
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
  function plane(parent, w, h, material, x, y, z, rotX = -Math.PI / 2) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.rotation.x = rotX;
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  const Z_NEAR = 26;
  const Z_FAR = -62;
  const ROAD_SPAN = Z_NEAR - Z_FAR;
  const ROAD_LEN = ROAD_SPAN + 26;
  const ROAD_Z = (Z_NEAR + Z_FAR) / 2;
  const GATE_Z = -4;

  /* ---------- Environment: land, sea, beach ---------- */
  const ground = plane(scene, 260, 280, mat(0x21362c, 0.98, 0.0), 0, -0.07, -40);
  ground.receiveShadow = true;

  // Sea on the left side, with animated streak + glitter layers
  const SEA_X = -17.2;
  const seaMat = new THREE.MeshBasicMaterial({ map: waterTex, color: 0xffffff });
  const sea = plane(scene, 132, 220, seaMat, SEA_X - 66, -0.07, -48);
  const glitterMat = new THREE.MeshBasicMaterial({
    map: glitterTex,
    color: 0xffd9a8,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  const seaGlitter = plane(scene, 124, 208, glitterMat, SEA_X - 62, -0.045, -48);
  seaGlitter.renderOrder = 1;

  // Sun reflection corridor: a warm additive strip over the water on the left
  const corridorTex = canvasTexture(
    128,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        const cx = w / 2 + (rnd() - 0.5) * w * (0.25 + rnd() * 0.7);
        const edge = 1 - Math.abs(cx - w / 2) / (w / 2);
        ctx.fillStyle = `rgba(255,205,140,${(0.12 + rnd() * 0.45) * Math.max(0.1, edge)})`;
        ctx.fillRect(cx, rnd() * h, 6 + rnd() * 26, 1.2 + rnd() * 1.4);
      }
    },
    [2, 6],
  );
  const corridorMat = new THREE.MeshBasicMaterial({
    map: corridorTex,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  const corridor = plane(scene, 46, 210, corridorMat, SEA_X - 43, -0.04, -48);
  corridor.renderOrder = 2;

  // Foam line where the sea meets the sand
  const foam = plane(
    scene,
    0.55,
    200,
    new THREE.MeshBasicMaterial({
      color: 0xe8f1ee,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    }),
    SEA_X - 0.25,
    -0.055,
    -48,
  );
  foam.renderOrder = 3;

  // Beach: dry sand + darker wet strip
  const beach = plane(scene, 8.0, 150, mat(0x927b5d, 0.96, 0.0), SEA_X + 4.0, -0.03, -32);
  beach.receiveShadow = true;
  const wetSand = plane(scene, 1.7, 150, mat(0x6b6252, 0.9, 0.0), SEA_X + 0.9, -0.025, -32);
  wetSand.receiveShadow = true;

  // Distant mountains (hazy, mostly silhouettes in the fog)
  const mountainMat = mat(0x27465a, 1.0, 0.0);
  const mountainData = [
    [-58, -104, 30, 14],
    [-36, -110, 36, 15],
    [-13, -116, 46, 16],
    [14, -112, 34, 14],
    [42, -106, 32, 13],
  ];
  for (const [x, z, r, h] of mountainData) {
    const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5, 1, true), mountainMat);
    peak.position.set(x, h / 2 - 0.8, z);
    peak.rotation.y = rnd() * Math.PI;
    scene.add(peak);
  }

  /* ---------- Road, shoulders, curbs, markings ---------- */
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.1,
  });
  const road = plane(scene, 17.4, ROAD_LEN, roadMat, 0, 0, ROAD_Z);
  road.receiveShadow = true;

  // Concrete shoulders / promenades
  const promenadeMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    color: 0xb9c0bf,
    roughness: 0.9,
    metalness: 0.04,
  });
  const rightSidewalk = box(scene, 2.7, 0.16, ROAD_LEN, promenadeMat, 11.15, 0.06, ROAD_Z);
  rightSidewalk.receiveShadow = true;
  rightSidewalk.castShadow = false;
  const leftPromenade = plane(scene, 1.15, ROAD_LEN, promenadeMat, -9.28, 0.012, ROAD_Z);
  leftPromenade.receiveShadow = true;
  // Right-side grass/border strip
  const rightLawn = plane(scene, 70, ROAD_LEN + 20, mat(0x1f352b, 0.98, 0.0), 47.6, -0.02, ROAD_Z);
  rightLawn.receiveShadow = true;

  // Curbs
  const curbMat = mat(0x7f8687, 0.86, 0.05);
  const curbR = box(scene, 0.2, 0.22, ROAD_LEN, curbMat, 9.82, 0.09, ROAD_Z);
  curbR.receiveShadow = true;
  const curbL = box(scene, 0.16, 0.14, ROAD_LEN, curbMat, -8.78, 0.05, ROAD_Z);
  curbL.receiveShadow = true;

  // Median: concrete barrier + hedge
  const medianBase = box(scene, 0.86, 0.34, ROAD_LEN, mat(0x3c464c, 0.85, 0.08), 0, 0.17, ROAD_Z);
  medianBase.receiveShadow = true;
  medianBase.castShadow = useShadows;
  const hedge = box(scene, 0.58, 0.34, ROAD_LEN, mat(0x1b5a3e, 0.95, 0.0), 0, 0.5, ROAD_Z);
  hedge.receiveShadow = true;
  hedge.castShadow = useShadows;

  // Lane markings via InstancedMesh
  {
    const dashGeo = new THREE.PlaneGeometry(0.11, 2.2);
    dashGeo.rotateX(-Math.PI / 2);
    const dashMat = new THREE.MeshBasicMaterial({
      color: 0xe9ece6,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const lineXs = [-5.85, -3.25, 3.25, 5.85];
    const zs = [];
    for (let z = Z_FAR - 8; z <= Z_NEAR + 12; z += 5.2) zs.push(z);
    const dashes = new THREE.InstancedMesh(dashGeo, dashMat, lineXs.length * zs.length);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const x of lineXs) {
      for (const z of zs) {
        dummy.position.set(x, 0.018, z);
        dummy.updateMatrix();
        dashes.setMatrixAt(idx++, dummy.matrix);
      }
    }
    dashes.instanceMatrix.needsUpdate = true;
    scene.add(dashes);

    const edgeMat = new THREE.MeshBasicMaterial({
      color: 0xe4e6e0,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    for (const x of [-8.42, 8.42]) {
      const edge = plane(scene, 0.13, ROAD_LEN, edgeMat, x, 0.02, ROAD_Z);
      edge.renderOrder = 1;
    }
  }

  /* ---------- Buildings along the right side ---------- */
  const buildingBodyMats = [
    mat(0x37454e, 0.9, 0.05),
    mat(0x4a4039, 0.9, 0.05),
    mat(0x2f3c45, 0.9, 0.05),
  ];
  const roofMat = mat(0x20292f, 0.92, 0.05);
  const winWarm = new THREE.MeshBasicMaterial({ color: 0xffc978, toneMapped: false });
  const winWarmSoft = new THREE.MeshBasicMaterial({ color: 0xe0a25c, toneMapped: false });
  const winDark = new THREE.MeshBasicMaterial({ color: 0x16222c, toneMapped: false });

  function addBuilding(x, z, w, d, h, variant, cols) {
    const body = box(scene, w, h, d, buildingBodyMats[variant % 3], x, h / 2 - 0.03, z);
    body.castShadow = useShadows;
    const roof = box(scene, w + 0.35, 0.22, d + 0.35, roofMat, x, h + 0.06, z);
    roof.castShadow = useShadows;
    // Small rooftop tank / box
    box(scene, 1.3, 0.9, 1.1, roofMat, x + w * 0.18, h + 0.6, z - d * 0.15);
    // Windows on the facade facing the avenue (-X side)
    const faceX = x - w / 2 - 0.02;
    const rows = Math.max(1, Math.floor((h - 1.4) / 1.75));
    const spacing = 1.25;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wz = z - ((cols - 1) * spacing) / 2 + c * spacing;
        const wy = 1.55 + r * 1.75;
        const tone = rnd();
        const winMat = tone > 0.42 ? winWarm : tone > 0.22 ? winWarmSoft : winDark;
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.92), winMat);
        win.position.set(faceX, wy, wz);
        win.rotation.y = -Math.PI / 2;
        scene.add(win);
        // Window frame sill
        box(scene, 0.06, 0.08, 0.8, roofMat, faceX + 0.01, wy - 0.5, wz);
      }
    }
  }
  const buildingDefs = isMobile
    ? [
        [18.4, 7, 9, 7, 6.8, 0, 3],
        [18.8, -12, 9, 8, 8.6, 1, 3],
        [19.2, -30, 10, 9, 7.4, 2, 3],
      ]
    : [
        [18.4, 7, 9, 7, 6.8, 0, 3],
        [18.8, -7.5, 9, 8, 8.6, 1, 3],
        [19.2, -21, 10, 8, 6.2, 2, 3],
        [19.6, -35, 11, 9, 9.2, 0, 4],
        [19.0, -50, 10, 9, 7.2, 1, 3],
      ];
  for (const def of buildingDefs) addBuilding(...def);

  /* ---------- Street lamps (emissive head + glow sprite + light pool) ---------- */
  const poleMat = mat(0x1b232a, 0.7, 0.3);
  const lampHeadMat = new THREE.MeshBasicMaterial({ color: 0xffe6b0, toneMapped: false });
  const poolMat = new THREE.MeshBasicMaterial({
    map: poolTex,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  const poleGeo = new THREE.CylinderGeometry(0.075, 0.11, 1, 7);
  function addLamp(x, z, armDir, height, baseY) {
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.scale.y = height;
    pole.position.set(x, baseY + height / 2, z);
    pole.castShadow = useShadows;
    scene.add(pole);
    box(scene, 1.2, 0.07, 0.07, poleMat, x + armDir * 0.56, baseY + height - 0.06, z);
    box(scene, 0.42, 0.13, 0.26, lampHeadMat, x + armDir * 1.12, baseY + height - 0.16, z);
    const glow = makeGlowSprite(0xffc681, 2.7, 2.0, 0.9);
    glow.position.set(x + armDir * 1.12, baseY + height - 0.2, z);
    scene.add(glow);
    const pool = plane(scene, 6.2, 7.6, poolMat, x + armDir * 1.3, 0.032, z);
    pool.renderOrder = 1;
  }
  const lampZs = isMobile ? [6, -12, -30] : [8, -6, -20, -34, -48];
  for (const z of lampZs) addLamp(10.35, z, -1, 4.9, 0.14);
  if (!isMobile) addLamp(-10.15, -12, 1, 4.6, 0);

  /* ---------- Palm trees with gentle sway ---------- */
  const palmTrunkMat = mat(0x6b5138, 0.95, 0.0);
  const palmLeafMats = [mat(0x16583e, 0.86, 0.0), mat(0x22774f, 0.86, 0.0)];
  const palmTrunkGeo = new THREE.CylinderGeometry(0.13, 0.24, 4.8, 7);
  const palmFrondGeo = new THREE.ConeGeometry(0.32, 3.0, 4, 1);
  palmFrondGeo.translate(0, 1.5, 0);
  const coconutGeo = new THREE.SphereGeometry(0.15, 8, 6);
  const coconutMat = mat(0x4b3421, 0.95, 0.0);
  const palms = [];
  function addPalm(x, z, scale, baseY, phase) {
    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    const trunk = new THREE.Mesh(palmTrunkGeo, palmTrunkMat);
    trunk.scale.set(scale, scale, scale);
    trunk.position.y = 2.4 * scale;
    trunk.castShadow = useShadows;
    trunk.receiveShadow = useShadows;
    group.add(trunk);
    const crown = new THREE.Group();
    crown.position.y = 4.74 * scale;
    group.add(crown);
    // Outer ring (more horizontal) + inner ring (more upright)
    const ringA = 6;
    for (let i = 0; i < ringA; i++) {
      const leaf = new THREE.Mesh(palmFrondGeo, palmLeafMats[i % 2]);
      leaf.scale.set(scale * (0.95 + rnd() * 0.2), scale * (0.9 + rnd() * 0.25), scale * 0.95);
      leaf.rotation.set(0, (i / ringA) * Math.PI * 2 + phase, 1.08 + rnd() * 0.16, "YXZ");
      leaf.castShadow = useShadows;
      crown.add(leaf);
    }
    const ringB = 5;
    for (let i = 0; i < ringB; i++) {
      const leaf = new THREE.Mesh(palmFrondGeo, palmLeafMats[(i + 1) % 2]);
      leaf.scale.set(scale * 0.8, scale * (0.78 + rnd() * 0.18), scale * 0.8);
      leaf.rotation.set(0, (i / ringB) * Math.PI * 2 + phase + 0.55, 0.62 + rnd() * 0.15, "YXZ");
      leaf.castShadow = useShadows;
      crown.add(leaf);
    }
    for (let i = 0; i < 3; i++) {
      const nut = new THREE.Mesh(coconutGeo, coconutMat);
      const a = (i / 3) * Math.PI * 2 + phase;
      nut.position.set(Math.cos(a) * 0.24 * scale, -0.12 * scale, Math.sin(a) * 0.24 * scale);
      crown.add(nut);
    }
    scene.add(group);
    palms.push({ crown, phase });
  }
  const rightPalms = isMobile
    ? [[12.3, 2.2, 1.0], [12.15, -14, 1.06], [12.2, -30, 0.95]]
    : [[12.35, 3.0, 1.0], [12.2, -9.5, 1.06], [12.1, -22, 1.0], [12.25, -35, 1.06], [12.15, -47, 0.94]];
  rightPalms.forEach(([x, z, s], i) => addPalm(x, z, s, 0.14, i * 1.37));
  const leftPalms = isMobile
    ? [[-11.1, -8, 0.98], [-11.2, -26, 1.0]]
    : [[-11.15, 9, 0.94], [-11.1, -5, 1.05], [-11.2, -19, 1.0], [-11.15, -33, 0.96]];
  leftPalms.forEach(([x, z, s], i) => addPalm(x, z, s, -0.02, i * 2.1 + 0.6));

  /* ---------- Virtual gate ---------- */
  const gateGroup = new THREE.Group();
  scene.add(gateGroup);
  {
    const white = new THREE.MeshBasicMaterial({ color: 0xf5f7f3, toneMapped: false });
    const under = new THREE.MeshBasicMaterial({
      color: 0x060c10,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const glowBand = new THREE.MeshBasicMaterial({
      color: 0x1fd28d,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const band = plane(gateGroup, 17.2, 1.9, glowBand, 0, 0.026, GATE_Z);
    band.renderOrder = 1;
    for (const [x, w] of [[-4.6, 7.8], [4.6, 7.8]]) {
      const shadow = plane(gateGroup, w + 0.34, 0.5, under, x, 0.028, GATE_Z);
      shadow.renderOrder = 2;
      const line = plane(gateGroup, w, 0.24, white, x, 0.038, GATE_Z);
      line.renderOrder = 3;
    }
    const nodeGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.07, 16);
    const postMat = new THREE.MeshBasicMaterial({
      color: 0xbdf7df,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const postGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6);
    for (const x of [-8.5, -0.7, 0.7, 8.5]) {
      const node = new THREE.Mesh(nodeGeo, white);
      node.position.set(x, 0.05, GATE_Z);
      gateGroup.add(node);
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(x, 0.8, GATE_Z);
      gateGroup.add(post);
      const topGlow = makeGlowSprite(0x59f0b4, 1.1, 1.1, 0.8);
      topGlow.position.set(x, 1.55, GATE_Z);
      gateGroup.add(topGlow);
    }
    for (const x of [-5.85, -3.25, 3.25, 5.85]) {
      const tick = plane(gateGroup, 0.13, 0.78, white, x, 0.036, GATE_Z);
      tick.renderOrder = 3;
    }
  }

  /* ---------- Crossing pulses (pooled) ---------- */
  const pulseGeo = new THREE.RingGeometry(0.55, 0.78, 32);
  const pulses = [];
  for (let i = 0; i < 10; i++) {
    const material = new THREE.MeshBasicMaterial({
      color: 0x2ee59a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(pulseGeo, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, 0.07, GATE_Z);
    mesh.visible = false;
    mesh.renderOrder = 4;
    scene.add(mesh);
    pulses.push({ mesh, material, age: 0, life: 0.8, active: false });
  }
  function spawnPulse(x) {
    let ring = pulses.find((p) => !p.active);
    if (!ring) ring = pulses.reduce((a, b) => (a.age > b.age ? a : b));
    ring.active = true;
    ring.age = 0;
    ring.mesh.position.x = x;
    ring.mesh.scale.set(0.7, 0.7, 1);
    ring.material.opacity = 0.95;
    ring.mesh.visible = true;
  }
  function updatePulses(delta) {
    for (const ring of pulses) {
      if (!ring.active) continue;
      ring.age += delta;
      const t = ring.age / ring.life;
      if (t >= 1) {
        ring.active = false;
        ring.mesh.visible = false;
        ring.material.opacity = 0;
        continue;
      }
      const s = 0.7 + t * 2.3;
      ring.mesh.scale.set(s, s, 1);
      ring.material.opacity = 0.95 * (1 - t);
    }
  }

  /* ---------- Vehicles ---------- */
  const CLASS_META = { car: { initial: "C" }, moto: { initial: "M" }, bus: { initial: "B" }, truck: { initial: "T" } };
  const LANE_DEFS = [
    { gate: "left", x: -7.15, dir: -1, speed: 10.6, vehicles: ["car:blue", "moto:pink"] },
    { gate: "left", x: -4.55, dir: -1, speed: 12.0, vehicles: ["car:silver", "bus:green"] },
    { gate: "left", x: -1.95, dir: -1, speed: 13.2, vehicles: ["car:white", "car:blue"] },
    { gate: "right", x: 1.95, dir: 1, speed: 14.4, vehicles: ["car:white", "moto:pink"] },
    { gate: "right", x: 4.55, dir: 1, speed: 12.2, vehicles: ["truck:orange", "car:silver"] },
    { gate: "right", x: 7.15, dir: 1, speed: 10.2, vehicles: ["moto:pink", "car:white"] },
  ];
  const mobileLimits = isMobile ? { car: 3, moto: 2, bus: 1, truck: 1 } : null;
  const kept = { car: 0, moto: 0, bus: 0, truck: 0 };
  const vehicles = [];

  LANE_DEFS.forEach((lane, laneIndex) => {
    const list = lane.vehicles;
    const count = list.length;
    list.forEach((spec, i) => {
      const [className, colorName] = spec.split(":");
      let hidden = false;
      if (mobileLimits) {
        if (kept[className] < mobileLimits[className]) kept[className] += 1;
        else hidden = true;
      }
      const { group, top, length } = createVehicle(className, PALETTE[colorName] ?? PALETTE.white, {
        halos: true,
        haloScale: isMobile ? 0.92 : 1,
        blob: !useShadows,
        shadow: useShadows,
      });
      const startZ = Z_FAR + ((((i + 0.5) / count) * ROAD_SPAN + laneIndex * 5.2) % ROAD_SPAN);
      const vehicle = {
        mesh: group,
        className,
        colorName,
        laneX: lane.x,
        dir: lane.dir,
        speed: lane.speed + (i % 2 ? 0.55 : -0.35),
        z: startZ,
        top,
        length,
        status: "ok",
        statusUntil: 0,
        hidden,
      };
      if (!hidden) {
        group.position.set(lane.x, 0, startZ);
        group.rotation.y = lane.dir === 1 ? 0 : Math.PI;
        scene.add(group);
      }
      vehicles.push(vehicle);
    });
  });

  let chipCountLimit = isMobile ? 3 : 5;
  const chips = [];
  if (chipsEl) {
    chipsEl.innerHTML = "";
    for (const vehicle of vehicles) {
      if (vehicle.hidden) continue;
      const chip = document.createElement("div");
      chip.className = "map-chip";
      chip.innerHTML = `<span class="map-chip-badge ${vehicle.className}">${CLASS_META[vehicle.className].initial}</span><span class="map-chip-speed"></span><span class="map-chip-unit">km/h</span><span class="map-chip-dot"></span>`;
      chip.querySelector(".map-chip-speed").textContent = String(Math.round(vehicle.speed * 3.6));
      chip.style.display = "none";
      chipsEl.appendChild(chip);
      chips.push({ el: chip, dot: chip.querySelector(".map-chip-dot"), vehicle, half: 44 });
    }
  }

  /* ---------- Simulated HUD ---------- */
  const hud = {
    total: document.querySelector('[data-hud="total"]'),
    flow: document.querySelector('[data-hud="flow"]'),
    avg: document.querySelector('[data-hud="avg"]'),
    car: document.querySelector('[data-hud="car"]'),
    moto: document.querySelector('[data-hud="moto"]'),
    bus: document.querySelector('[data-hud="bus"]'),
    truck: document.querySelector('[data-hud="truck"]'),
  };
  const classTotals = { car: 0, moto: 0, bus: 0, truck: 0 };
  const crossedSpeeds = [];
  const crossingTimes = [];
  let simTime = 0;
  let totalCrossings = 0;

  const formatNumber = (value) => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u2009");

  function updateHud() {
    if (!hud.total) return;
    hud.total.textContent = String(totalCrossings);
    for (const [className, el] of Object.entries({ car: hud.car, moto: hud.moto, bus: hud.bus, truck: hud.truck })) {
      if (el) el.textContent = String(classTotals[className]);
    }
    const windowSize = 14;
    const recent = crossingTimes.filter((t) => t >= simTime - windowSize).length;
    const duration = Math.max(1, Math.min(windowSize, simTime));
    const flow = totalCrossings ? Math.round((recent * 3600) / duration) : 0;
    if (hud.flow) hud.flow.innerHTML = `${formatNumber(flow)} <small>veh/h</small>`;
    if (crossedSpeeds.length) {
      const avg = crossedSpeeds.reduce((a, b) => a + b, 0) / crossedSpeeds.length;
      if (hud.avg) hud.avg.innerHTML = `${Math.round(avg)} <small>km/h</small>`;
    }
  }

  function onCross(vehicle) {
    totalCrossings += 1;
    classTotals[vehicle.className] += 1;
    crossedSpeeds.push(vehicle.speed * 3.6);
    if (crossedSpeeds.length > 90) crossedSpeeds.shift();
    crossingTimes.push(simTime);
    while (crossingTimes.length && crossingTimes[0] < simTime - 16) crossingTimes.shift();
    vehicle.status = "cross";
    vehicle.statusUntil = simTime + 1.15;
    spawnPulse(vehicle.laneX);
    updateHud();
  }

  function stepVehicle(vehicle, dt) {
    if (vehicle.hidden) return;
    const oldZ = vehicle.z;
    let z = vehicle.z + vehicle.dir * vehicle.speed * dt;
    let wrapped = false;
    if (vehicle.dir === -1 && z < Z_FAR) {
      z += ROAD_SPAN;
      wrapped = true;
    } else if (vehicle.dir === 1 && z > Z_NEAR) {
      z -= ROAD_SPAN;
      wrapped = true;
    }
    vehicle.z = z;
    vehicle.mesh.position.z = z;
    if (!wrapped) {
      const crossed =
        vehicle.dir === -1 ? oldZ > GATE_Z && z <= GATE_Z : oldZ < GATE_Z && z >= GATE_Z;
      if (crossed) onCross(vehicle);
    }
    if (vehicle.status === "cross" && simTime >= vehicle.statusUntil) vehicle.status = "ok";
  }

  /* ---------- Projected chips (kept inside the scene, clear of overlays) ---------- */
  const copyEl = hero?.querySelector(".hero-copy") || null;
  const metricsEl = hero?.querySelector(".hero-metrics:not([hidden])") || null;
  const bottomEl = hero?.querySelector(".hero-bottom") || null;
  const topStrip = hero?.querySelector(".stage-mode") || null;
  const projected = new THREE.Vector3();
  const statusColor = { ok: "ok", cross: "cross" };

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
    const candidates = [];
    for (const chip of chips) {
      const vehicle = chip.vehicle;
      if (vehicle.hidden) continue;
      projected.set(vehicle.laneX, vehicle.top + 0.3, vehicle.z).project(camera);
      if (projected.z < -1 || projected.z > 1) continue;
      if (projected.x < -1.05 || projected.x > 1.05 || projected.y < -1.06 || projected.y > 1.06) continue;
      const half = chip.half;
      if (rect.width < half * 2 + 12 || maxBottom - minTop < 40) continue;
      let sx = (projected.x * 0.5 + 0.5) * rect.width;
      let sy = (-projected.y * 0.5 + 0.5) * rect.height;
      // Keep the label inside the stage, even when its vehicle is near an edge.
      sx = Math.min(Math.max(sx, half + 5), rect.width - half - 5);
      sy = Math.min(Math.max(sy, minTop + 29), maxBottom + 7);
      const box = {
        left: sx - half,
        right: sx + half,
        top: sy - 29,
        bottom: sy - 7,
      };
      const blocked = blockers.some(
        (r) => box.left < r.right && box.right > r.left && box.top < r.bottom && box.bottom > r.top,
      );
      if (blocked) continue;
      const score =
        (vehicle.status === "cross" ? 1000 : 0) + sy - Math.abs(sx - rect.width * 0.62) * 0.12;
      candidates.push({ chip, sx, sy, box, score });
    }
    candidates.sort((a, b) => b.score - a.score);
    const selected = [];
    const gap = 5;
    for (const candidate of candidates) {
      if (selected.length >= chipCountLimit) break;
      const overlaps = selected.some(
        (item) =>
          candidate.box.left < item.box.right + gap &&
          candidate.box.right > item.box.left - gap &&
          candidate.box.top < item.box.bottom + gap &&
          candidate.box.bottom > item.box.top - gap,
      );
      if (!overlaps) selected.push(candidate);
    }
    const selectedByChip = new Map(selected.map((item) => [item.chip, item]));
    for (const chip of chips) {
      const item = selectedByChip.get(chip);
      if (!item) {
        chip.el.style.display = "none";
        continue;
      }
      chip.el.style.display = "inline-flex";
      chip.el.style.left = `${item.sx.toFixed(1)}px`;
      chip.el.style.top = `${item.sy.toFixed(1)}px`;
      chip.dot.className = `map-chip-dot ${statusColor[chip.vehicle.status] || "ok"}`;
    }
  }

  /* ---------- Camera / resize ---------- */
  const sceneEl = canvas.parentElement;
  let viewWidth = 1;
  let viewHeight = 1;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

  function basePixelRatio() {
    const cap = viewWidth < 700 ? 1.3 : 1.7;
    return Math.min(window.devicePixelRatio || 1, cap);
  }
  let pixelRatio = basePixelRatio();

  function applyCamera(drift = 0) {
    const aspect = camera.aspect;
    const compact = aspect < 1.4;
    const pos = compact ? CAM_COMPACT_POS : CAM_POS;
    const target = compact ? CAM_COMPACT_TARGET : CAM_TARGET;
    camera.position.set(
      pos.x + pointer.x * 0.9 + drift * 0.25,
      pos.y - pointer.y * 0.35,
      pos.z + pointer.x * 0.3,
    );
    camera.lookAt(
      target.x + pointer.x * 0.4 + drift * 0.25,
      target.y - pointer.y * 0.15,
      target.z,
    );
  }

  function resize() {
    const rect = sceneEl.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return;
    viewWidth = Math.round(rect.width);
    viewHeight = Math.round(rect.height);
    const aspect = viewWidth / viewHeight;
    const compact = aspect < 1.4;
    camera.aspect = aspect;
    camera.fov = compact ? (aspect < 1.05 ? 53 : 46) : 41;
    camera.updateProjectionMatrix();
    pixelRatio = basePixelRatio();
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(viewWidth, viewHeight, false);
    chipCountLimit = viewWidth < 700 ? 3 : 5;
    blockerCacheAt = 0;
    renderDirty = true;
  }

  let resizeObserver = null;
  if ("ResizeObserver" in window) {
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(sceneEl);
  } else {
    window.addEventListener("resize", resize);
  }

  const onPointerMove = (event) => {
    if (!hero) return;
    const rect = hero.getBoundingClientRect();
    pointer.tx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    pointer.ty = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
  };
  const onPointerLeave = () => {
    pointer.tx = 0;
    pointer.ty = 0;
  };
  if (hero && window.matchMedia("(pointer: fine)").matches) {
    hero.addEventListener("pointermove", onPointerMove, { passive: true });
    hero.addEventListener("pointerleave", onPointerLeave, { passive: true });
  }

  /* ---------- Controls / lifecycle ---------- */
  let active = true;
  let paused = false;
  let labelsOn = true;
  let started = false;
  let disposed = false;
  let renderDirty = true;
  let rafId = 0;

  function syncLabels() {
    chipsEl?.classList.toggle("is-off", !labelsOn);
  }

  function prewarm(seconds) {
    const dt = 1 / 30;
    const steps = Math.round(seconds / dt);
    for (let s = 0; s < steps; s++) {
      simTime += dt;
      for (const vehicle of vehicles) stepVehicle(vehicle, dt);
    }
    for (const ring of pulses) {
      ring.active = false;
      ring.mesh.visible = false;
      ring.material.opacity = 0;
    }
    for (const vehicle of vehicles) vehicle.status = "ok";
  }

  /* ---------- Render loop with adaptive resolution ---------- */
  let last = performance.now();
  let lastHud = 0;
  let adaptFrames = 0;
  let adaptTime = 0;

  function maybeAdapt(rawDelta) {
    if (captureMode || !started) return;
    if (rawDelta > 0.25) return; // tab switch / long pause: ignore sample
    adaptFrames += 1;
    adaptTime += rawDelta;
    if (adaptFrames < 70) return;
    const avg = adaptTime / adaptFrames;
    adaptFrames = 0;
    adaptTime = 0;
    const floor = viewWidth < 700 ? 0.82 : 1.0;
    if (avg > 0.032 && pixelRatio > floor) {
      pixelRatio = Math.max(floor, +(pixelRatio - 0.18).toFixed(2));
      renderer.setPixelRatio(pixelRatio);
      renderDirty = true;
    }
  }

  function frame(now) {
    if (disposed) return;
    rafId = requestAnimationFrame(frame);
    const rawDelta = (now - last) / 1000;
    last = now;
    if (!active) return;
    maybeAdapt(rawDelta);
    const delta = Math.min(0.05, Math.max(0, rawDelta));

    if (!paused) {
      simTime += delta;
      for (const vehicle of vehicles) stepVehicle(vehicle, delta);
      updatePulses(delta);

      // Gentle palm sway
      for (const palm of palms) {
        palm.crown.rotation.z = Math.sin(simTime * 1.15 + palm.phase) * 0.045;
        palm.crown.rotation.x = Math.sin(simTime * 0.85 + palm.phase * 1.6) * 0.03;
      }
      // Sea shimmer: scroll the water + glitter layers and breathe opacity
      waterTex.offset.y = (waterTex.offset.y + delta * 0.011) % 1;
      waterTex.offset.x = Math.sin(simTime * 0.12) * 0.02;
      glitterTex.offset.y = (glitterTex.offset.y - delta * 0.017) % 1;
      glitterMat.opacity = 0.58 + Math.sin(simTime * 0.9) * 0.2;
      corridorTex.offset.y = (corridorTex.offset.y - delta * 0.022) % 1;
      corridorMat.opacity = 0.72 + Math.sin(simTime * 0.7 + 1.2) * 0.16;

      // Camera parallax + slow breathing drift
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;
      const drift = captureMode ? 0 : Math.sin(simTime * 0.18) * 0.35;
      applyCamera(drift);
    }

    if (!paused || renderDirty) {
      renderer.render(scene, camera);
      renderDirty = false;
      if (!started) {
        started = true;
        onReady?.();
      }
    }
    updateChips();
    if (now - lastHud > 250) {
      if (!paused) updateHud();
      lastHud = now;
    }
  }

  prewarm(10.5);
  updateHud();
  syncLabels();
  resize();
  applyCamera(0);
  requestAnimationFrame(frame);

  /* ---------- Public controller ---------- */
  return {
    setActive(value) {
      const next = Boolean(value);
      if (active === next) return;
      active = next;
      last = performance.now();
    },
    setPaused(value) {
      paused = Boolean(value);
      if (!paused) last = performance.now();
      renderDirty = true;
    },
    setLabels(value) {
      labelsOn = Boolean(value);
      syncLabels();
    },
    setGate(value) {
      gateGroup.visible = Boolean(value);
      renderDirty = true;
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      else window.removeEventListener("resize", resize);
      hero?.removeEventListener("pointermove", onPointerMove);
      hero?.removeEventListener("pointerleave", onPointerLeave);
      pulses.forEach((p) => p.material.dispose());
      pulseGeo.dispose();
      renderer.dispose();
    },
  };
}
