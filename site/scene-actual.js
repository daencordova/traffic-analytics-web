/* Current scene: illustrative coastal avenue at dusk, inspired by Cumaná.
   Purely decorative and simulated: it uses no video and no real data.
   Loaded on demand by scene.js (dynamic import) so the initial page stays light. */

import * as THREE from "./assets/vendor/three/three.module.min.js";
import { PALETTE, createVehicle, createPalm, makeGlowSprite, unitBox } from "./scene-vehicles.js";
import { createEnvMap, createSkyDome, normalMapFromCanvas } from "./scene-env.js";
import { createTrackingOverlay } from "./scene-overlay.js";
import { createSceneRuntime } from "./scene-runtime.js";
import { createPostFX } from "./scene-postfx.js";
import { compactHudCount, percentile } from "./scene-theme.js";
import { postfxProfileFor, qualityPixelRatioCap, qualityState } from "./scene-quality.js";

/* Procedural textures are deterministic (seeded rnd), so they are generated
   once and reused when the scene is recreated (e.g. after reduced-motion or a
   context loss). Three re-uploads canvas textures to a fresh context. */
const texCache = new Map();
function cachedTexture(key, make) {
  if (!texCache.has(key)) texCache.set(key, make());
  return texCache.get(key);
}

export function createActualScene({ canvas, chipsEl, hero, onReady, onContextLost }) {
  const params = new URLSearchParams(window.location.search);
  const captureMode = params.has("capture");
  const mobileQuery = window.matchMedia("(max-width: 760px)");
  let isMobile = mobileQuery.matches;
  const sceneEl = canvas.parentElement;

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
  renderer.toneMappingExposure = 1.06;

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

  /* ---------- Ground textures ---------- */

  const scene = new THREE.Scene();
  const skyDome = createSkyDome("actual", 210);
  scene.add(skyDome.mesh);
  scene.fog = new THREE.FogExp2(0x6a5a66, 0.0068);
  const envMap = createEnvMap(renderer, "actual");
  scene.environment = envMap;
  scene.environmentIntensity = 0.9;

  const drawAsphalt = (ctx, w, h) => {
    ctx.fillStyle = "#252d35";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const s = 0.6 + rnd() * 1.8;
      const bright = rnd() > 0.52;
      ctx.fillStyle = bright
        ? `rgba(255,255,255,${0.02 + rnd() * 0.07})`
        : `rgba(0,0,0,${0.04 + rnd() * 0.13})`;
      ctx.fillRect(x, y, s, s);
    }
    // Subtle tire-polish bands
    ctx.fillStyle = "rgba(180,195,205,0.045)";
    ctx.fillRect(w * 0.18, 0, w * 0.14, h);
    ctx.fillRect(w * 0.68, 0, w * 0.14, h);
    ctx.fillStyle = "rgba(0,0,0,0.08)";
    ctx.fillRect(w * 0.32, 0, w * 0.1, h);
    ctx.fillRect(w * 0.82, 0, w * 0.1, h);
    ctx.strokeStyle = "rgba(8,12,16,0.36)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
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
  };
  const asphaltTex = cachedTexture("actual-asphalt", () => canvasTexture(512, 512, drawAsphalt, [2, 16]));
  const asphaltNormal = cachedTexture("actual-asphalt-normal", () => normalMapFromCanvas(renderer, drawAsphalt, 256, 1.8, [2, 16]));
  const asphaltRough = cachedTexture("actual-asphalt-rough", () => canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#b4b4b4";
      ctx.fillRect(0, 0, w, h);
      // smoother tire tracks and damp patches catch the sunset reflection
      ctx.fillStyle = "rgba(92,92,92,0.75)";
      ctx.fillRect(w * 0.17, 0, w * 0.16, h);
      ctx.fillRect(w * 0.67, 0, w * 0.16, h);
      for (let i = 0; i < 14; i++) {
        ctx.fillStyle = `rgba(70,70,70,${0.12 + rnd() * 0.22})`;
        ctx.beginPath();
        ctx.ellipse(rnd() * w, rnd() * h, 8 + rnd() * 26, 5 + rnd() * 16, rnd() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [2, 16],
  ));
  asphaltRough.colorSpace = THREE.NoColorSpace;

  const sidewalkTex = cachedTexture("actual-sidewalk", () => canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#6d7473";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1500; i++) {
        ctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.09)";
        const s = 1 + rnd() * 2;
        ctx.fillRect(rnd() * w, rnd() * h, s, s);
      }
      // Large damp/dirty patches
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = `rgba(30,36,38,${0.05 + rnd() * 0.08})`;
        ctx.beginPath();
        ctx.ellipse(rnd() * w, rnd() * h, 12 + rnd() * 34, 8 + rnd() * 22, rnd() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(20,26,30,0.42)";
      ctx.lineWidth = 2;
      for (let gx = 0; gx <= 2; gx++) {
        ctx.beginPath();
        ctx.moveTo((w / 2) * gx, 0);
        ctx.lineTo((w / 2) * gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy <= 2; gy++) {
        ctx.beginPath();
        ctx.moveTo(0, (h / 2) * gy);
        ctx.lineTo(w, (h / 2) * gy);
        ctx.stroke();
      }
    },
    [1, 24],
  ));

  const poolTex = cachedTexture("actual-pool", () => canvasTexture(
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
  ));

  /* ---------- Camera ---------- */
  // Three CCTV-style presets: avenue default, raised corner and pole-mounted
  // view over the virtual gate. Transitions are eased in applyCamera().
  const CAM_PRESETS = [
    {
      name: "Avenida",
      pos: new THREE.Vector3(10.4, 5.8, 23.5),
      target: new THREE.Vector3(-3.6, 2.5, -14.0),
      compactPos: new THREE.Vector3(10.8, 6.5, 25.5),
      compactTarget: new THREE.Vector3(-2.8, 2.4, -12.0),
    },
    {
      name: "Esquina",
      pos: new THREE.Vector3(17.2, 8.2, 11.0),
      target: new THREE.Vector3(-1.2, 1.6, -7.5),
      compactPos: new THREE.Vector3(16.4, 8.9, 13.5),
      compactTarget: new THREE.Vector3(-0.4, 1.3, -5.5),
    },
    {
      name: "Poste",
      pos: new THREE.Vector3(8.9, 6.1, -4.6),
      target: new THREE.Vector3(-2.2, 1.5, -13.5),
      compactPos: new THREE.Vector3(9.4, 6.9, -1.6),
      compactTarget: new THREE.Vector3(-1.4, 1.1, -11.5),
    },
  ];
  let camIndex = 0;
  const camPos = CAM_PRESETS[0].pos.clone();
  const camTarget = CAM_PRESETS[0].target.clone();
  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 260);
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
    bloom: 0.5,
    threshold: 0.7,
  });

  /* ---------- Lights ---------- */
  const hemi = new THREE.HemisphereLight(0xffd2ac, 0x223844, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffb070, 3.35);
  sun.position.set(-24, 13, 8);
  sun.target.position.set(0, 0, -12);
  scene.add(sun);
  scene.add(sun.target);
  if (useShadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    const sc = sun.shadow.camera;
    sc.left = -27;
    sc.right = 27;
    sc.top = 26;
    sc.bottom = -26;
    sc.near = 1;
    sc.far = 95;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
  }
  const fill = new THREE.DirectionalLight(0x82b4ff, 0.45);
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

  const Z_NEAR = 42;
  const Z_FAR = -120;
  const ROAD_SPAN = Z_NEAR - Z_FAR;
  const ROAD_LEN = ROAD_SPAN + 26;
  const ROAD_Z = (Z_NEAR + Z_FAR) / 2;
  const GATE_Z = -4;

  /* ---------- Environment: land, sea, beach ---------- */
  const ground = plane(scene, 260, 280, mat(0x21362c, 0.98, 0.0), 0, -0.07, -40);
  ground.receiveShadow = true;

  // Sea on the left side: custom animated shader with a tileable procedural
  // normal map (two scrolling layers), large swell shading, Fresnel, sun
  // glitter, breaking crests, shoreline foam and matching exponential fog.
  const SEA_X = -17.2;
  const waterNormalTex = cachedTexture("actual-water-normal", () =>
    normalMapFromCanvas(
      renderer,
      (ctx, w, h) => {
        const img = ctx.createImageData(w, h);
        const data = img.data;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const u = (x / w) * Math.PI * 2;
            const v = (y / h) * Math.PI * 2;
            const hgt =
              Math.sin(u * 3 + v + 0.4) +
              0.55 * Math.sin(u * 5 - v * 2 + 1.3) +
              0.35 * Math.sin(u * 7 + v * 4 + 2.1) +
              0.25 * Math.sin(u * 2 - v * 5 + 0.7);
            const val = Math.round((hgt / 2.15 * 0.5 + 0.5) * 255);
            const i = (y * w + x) * 4;
            data[i] = val;
            data[i + 1] = val;
            data[i + 2] = val;
            data[i + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
      },
      256,
      2.6,
      [1, 1],
    ),
  );
  const waterUniforms = {
    uTime: { value: 0 },
    uNormal: { value: waterNormalTex },
    uSun: { value: new THREE.Color(0xffc98f) },
    uDeep: { value: new THREE.Color(0x052033) },
    uMid: { value: new THREE.Color(0x0e5b7a) },
    uSky: { value: new THREE.Color(0x6e7488) },
    uFog: { value: new THREE.Color(0x6a5a66) },
    uFogDensity: { value: 0.0068 },
    uSunDir: { value: new THREE.Vector3(-0.5, 0.2, -0.85).normalize() },
    uNight: { value: 0 },
    uLampCount: { value: 0 },
    uLampPos: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) },
    uLampColor: { value: new THREE.Color(0xffc681) },
  };
  const seaMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime;
      uniform sampler2D uNormal;
      uniform vec3 uSun;
      uniform vec3 uDeep;
      uniform vec3 uMid;
      uniform vec3 uSky;
      uniform vec3 uFog;
      uniform float uFogDensity;
      uniform vec3 uSunDir;
      uniform float uNight;
      uniform int uLampCount;
      uniform vec3 uLampPos[8];
      uniform vec3 uLampColor;
      varying vec3 vWorldPos;

      float waveHeight(vec2 p, float t) {
        return sin(p.x * 0.18 + p.y * 0.09 + t * 0.95) * 0.62
             + sin(p.x * 0.34 - p.y * 0.19 - t * 1.35) * 0.32
             + sin(p.x * 0.08 + p.y * 0.26 + t * 0.55) * 0.42;
      }

      vec2 normalAt(vec2 uv) {
        return texture2D(uNormal, uv).xy * 2.0 - 1.0;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float t = uTime;

        vec2 nA = normalAt(p * 0.032 + vec2(t * 0.017, -t * 0.011));
        vec2 nB = normalAt(p * 0.071 + vec2(-t * 0.024, t * 0.016));

        float e = 0.8;
        float h0 = waveHeight(p, t);
        float hx = waveHeight(p + vec2(e, 0.0), t);
        float hz = waveHeight(p + vec2(0.0, e), t);
        vec3 swellN = normalize(vec3((h0 - hx) * 1.5, 1.25, (h0 - hz) * 1.5));
        vec3 detailN = vec3((nA.x + nB.x * 0.65) * 1.05, 0.0, (nA.y + nB.y * 0.65) * 1.05);
        vec3 n = normalize(swellN + detailN);

        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = max(dot(n, V), 0.0);
        float fres = pow(1.0 - ndv, 3.4);
        float slope = clamp(dot(n, normalize(vec3(-0.45, 0.72, -0.55))), 0.0, 1.0);

        float tone = clamp(0.12 + slope * 0.58 + h0 * 0.17, 0.0, 1.0);
        vec3 col = mix(uDeep, uMid, tone);
        col = mix(col, uSky, clamp(0.04 + fres * 0.42, 0.0, 0.48));

        vec3 sunDir = normalize(uSunDir);
        vec3 R = reflect(-V, n);
        float rdot = max(dot(R, sunDir), 0.0);
        float spec = pow(rdot, 160.0) * 3.2 + pow(rdot, 20.0) * 0.22;
        float sparkle = 0.5 + 0.5 * sin(p.x * 2.3 + t * 2.6) * sin(p.y * 3.1 - t * 2.0);
        float bandCenter = -52.0 + sin(p.y * 0.06 + t * 0.4) * 2.2;
        float band = exp(-pow((p.x - bandCenter) / 9.5, 2.0));
        float depthFade = clamp((cameraPosition.z - vWorldPos.z) / 110.0, 0.0, 1.0);
        col += uSun * (spec + band * (0.13 + 0.24 * sparkle) * depthFade);

        // Sun / moon column streak toward the light azimuth
        vec2 sunXZ = normalize(uSunDir.xz + vec2(1e-5));
        vec2 toCam = normalize((cameraPosition - vWorldPos).xz + vec2(1e-5));
        float sunAlign = pow(max(dot(toCam, sunXZ), 0.0), 6.0);
        float latOff = dot(vWorldPos.xz - cameraPosition.xz, vec2(-sunXZ.y, sunXZ.x));
        float sunStreak = sunAlign * exp(-latOff * latOff / 140.0);
        col += uSun * sunStreak * (0.2 + 0.55 * uNight) * depthFade;

        // Night lamp streaks reflected on the water
        for (int i = 0; i < 8; i++) {
          if (i >= int(uLampCount)) break;
          vec3 lamp = uLampPos[i].xyz;
          vec2 dl = lamp.xz - vWorldPos.xz;
          float distL = max(length(dl), 0.001);
          vec2 dirToLamp = dl / distL;
          vec2 viewLamp = normalize((lamp - cameraPosition).xz + vec2(1e-5));
          float align = pow(max(dot(dirToLamp, viewLamp), 0.0), 10.0);
          float streak = align * exp(-pow(distL / 24.0, 2.0));
          col += uLampColor * streak * 0.55 * uNight;
        }

        // breaking wave crests
        float crest = smoothstep(0.55, 1.0, slope * 0.62 + (h0 * 0.25 + 0.5) * 0.4 + nA.x * 0.5);
        crest *= smoothstep(0.15, 0.9, sparkle);
        col = mix(col, vec3(0.78, 0.88, 0.9), clamp(crest * 0.15, 0.0, 0.22));

        // moving shoreline surf
        float shore = smoothstep(-21.5, -17.1, vWorldPos.x);
        float surfLine = 0.5 + 0.5 * sin(vWorldPos.z * 0.75 - t * 1.5 + sin(vWorldPos.z * 0.2) * 1.2);
        float foam = shore * (0.25 + 0.55 * smoothstep(0.2, 0.9, surfLine));
        col = mix(col, vec3(0.84, 0.91, 0.9), clamp(foam, 0.0, 0.78));

        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = mix(col, uFog, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  plane(scene, 132, 260, seaMat, SEA_X - 66, -0.07, -58);
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xe8f1ee,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const foam = plane(scene, 0.55, 200, foamMat, SEA_X - 0.25, -0.055, -48);
  foam.renderOrder = 3;
  const foamMat2 = new THREE.MeshBasicMaterial({
    color: 0xe8f1ee,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
  const foam2 = plane(scene, 0.32, 196, foamMat2, SEA_X - 1.15, -0.055, -48);
  foam2.renderOrder = 3;

  // Beach: dry sand + darker wet strip
  const beach = plane(scene, 8.0, 190, mat(0x9c8463, 0.94, 0.0), SEA_X + 4.0, -0.03, -42);
  beach.receiveShadow = true;
  const wetSand = plane(scene, 1.9, 190, mat(0x6b6252, 0.34, 0.08), SEA_X + 0.9, -0.025, -42);
  wetSand.material.envMapIntensity = 1.1;
  wetSand.receiveShadow = true;

  // Distant coastal ridges: two hazy layered silhouettes instead of cones.
  function addRidge(z, color, peaks, baseY = 0) {
    const shape = new THREE.Shape();
    shape.moveTo(-170, -4);
    shape.lineTo(-170, baseY + 1.5);
    for (const [x, y] of peaks) shape.lineTo(x, baseY + y);
    shape.lineTo(170, baseY + 1.5);
    shape.lineTo(170, -4);
    shape.closePath();
    const mesh = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      new THREE.MeshBasicMaterial({ color, fog: true }),
    );
    mesh.position.set(0, 0, z);
    scene.add(mesh);
  }
  addRidge(-150, 0x46536b, [
    [-140, 9], [-118, 13], [-98, 8], [-76, 17], [-54, 10], [-30, 20], [-6, 12],
    [18, 18], [42, 10], [66, 15], [92, 8], [118, 12], [142, 6],
  ]);
  addRidge(-126, 0x2a3d52, [
    [-150, 5], [-120, 9], [-96, 4], [-70, 12], [-44, 6], [-20, 14], [4, 7],
    [30, 12], [56, 5], [84, 9], [112, 4], [140, 7],
  ]);

  // Warm sun bloom behind the ridges
  const sunGlow = makeGlowSprite(0xffc27a, 95, 55, 0.42);
  sunGlow.position.set(4, 15, -158);
  scene.add(sunGlow);
  // Cool moon glow, visible only during the night phase of the day cycle.
  const moonGlow = makeGlowSprite(0xe3ecff, 16, 16, 0);
  moonGlow.position.set(-38, 26, -130);
  scene.add(moonGlow);

  // Shoreline rocks and tiny fishing boats for depth and scale
  {
    const rockMat = mat(0x3a4044, 0.95, 0.02);
    const rockGeo = new THREE.DodecahedronGeometry(0.5, 0);
    for (let i = 0; i < 18; i++) {
      const rock = new THREE.Mesh(rockGeo, rockMat);
      const z = 16 - i * 4.6 + (rnd() - 0.5) * 1.5;
      const x = -17.8 - rnd() * 1.8;
      const s = 0.55 + rnd() * 1.1;
      rock.position.set(x, -0.04 + rnd() * 0.12, z);
      rock.scale.set(s * (0.9 + rnd() * 0.6), s * 0.6, s);
      rock.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      scene.add(rock);
    }
  }
  const boats = [];
  {
    const hullMat = mat(0x222b32, 0.78, 0.15);
    const cabinMat = mat(0xd9d6cd, 0.6, 0.1);
    for (const [x, z, scale, rot, phase] of [
      [-62, -82, 1.0, 0.5, 0.0],
      [-88, -66, 1.35, -0.7, 1.7],
      [-48, -104, 0.9, 1.1, 3.1],
    ]) {
      const g = new THREE.Group();
      box(g, 3.4, 0.42, 1.15, hullMat, 0, 0.2, 0);
      box(g, 1.15, 0.55, 0.75, cabinMat, -0.35, 0.66, 0);
      box(g, 0.06, 1.8, 0.06, hullMat, 0.5, 1.1, 0);
      const lamp = makeGlowSprite(0xfff0c0, 1.5, 1.5, 0.85);
      lamp.position.set(0.5, 2.02, 0);
      g.add(lamp);
      g.position.set(x, 0.04, z);
      g.rotation.y = rot;
      g.scale.setScalar(scale);
      scene.add(g);
      boats.push({ group: g, baseY: 0.04, phase });
    }
  }

  /* ---------- Road, shoulders, curbs, markings ---------- */
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    normalMap: asphaltNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: asphaltRough,
    color: 0xffffff,
    roughness: 0.68,
    metalness: 0.08,
    envMapIntensity: 0.95,
  });
  const road = plane(scene, 14.4, ROAD_LEN, roadMat, 0, 0, ROAD_Z);
  road.receiveShadow = true;
  // Glossy damp patches catching the sunset reflections
  {
    const puddleGeo = new THREE.CircleGeometry(1, 20);
    const puddleMat = new THREE.MeshStandardMaterial({
      color: 0x0b1620,
      roughness: 0.06,
      metalness: 0.55,
      envMapIntensity: 1.7,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    for (const [x, z, sx, sz, rot] of [
      [-3.9, 9.0, 1.9, 0.65, 0.25],
      [2.9, -12.0, 1.35, 0.5, -0.35],
      [4.6, 2.0, 1.05, 0.45, 0.45],
      [-1.6, -26.0, 1.5, 0.5, 0.1],
      [5.3, 20.0, 1.15, 0.5, -0.1],
      [-5.0, -40.0, 1.7, 0.55, 0.3],
    ]) {
      const puddle = new THREE.Mesh(puddleGeo, puddleMat);
      puddle.rotation.x = -Math.PI / 2;
      puddle.rotation.z = rot;
      puddle.position.set(x, 0.017, z);
      puddle.scale.set(sx, sz, 1);
      scene.add(puddle);
    }
  }

  // Concrete shoulders / promenades
  const promenadeMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    color: 0xb9c0bf,
    roughness: 0.8,
    metalness: 0.04,
    envMapIntensity: 0.55,
  });
  const rightSidewalk = box(scene, 3.0, 0.16, ROAD_LEN, promenadeMat, 9.75, 0.06, ROAD_Z);
  rightSidewalk.receiveShadow = true;
  rightSidewalk.castShadow = false;
  const leftPromenade = plane(scene, 1.2, ROAD_LEN, promenadeMat, -7.85, 0.012, ROAD_Z);
  leftPromenade.receiveShadow = true;
  // Right-side grass/border strip
  const rightLawn = plane(scene, 68, ROAD_LEN + 20, mat(0x1f352b, 0.98, 0.0), 45.5, -0.02, ROAD_Z);
  rightLawn.receiveShadow = true;

  // Curbs
  const curbMat = mat(0x7f8687, 0.86, 0.05);
  const curbR = box(scene, 0.2, 0.22, ROAD_LEN, curbMat, 8.15, 0.09, ROAD_Z);
  curbR.receiveShadow = true;
  const curbL = box(scene, 0.16, 0.14, ROAD_LEN, curbMat, -7.15, 0.05, ROAD_Z);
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
    const lineXs = [-3.55, 3.55];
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
    for (const x of [-6.62, 6.62]) {
      const edge = plane(scene, 0.13, ROAD_LEN, edgeMat, x, 0.02, ROAD_Z);
      edge.renderOrder = 1;
    }

    // Pedestrian crossing near the promenade
    const stripeGeo = new THREE.PlaneGeometry(0.62, 2.5);
    stripeGeo.rotateX(-Math.PI / 2);
    const stripeMat = new THREE.MeshBasicMaterial({
      color: 0xe8ebe5,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    const stripeCount = 12;
    const crosswalk = new THREE.InstancedMesh(stripeGeo, stripeMat, stripeCount);
    for (let i = 0; i < stripeCount; i++) {
      dummy.position.set(-6.05 + i * 1.1, 0.022, 15.5);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      crosswalk.setMatrixAt(i, dummy.matrix);
    }
    crosswalk.instanceMatrix.needsUpdate = true;
    scene.add(crosswalk);

    // Direction arrows painted on the lanes
    const arrowShape = new THREE.Shape();
    const pts = [
      [-0.12, 0], [0.12, 0], [0.12, 2.0], [0.42, 2.0],
      [0, 3.3], [-0.42, 2.0], [-0.12, 2.0],
    ];
    pts.forEach(([px, py], i) => (i ? arrowShape.lineTo(px, py) : arrowShape.moveTo(px, py)));
    arrowShape.closePath();
    const arrowGeo = new THREE.ShapeGeometry(arrowShape);
    arrowGeo.rotateX(-Math.PI / 2);
    const arrowMat = new THREE.MeshBasicMaterial({
      color: 0xe4e7e0,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    for (const [x, z, flip] of [
      [-5.2, 5.5, true], [-1.9, 5.5, true],
      [5.2, -13, false], [1.9, -13, false],
    ]) {
      const arrow = new THREE.Mesh(arrowGeo, arrowMat);
      arrow.position.set(x, 0.024, z);
      arrow.rotation.y = flip ? Math.PI : 0;
      arrow.renderOrder = 1;
      scene.add(arrow);
    }
  }

  /* ---------- Buildings along the right side ---------- */
  const facadeTexBase = cachedTexture("actual-facade", () => canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#d9d9d9";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        ctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)";
        const s = 1 + rnd() * 2;
        ctx.fillRect(rnd() * w, rnd() * h, s, s);
      }
      // Horizontal floor joints
      for (let y = 0; y < h; y += 42) {
        ctx.fillStyle = "rgba(0,0,0,0.2)";
        ctx.fillRect(0, y, w, 2);
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.fillRect(0, y + 2, w, 1);
      }
      // Vertical panel seams
      ctx.fillStyle = "rgba(0,0,0,0.09)";
      for (let x = 0; x < w; x += 64) ctx.fillRect(x, 0, 1, h);
      // Rain/damp streaks and plaster stains
      for (let i = 0; i < 16; i++) {
        const x = rnd() * w;
        const len = 30 + rnd() * 110;
        const g = ctx.createLinearGradient(0, 0, 0, len);
        g.addColorStop(0, `rgba(20,24,26,${0.1 + rnd() * 0.12})`);
        g.addColorStop(1, "rgba(20,24,26,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 3 + rnd() * 8, len);
      }
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = `rgba(30,32,30,${0.05 + rnd() * 0.08})`;
        ctx.beginPath();
        ctx.ellipse(rnd() * w, rnd() * h, 12 + rnd() * 34, 8 + rnd() * 22, rnd() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [1, 1],
  ));
  const buildingBodyMats = [
    mat(0x37454e, 0.9, 0.05),
    mat(0x4a4039, 0.9, 0.05),
    mat(0x2f3c45, 0.9, 0.05),
  ];
  const buildingColors = [0x465863, 0x5d5047, 0x3c4d58];
  const roofMat = mat(0x20292f, 0.92, 0.05);
  const shopMats = [
    new THREE.MeshBasicMaterial({ color: 0xffb46e, toneMapped: false }),
    new THREE.MeshBasicMaterial({ color: 0x79d3e2, toneMapped: false }),
    new THREE.MeshBasicMaterial({ color: 0x67dabd, toneMapped: false }),
  ];
  const shopBaseColors = shopMats.map((m) => m.color.getHex());
  let updateWindows = () => {};
  const awningMats = [mat(0x7a2e2a, 0.8, 0.05), mat(0x244d62, 0.8, 0.05), mat(0x4a3d63, 0.8, 0.05)];
  const windowItems = [];
  const sillItems = [];
  const balconyItems = [];

  function addBuilding(x, z, w, d, h, variant, cols) {
    const body = box(scene, w, h, d, buildingBodyMats[variant % 3], x, h / 2 - 0.03, z);
    body.castShadow = useShadows;
    body.receiveShadow = useShadows;
    // Textured facade overlay facing the avenue
    const facadeTex = facadeTexBase.clone();
    facadeTex.needsUpdate = true;
    facadeTex.repeat.set(Math.max(1, d / 3.2), Math.max(1, h / 3.2));
    const facadeMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      color: buildingColors[variant % 3],
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.45,
    });
    const facade = new THREE.Mesh(new THREE.PlaneGeometry(d, h), facadeMat);
    facade.rotation.y = -Math.PI / 2;
    facade.position.set(x - w / 2 - 0.004, h / 2 - 0.03, z);
    facade.receiveShadow = useShadows;
    scene.add(facade);
    const roof = box(scene, w + 0.35, 0.22, d + 0.35, roofMat, x, h + 0.06, z);
    roof.castShadow = useShadows;
    // Rooftop tank, stair box and parapet
    box(scene, 1.3, 0.9, 1.1, roofMat, x + w * 0.18, h + 0.6, z - d * 0.15);
    box(scene, 0.8, 0.5, 0.8, roofMat, x - w * 0.2, h + 0.42, z + d * 0.2);
    box(scene, w + 0.3, 0.18, 0.16, roofMat, x, h + 0.28, z - d / 2 - 0.08);
    // Windows on the facade facing the avenue (-X side)
    const faceX = x - w / 2 - 0.02;
    const rows = Math.max(1, Math.floor((h - 2.1) / 1.75));
    const spacing = 1.25;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wz = z - ((cols - 1) * spacing) / 2 + c * spacing;
        const wy = 2.05 + r * 1.75;
        if (wy > h - 0.7) continue;
        const tone = rnd();
        const color = tone > 0.42 ? 0xffc978 : tone > 0.22 ? 0xe0a25c : 0x16222c;
        windowItems.push({ x: faceX, y: wy, z: wz, color });
        sillItems.push({ x: faceX + 0.01, y: wy - 0.52, z: wz });
        if (r <= 1 && (c + r + variant) % 2 === 0) {
          balconyItems.push({ x: faceX - 0.02, y: wy - 0.52, z: wz });
        }
      }
    }
    // Ground-floor storefront, awning and horizontal floor band
    const sw = d * 0.72;
    const shop = box(scene, 0.05, 1.15, sw, shopMats[variant % 3], faceX + 0.02, 1.0, z);
    shop.renderOrder = 1;
    box(scene, 0.34, 0.12, sw + 0.3, awningMats[variant % 3], faceX - 0.14, 1.68, z);
    box(scene, w + 0.12, 0.14, d + 0.12, roofMat, x, h - 0.55, z);
    // Facade pilasters and rooftop antenna
    box(scene, 0.16, h, 0.24, buildingBodyMats[(variant + 1) % 3], faceX - 0.04, h / 2, z - d / 2 + 0.2);
    box(scene, 0.16, h, 0.24, buildingBodyMats[(variant + 1) % 3], faceX - 0.04, h / 2, z + d / 2 - 0.2);
    box(scene, 0.05, 1.9, 0.05, roofMat, x - w * 0.28, h + 1.0, z + d * 0.24);
    box(scene, 1.0, 0.04, 0.04, roofMat, x - w * 0.28, h + 1.45, z + d * 0.24);
    box(scene, 0.7, 0.035, 0.035, roofMat, x - w * 0.28, h + 1.72, z + d * 0.24);
  }
  const buildingDefs = isMobile
    ? [
        [17.1, 7, 9, 7, 6.8, 0, 3],
        [17.5, -12, 9, 8, 8.6, 1, 3],
        [17.9, -30, 10, 9, 7.4, 2, 3],
      ]
    : [
        [17.1, 7, 9, 7, 6.8, 0, 3],
        [17.5, -7.5, 9, 8, 8.6, 1, 3],
        [17.9, -21, 10, 8, 6.2, 2, 3],
        [18.3, -35, 11, 9, 9.2, 0, 4],
        [17.7, -50, 10, 9, 7.2, 1, 3],
      ];
  for (const def of buildingDefs) addBuilding(...def);
  {
    const winGeo = new THREE.PlaneGeometry(0.62, 0.92);
    winGeo.rotateY(-Math.PI / 2);
    const winMesh = new THREE.InstancedMesh(
      winGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
      windowItems.length,
    );
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    windowItems.forEach((item, i) => {
      dummy.position.set(item.x, item.y, item.z);
      dummy.updateMatrix();
      winMesh.setMatrixAt(i, dummy.matrix);
      winMesh.setColorAt(i, col.setHex(item.color));
    });
    winMesh.instanceMatrix.needsUpdate = true;
    if (winMesh.instanceColor) winMesh.instanceColor.needsUpdate = true;
    scene.add(winMesh);
    // Window lights follow the day/night cycle: lit windows dim during the
    // day, a few extra ones switch on at night, unlit ones stay dark.
    const winColors = windowItems.map((w) => new THREE.Color(w.color));
    const winTarget = new THREE.Color();
    updateWindows = (lit, night) => {
      for (let i = 0; i < winColors.length; i++) {
        const base = windowItems[i].color;
        const wasLit = base === 0xffc978 || base === 0xe0a25c;
        if (wasLit) {
          winTarget.setHex(lit > 0.5 ? (night > 0.5 ? 0xffd492 : 0xffc978) : 0x35444e);
        } else if (lit > 0.5 && night > 0.5 && (i * 7 + 3) % 9 < 2) {
          winTarget.setHex(0xffb96a);
        } else if (lit > 0.5) {
          winTarget.setHex(0x16222c);
        } else {
          winTarget.setHex(0x22303c);
        }
        winColors[i].lerp(winTarget, 0.1);
      }
      for (let i = 0; i < winColors.length; i++) winMesh.setColorAt(i, winColors[i]);
      if (winMesh.instanceColor) winMesh.instanceColor.needsUpdate = true;
    };
    const sillGeo = new THREE.BoxGeometry(0.08, 0.07, 0.8);
    const sillMesh = new THREE.InstancedMesh(sillGeo, roofMat, sillItems.length);
    sillItems.forEach((item, i) => {
      dummy.position.set(item.x, item.y, item.z);
      dummy.updateMatrix();
      sillMesh.setMatrixAt(i, dummy.matrix);
    });
    sillMesh.instanceMatrix.needsUpdate = true;
    scene.add(sillMesh);
    // Balcony slabs and railings on the avenue facade
    const slabMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.52, 0.08, 0.98),
      mat(0x2a333a, 0.85, 0.1),
      Math.max(1, balconyItems.length),
    );
    const railMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.05, 0.42, 0.98),
      mat(0x1a2228, 0.7, 0.3),
      Math.max(1, balconyItems.length),
    );
    balconyItems.forEach((item, i) => {
      dummy.position.set(item.x - 0.24, item.y, item.z);
      dummy.updateMatrix();
      slabMesh.setMatrixAt(i, dummy.matrix);
      dummy.position.set(item.x - 0.49, item.y + 0.24, item.z);
      dummy.updateMatrix();
      railMesh.setMatrixAt(i, dummy.matrix);
    });
    slabMesh.count = balconyItems.length;
    railMesh.count = balconyItems.length;
    slabMesh.instanceMatrix.needsUpdate = true;
    railMesh.instanceMatrix.needsUpdate = true;
    scene.add(slabMesh, railMesh);
  }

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
  const lampGlows = [];
  const lampPositions = [];
  function addLamp(x, z, armDir, height, baseY) {
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.scale.y = height;
    pole.position.set(x, baseY + height / 2, z);
    pole.castShadow = useShadows;
    scene.add(pole);
    box(scene, 1.2, 0.07, 0.07, poleMat, x + armDir * 0.56, baseY + height - 0.06, z);
    box(scene, 0.42, 0.13, 0.26, lampHeadMat, x + armDir * 1.12, baseY + height - 0.16, z);
    const glow = makeGlowSprite(0xffc681, 2.7, 2.0, 0.9);
    glow.userData.baseOpacity = glow.material.opacity;
    glow.position.set(x + armDir * 1.12, baseY + height - 0.2, z);
    scene.add(glow);
    lampGlows.push(glow);
    lampPositions.push({ x: x + armDir * 1.12, y: baseY + height - 0.2, z });
    const pool = plane(scene, 6.2, 7.6, poolMat, x + armDir * 1.3, 0.032, z);
    pool.renderOrder = 1;
  }
  const lampZs = isMobile ? [6, -12, -30] : [8, -6, -20, -34, -48];
  for (const z of lampZs) addLamp(8.95, z, -1, 4.9, 0.14);
  if (!isMobile) addLamp(-8.35, -12, 1, 4.6, 0);
  // Pooled point lights that fade in with the night phase.
  const lampLights = lampPositions.map((pos) => {
    const light = new THREE.PointLight(0xffc681, 0, 20, 2);
    light.position.set(pos.x, pos.y - 0.35, pos.z);
    scene.add(light);
    return light;
  });
  waterUniforms.uLampCount.value = Math.min(8, lampPositions.length);
  lampPositions.slice(0, 8).forEach((pos, i) => {
    waterUniforms.uLampPos.value[i].set(pos.x, pos.y, pos.z);
  });
  // Overhead cables linking lamp posts along the promenade
  {
    const cableMat = new THREE.LineBasicMaterial({ color: 0x0d1216, transparent: true, opacity: 0.72 });
    for (let i = 0; i < lampZs.length - 1; i++) {
      const z1 = lampZs[i];
      const z2 = lampZs[i + 1];
      const pts = [];
      for (let s = 0; s <= 8; s++) {
        const t = s / 8;
        const sag = Math.sin(Math.PI * t) * 0.38;
        pts.push(new THREE.Vector3(8.95, 5.0 - sag, z1 + (z2 - z1) * t));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      scene.add(new THREE.Line(geo, cableMat));
    }
  }

  /* ---------- Palm trees with gentle sway ---------- */
  const palms = [];
  function addPalm(x, z, scale, baseY, phase) {
    const { group, crown } = createPalm({
      scale,
      trunkColor: 0x6b5138,
      leafColors: [0x16583e, 0x22774f, 0x1d6846],
      rnd,
    });
    group.position.set(x, baseY, z);
    group.rotation.y = phase;
    scene.add(group);
    palms.push({ crown, phase });
  }
  const rightPalms = isMobile
    ? [[10.7, 2.2, 1.0], [10.6, -14, 1.06], [10.65, -30, 0.95]]
    : [[10.75, 3.0, 1.0], [10.65, -9.5, 1.06], [10.55, -22, 1.0], [10.7, -35, 1.06], [10.6, -47, 0.94]];
  rightPalms.forEach(([x, z, s], i) => addPalm(x, z, s, 0.14, i * 1.37));
  const leftPalms = isMobile
    ? [[-9.35, -8, 0.98], [-9.45, -26, 1.0]]
    : [[-9.4, 9, 0.94], [-9.35, -5, 1.05], [-9.45, -19, 1.0], [-9.4, -33, 0.96]];
  leftPalms.forEach(([x, z, s], i) => addPalm(x, z, s, -0.02, i * 2.1 + 0.6));

  /* ---------- Promenade furniture, bollards and street signs ---------- */
  {
    const woodMat = mat(0x4a382a, 0.82, 0.05);
    const metalMat = mat(0x252d33, 0.6, 0.4);
    function addBench(x, z, ry) {
      const g = new THREE.Group();
      box(g, 0.52, 0.08, 1.9, woodMat, 0, 0.55, 0);
      box(g, 0.08, 0.52, 1.9, woodMat, 0.28, 0.85, 0);
      for (const sz of [-0.72, 0.72]) {
        box(g, 0.42, 0.48, 0.08, metalMat, 0, 0.29, sz);
      }
      if (useShadows) {
        g.traverse((c) => {
          if (c.isMesh) c.castShadow = true;
        });
      }
      g.position.set(x, 0.14, z);
      g.rotation.y = ry;
      scene.add(g);
    }
    for (const z of [1.5, -14, -30, -46]) addBench(10.2, z, 0);
    if (isMobile) addBench(-8.45, -5, Math.PI);

    // Bollards along the right curb
    const bollardGeo = new THREE.CylinderGeometry(0.06, 0.075, 0.72, 8);
    const bollardMat = mat(0x20282e, 0.5, 0.5);
    const bollardCount = 18;
    const bollards = new THREE.InstancedMesh(bollardGeo, bollardMat, bollardCount);
    const bm = new THREE.Object3D();
    for (let i = 0; i < bollardCount; i++) {
      bm.position.set(8.42, 0.42, 14 - i * 4.2);
      bm.updateMatrix();
      bollards.setMatrixAt(i, bm.matrix);
    }
    bollards.instanceMatrix.needsUpdate = true;
    scene.add(bollards);

    // Street sign posts with simple blue panels
    const signBlue = new THREE.MeshStandardMaterial({
      color: 0x1f5fa8,
      roughness: 0.45,
      metalness: 0.2,
      envMapIntensity: 0.8,
    });
    function addSign(x, z, h) {
      box(scene, 0.07, h, 0.07, metalMat, x, h / 2 + 0.15, z);
      box(scene, 0.78, 0.28, 0.05, signBlue, x, h - 0.35, z + 0.04);
      box(scene, 0.5, 0.06, 0.06, metalMat, x, h - 0.35, z + 0.02);
    }
    addSign(8.65, -10.5, 2.6);
    addSign(8.65, 4.0, 2.6);
    if (isMobile) addSign(-8.1, -22, 2.4);

    // Low bushes and flowering shrubs in the median
    const bushMat = mat(0x1f5c3d, 0.92, 0.0);
    const bushMat2 = mat(0x2b724c, 0.9, 0.0);
    const bushGeo = new THREE.DodecahedronGeometry(0.42, 0);
    for (const [z, s, alt] of [
      [-44, 0.9, false], [-32, 1.1, true], [-18, 0.85, false],
      [4, 1.05, true], [16, 0.9, false],
    ]) {
      const bush = new THREE.Mesh(bushGeo, alt ? bushMat2 : bushMat);
      bush.position.set(0, 0.74, z);
      bush.scale.set(s * 1.2, s * 0.85, s);
      bush.rotation.y = z * 0.7;
      bush.castShadow = useShadows;
      scene.add(bush);
    }
  }

  /* ---------- Pedestrians strolling along the promenade ---------- */
  const walkers = [];
  {
    const wLegGeo = new THREE.CapsuleGeometry(0.07, 0.46, 3, 8);
    wLegGeo.translate(0, -0.28, 0);
    const wArmGeo = new THREE.CapsuleGeometry(0.05, 0.42, 3, 6);
    wArmGeo.translate(0, -0.25, 0);
    const wBodyGeo = new THREE.CapsuleGeometry(0.19, 0.32, 3, 10);
    const wHeadGeo = new THREE.SphereGeometry(0.14, 12, 10);
    const wSkin = mat(0xc98f63, 0.82, 0.0);
    const jackets = [0xd8584a, 0x3b7bd8, 0xe0b14a, 0x4aa987];
    const pants = [0x262d3a, 0x3c3340, 0x2a3a46, 0x343042];
    function makeWalker(x, z, dir, speed, idx) {
      const g = new THREE.Group();
      const jacket = mat(jackets[idx % jackets.length], 0.86, 0.02);
      const legMat = mat(pants[idx % pants.length], 0.88, 0.02);
      const legL = new THREE.Mesh(wLegGeo, legMat);
      const legR = new THREE.Mesh(wLegGeo, legMat);
      legL.position.set(-0.1, 0.64, 0);
      legR.position.set(0.1, 0.64, 0);
      const body = new THREE.Mesh(wBodyGeo, jacket);
      body.position.y = 0.98;
      body.scale.z = 0.72;
      const armL = new THREE.Mesh(wArmGeo, jacket);
      const armR = new THREE.Mesh(wArmGeo, jacket);
      armL.position.set(-0.26, 1.24, 0);
      armR.position.set(0.26, 1.24, 0);
      const head = new THREE.Mesh(wHeadGeo, wSkin);
      head.position.y = 1.47;
      g.add(legL, legR, body, armL, armR, head);
      g.scale.setScalar(1.04);
      g.position.set(x, 0.15, z);
      g.rotation.y = dir > 0 ? 0 : Math.PI;
      scene.add(g);
      walkers.push({ group: g, legL, legR, armL, armR, x, z, dir, speed, phase: idx * 1.7, baseY: 0.15 });
    }
    makeWalker(9.5, 8, -1, 1.25, 0);
    makeWalker(10.55, -16, 1, 1.12, 1);
    makeWalker(9.65, -36, -1, 1.18, 2);
    if (!isMobile) makeWalker(-7.9, 2, -1, 1.15, 3);
  }

  /* ---------- Day/night cycle ---------- */
  // Dusk → night → dawn → day → dusk, driven entirely through uniforms and
  // light intensity so it stays cheap. One full loop takes TOD_CYCLE seconds.
  const TOD_CYCLE = 240;
  let todPhase = 0;
  let todNight = 0;
  let todFoam = 1;
  const TOD_KEYS = [
    // phase, night, day, zenith, horizon, ground, sun, cloud, fog,
    // fogDensity, env, hemiI, sunI, fillI, exposure,
    // wDeep, wMid, wSky, wSun, foam, sunDirX, sunDirY, sunDirZ
    [0.0, 0, 0, 0x061a2d, 0xd8824f, 0x142530, 0xffd9a4, 0x5e586c, 0x6a5a66, 0.0068, 0.9, 0.95, 3.35, 0.45, 1.06, 0x052033, 0x0e5b7a, 0x6e7488, 0xffc98f, 0.36, 0.25, 0.14, -1],
    [0.22, 1, 0, 0x03060f, 0x14304a, 0x05090f, 0x9fb4e8, 0x11162a, 0x0a1220, 0.0055, 0.22, 0.22, 0.28, 0.12, 0.92, 0x020a12, 0x0a1e2e, 0x0c1626, 0xb8c8f0, 0.12, -0.35, 0.3, -1],
    [0.52, 0.55, 0, 0x0c1f33, 0x9a5d55, 0x0d1a24, 0xffb878, 0x4a4a5e, 0x6a4a52, 0.006, 0.55, 0.6, 1.6, 0.3, 1.0, 0x04202e, 0x10465e, 0x5c4c60, 0xffb878, 0.22, -0.42, 0.08, -1],
    [0.72, 0, 1, 0x0e3f6b, 0xcfe0f0, 0x2a3a33, 0xfff2d0, 0xd8dde8, 0x9fb8cc, 0.003, 1.05, 1.0, 3.8, 0.7, 1.0, 0x063549, 0x0f6f92, 0x86a4b8, 0xffe2a8, 0.4, -0.15, 0.55, -0.8],
    [1.0, 0, 0, 0x061a2d, 0xd8824f, 0x142530, 0xffd9a4, 0x5e586c, 0x6a5a66, 0.0068, 0.9, 0.95, 3.35, 0.45, 1.06, 0x052033, 0x0e5b7a, 0x6e7488, 0xffc98f, 0.36, 0.25, 0.14, -1],
  ];
  const TOD_C1 = new THREE.Color();
  const TOD_C2 = new THREE.Color();
  function todSample(phase) {
    let a = TOD_KEYS[0];
    let b = TOD_KEYS[TOD_KEYS.length - 1];
    for (let i = 0; i < TOD_KEYS.length - 1; i++) {
      if (phase >= TOD_KEYS[i][0] && phase <= TOD_KEYS[i + 1][0]) {
        a = TOD_KEYS[i];
        b = TOD_KEYS[i + 1];
        break;
      }
    }
    const span = b[0] - a[0];
    const tt = span > 0 ? Math.min(1, Math.max(0, (phase - a[0]) / span)) : 0;
    const mix = (ai, bi) => a[ai] + (b[bi] - a[ai]) * tt;
    const mixColor = (ai, bi) => TOD_C1.setHex(a[ai]).lerp(TOD_C2.setHex(b[bi]), tt).getHex();
    return {
      night: mix(1, 1),
      day: mix(2, 2),
      zenith: mixColor(3, 3),
      horizon: mixColor(4, 4),
      ground: mixColor(5, 5),
      sun: mixColor(6, 6),
      cloud: mixColor(7, 7),
      fog: mixColor(8, 8),
      fogDensity: mix(9, 9),
      env: mix(10, 10),
      hemiI: mix(11, 11),
      sunI: mix(12, 12),
      fillI: mix(13, 13),
      exposure: mix(14, 14),
      wDeep: mixColor(15, 15),
      wMid: mixColor(16, 16),
      wSky: mixColor(17, 17),
      wSun: mixColor(18, 18),
      foam: mix(19, 19),
      sunDir: new THREE.Vector3(mix(20, 20), mix(21, 21), mix(22, 22)).normalize(),
    };
  }

  function updateTod() {
    const f = todSample(todPhase);
    const night = f.night;
    const day = f.day;
    const lit = Math.min(1, Math.max(night, 1 - day));
    todNight = night;
    todFoam = f.foam / 0.36;

    skyDome.uniforms.uZenith.value.setHex(f.zenith);
    skyDome.uniforms.uHorizon.value.setHex(f.horizon);
    skyDome.uniforms.uGround.value.setHex(f.ground);
    skyDome.uniforms.uSun.value.setHex(f.sun);
    skyDome.uniforms.uCloud.value.setHex(f.cloud);
    skyDome.uniforms.uIsNight.value = night > 0.45 ? 1 : 0;
    skyDome.uniforms.uSunDir.value.copy(f.sunDir);

    scene.fog.color.setHex(f.fog);
    scene.fog.density = f.fogDensity;
    scene.environmentIntensity = f.env;
    hemi.intensity = f.hemiI;
    sun.intensity = f.sunI;
    sun.color.setHex(f.sun);
    sun.position.set(f.sunDir.x * 30, Math.max(2, f.sunDir.y * 30), f.sunDir.z * 30);
    fill.intensity = f.fillI;
    renderer.toneMappingExposure = f.exposure;

    waterUniforms.uSun.value.setHex(f.wSun);
    waterUniforms.uDeep.value.setHex(f.wDeep);
    waterUniforms.uMid.value.setHex(f.wMid);
    waterUniforms.uSky.value.setHex(f.wSky);
    waterUniforms.uFog.value.setHex(f.fog);
    waterUniforms.uFogDensity.value = f.fogDensity;
    waterUniforms.uSunDir.value.copy(f.sunDir);
    waterUniforms.uNight.value = night;

    // Lamps, light pools and point lights follow "lit" (on at dusk, night and
    // dawn; off during the day).
    lampHeadMat.color.setHex(lit > 0.5 ? 0xffd98a : 0x7d888f);
    for (const glow of lampGlows) {
      glow.material.opacity = glow.userData.baseOpacity * (0.18 + 0.72 * lit);
    }
    poolMat.opacity = 0.12 + 0.5 * lit;
    for (const light of lampLights) light.intensity = lit * (isMobile ? 7 : 11);
    shopMats.forEach((m, i) => {
      m.color.setHex(shopBaseColors[i]).multiplyScalar(0.8 + 0.45 * lit);
    });

    moonGlow.material.opacity = night > 0.3 ? (night - 0.3) * 0.8 : 0;
    sunGlow.material.opacity = (1 - day) * 0.42 * (1 - 0.75 * night);
    updateWindows(lit, night);
  }

  /* ---------- Virtual gate ---------- */
  const gateGroup = new THREE.Group();
  scene.add(gateGroup);
  {
    const white = new THREE.MeshBasicMaterial({ color: 0xf5f7f3, toneMapped: false });
    // Core ops-demo paint gate: solid white line with dark halo, end caps,
    // endpoint nodes and lane ticks. No idle glow.
    const gateLines = {};
    for (const [id, x, w] of [["left", -3.55, 6.4], ["right", 3.55, 6.4]]) {
      const shadowMat = new THREE.MeshBasicMaterial({
        color: 0x060c10,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const lineMat = new THREE.MeshBasicMaterial({ color: 0xf5f7f3, toneMapped: false });
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      });
      const shadow = plane(gateGroup, w + 0.36, 0.5, shadowMat, x, 0.028, GATE_Z);
      shadow.renderOrder = 2;
      const halo = plane(gateGroup, w + 0.12, 0.5, haloMat, x, 0.034, GATE_Z);
      halo.renderOrder = 2;
      const line = plane(gateGroup, w, 0.24, lineMat, x, 0.038, GATE_Z);
      line.renderOrder = 3;
      gateLines[id] = { line, shadowMat, haloMat, baseX: x, w };
    }
    const nodeGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.06, 16);
    for (const x of [-6.72, -0.42, 0.42, 6.72]) {
      const node = new THREE.Mesh(nodeGeo, white);
      node.position.set(x, 0.048, GATE_Z);
      gateGroup.add(node);
    }
    for (const x of [-3.55, 3.55]) {
      const tick = plane(gateGroup, 0.13, 0.72, white, x, 0.036, GATE_Z);
      tick.renderOrder = 3;
    }
    gateGroup.userData.lines = gateLines;
  }

  /* ---------- Crossing pulses (pooled, core ellipse 0.15 -> 1.15 m) ---------- */
  const pulseGeo = new THREE.RingGeometry(0.15, 0.19, 32);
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
    pulses.push({ mesh, material, age: 0, life: 0.63, active: false });
  }
  function spawnPulse(x) {
    let ring = pulses.find((p) => !p.active);
    if (!ring) ring = pulses.reduce((a, b) => (a.age > b.age ? a : b));
    ring.active = true;
    ring.age = 0;
    ring.mesh.position.x = x;
    ring.mesh.scale.set(1, 1, 1);
    ring.material.opacity = 0.95;
    ring.mesh.visible = true;
  }
  function updatePulses(delta) {
    for (const ring of pulses) {
      if (!ring.active) continue;
      ring.age += delta;
      if (ring.age >= ring.life) {
        ring.active = false;
        ring.mesh.visible = false;
        ring.material.opacity = 0;
        continue;
      }
      const grow = Math.min(1, ring.age / 0.45);
      const s = 0.75 + grow * 5.75;
      ring.mesh.scale.set(s, s, 1);
      ring.material.opacity =
        ring.age <= 0.45 ? 0.95 : 0.95 * Math.max(0, 1 - (ring.age - 0.45) / 0.18);
    }
  }

  /* ---------- Vehicles ---------- */
  const CLASS_META = { car: { initial: "C" }, moto: { initial: "M" }, bus: { initial: "B" }, truck: { initial: "T" } };
  const LANE_DEFS = [
    // Right-hand traffic (Venezuela): left carriageway approaches the camera,
    // right carriageway moves away from it. Two lanes per direction.
    { gate: "left", x: -5.2, dir: 1, speed: 10.6, vehicles: ["car:blue", "bus:green"] },
    { gate: "left", x: -1.9, dir: 1, speed: 12.4, vehicles: ["moto:pink", "car:silver"] },
    { gate: "right", x: 1.9, dir: -1, speed: 13.2, vehicles: ["car:white", "truck:orange"] },
    { gate: "right", x: 5.2, dir: -1, speed: 11.0, vehicles: ["car:dark", "moto:pink"] },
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
      const { group, top, length, width, wheels, brakeMat, indicators, brakeGlows, beams } = createVehicle(
        className,
        PALETTE[colorName] ?? PALETTE.white,
        {
          halos: true,
          haloScale: isMobile ? 0.92 : 1,
          blob: true,
          shadow: useShadows,
          variant: laneIndex + i,
        },
      );
      const startZ = Z_FAR + ((((i + 0.5) / count) * ROAD_SPAN + laneIndex * 5.2) % ROAD_SPAN);
      const vehicle = {
        mesh: group,
        className,
        colorName,
        gate: lane.gate,
        laneIndex,
        laneX: lane.x,
        dir: lane.dir,
        indicators,
        laneChange: null,
        changeCooldown: 6 + rnd() * 9,
        baseSpeed: lane.speed + (i % 2 ? 0.55 : -0.35),
        speed: lane.speed + (i % 2 ? 0.55 : -0.35),
        z: startZ,
        top,
        length,
        width,
        wheels,
        brakeMat,
        status: "ok",
        statusUntil: 0,
        hidden,
        brakeGlows,
        beams,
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
      chip.style.display = "none";
      chipsEl.appendChild(chip);
      chips.push({
        el: chip,
        dot: chip.querySelector(".map-chip-dot"),
        speedEl: chip.querySelector(".map-chip-speed"),
        vehicle,
        half: 46,
        lastKmh: Math.round(vehicle.speed * 3.6),
        lastX: "",
        lastY: "",
        lastDot: "",
        shown: false,
      });
      chip.querySelector(".map-chip-speed").textContent = String(chips[chips.length - 1].lastKmh);
    }
  }

  /* ---------- Core-faithful simulated HUD ---------- */
  const hud = {};
  document.querySelectorAll("[data-hud]").forEach((el) => {
    hud[el.dataset.hud] = el;
  });
  const CLASSES = ["car", "moto", "bus", "truck"];
  const gateCounts = {
    left: { car: 0, moto: 0, bus: 0, truck: 0 },
    right: { car: 0, moto: 0, bus: 0, truck: 0 },
  };
  const forwardSpeeds = [];
  const forwardTimes = [];
  const gateFlashes = { left: -99, right: -99 };
  let simTime = 0;
  let totalCrossings = 0;

  const formatNumber = (value) =>
    String(Math.max(0, Math.round(value))).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");

  function updateHud() {
    for (const gateName of ["left", "right"]) {
      let gateTotal = 0;
      for (const cls of CLASSES) {
        const count = gateCounts[gateName][cls];
        gateTotal += count;
        const el = hud[`${gateName}-${cls}`];
        if (el) {
          el.textContent = String(count);
          el.classList.toggle("is-zero", count === 0);
        }
      }
      const totalEl = hud[`${gateName}-total`];
      if (totalEl) totalEl.textContent = String(gateTotal);
    }
    const windowSize = 60;
    const recent = forwardTimes.filter((t) => t >= simTime - windowSize).length;
    const duration = Math.max(1, Math.min(windowSize, simTime));
    let flow = totalCrossings ? (recent * 3600) / duration : 0;
    if (simTime < windowSize) flow = Math.round(flow / 10) * 10;
    if (hud.flow) hud.flow.textContent = formatNumber(flow);
    if (forwardSpeeds.length) {
      const avg = forwardSpeeds.reduce((a, b) => a + b, 0) / forwardSpeeds.length;
      const p85 = percentile(forwardSpeeds, 0.85);
      if (hud.avg) hud.avg.textContent = String(Math.round(avg));
      if (hud.p85) hud.p85.textContent = String(Math.round(p85));
    } else {
      if (hud.avg) hud.avg.textContent = "–";
      if (hud.p85) hud.p85.textContent = "–";
    }
    if (hud.crossings) hud.crossings.textContent = compactHudCount(totalCrossings);
  }

  function onCross(vehicle) {
    totalCrossings += 1;
    if (gateCounts[vehicle.gate] && gateCounts[vehicle.gate][vehicle.className] !== undefined) {
      gateCounts[vehicle.gate][vehicle.className] += 1;
    }
    forwardSpeeds.push(vehicle.speed * 3.6);
    forwardTimes.push(simTime);
    while (forwardTimes.length && forwardTimes[0] < simTime - 61) forwardTimes.shift();
    gateFlashes[vehicle.gate] = simTime;
    vehicle.status = "cross";
    vehicle.statusUntil = simTime + 1.0;
    spawnPulse(vehicle.mesh.position.x);
    updateHud();
  }

  function setIndicators(vehicle, side, on) {
    const ind = vehicle.indicators;
    if (!ind) return;
    for (const m of ind.pos) m.visible = on && side > 0;
    for (const m of ind.neg) m.visible = on && side < 0;
    const blink = Math.floor(simTime * 3.2) % 2 === 0;
    ind.posMat.color.setHex(on && side > 0 && blink ? 0xffd060 : 0x704a12);
    ind.negMat.color.setHex(on && side < 0 && blink ? 0xffd060 : 0x704a12);
  }

  function tryStartLaneChange(vehicle) {
    if (vehicle.laneChange) return;
    if (Math.abs(vehicle.z - GATE_Z) < 13 || vehicle.speed < 3) {
      vehicle.changeCooldown = 2;
      return;
    }
    const candidates = [vehicle.laneIndex - 1, vehicle.laneIndex + 1].filter((idx) => {
      const lane = LANE_DEFS[idx];
      return lane && lane.gate === vehicle.gate && lane.dir === vehicle.dir;
    });
    if (!candidates.length) {
      vehicle.changeCooldown = 6;
      return;
    }
    const targetIndex = candidates[Math.floor(rnd() * candidates.length)];
    const targetLane = LANE_DEFS[targetIndex];
    let clear = true;
    for (const other of vehicles) {
      if (
        other === vehicle ||
        other.hidden ||
        other.gate !== vehicle.gate ||
        other.dir !== vehicle.dir ||
        other.laneIndex !== targetIndex
      ) {
        continue;
      }
      const dz = (other.z - vehicle.z) * vehicle.dir;
      if (Math.abs(dz) < 10 + (other.length + vehicle.length) / 2) {
        clear = false;
        break;
      }
    }
    if (!clear) {
      vehicle.changeCooldown = 2.5 + rnd() * 3.5;
      return;
    }
    vehicle.laneChange = {
      fromX: vehicle.mesh.position.x,
      toX: targetLane.x,
      t: 0,
      duration: 2.2 + rnd() * 0.9,
      targetIndex,
    };
    vehicle.laneIndex = targetIndex;
    vehicle.laneX = targetLane.x;
    vehicle.changeCooldown = 10 + rnd() * 10;
  }

  function stepLaneChange(vehicle, dt) {
    const change = vehicle.laneChange;
    if (!change) {
      if (vehicle.indicators) setIndicators(vehicle, 0, false);
      return;
    }
    change.t = Math.min(1, change.t + dt / change.duration);
    const ease = change.t * change.t * (3 - 2 * change.t);
    const x = change.fromX + (change.toX - change.fromX) * ease;
    vehicle.mesh.position.x = x;
    const side = (change.toX >= change.fromX ? 1 : -1) * (vehicle.dir === 1 ? 1 : -1);
    vehicle.mesh.rotation.z = Math.sin(Math.PI * change.t) * 0.045 * side;
    setIndicators(vehicle, side, true);
    if (change.t >= 1) {
      vehicle.mesh.position.x = change.toX;
      vehicle.mesh.rotation.z = 0;
      vehicle.laneChange = null;
      if (vehicle.indicators) setIndicators(vehicle, 0, false);
    }
  }

  function adjustSpeed(vehicle, dt) {
    // Gentle car-following so same-lane vehicles never overlap.
    let gap = Infinity;
    for (const other of vehicles) {
      if (other === vehicle || other.hidden || other.laneX !== vehicle.laneX) continue;
      const ahead = (other.z - vehicle.z) * vehicle.dir;
      if (ahead > 0 && ahead < gap) gap = ahead;
    }
    const safe = vehicle.length + 2.2;
    const desired = gap < safe + 6 ? Math.max(2.2, (gap - safe) * 1.25) : vehicle.baseSpeed;
    vehicle.speed += (desired - vehicle.speed) * Math.min(1, dt * 1.6);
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
    if (vehicle.wheels) {
      for (const wheel of vehicle.wheels) {
        wheel.rotation.x -= (vehicle.speed * dt) / (wheel.userData.radius || 0.33);
      }
    }
    if (vehicle.brakeMat) {
      const braking = vehicle.speed < vehicle.baseSpeed - 0.6 || vehicle.status === "cross";
      vehicle.brakeMat.color.setHex(braking ? 0xff6a58 : 0xc92a22);
    }
    if (vehicle.changeCooldown > 0) vehicle.changeCooldown -= dt;
    if (!vehicle.laneChange && vehicle.changeCooldown <= 0) tryStartLaneChange(vehicle);
    stepLaneChange(vehicle, dt);
    if (!wrapped) {
      const crossed =
        vehicle.dir === -1 ? oldZ > GATE_Z && z <= GATE_Z : oldZ < GATE_Z && z >= GATE_Z;
      if (crossed) onCross(vehicle);
    }
    if (vehicle.status === "cross" && simTime >= vehicle.statusUntil) {
      vehicle.status = "ok";
      gateFlashes[vehicle.gate] = -99;
    }
  }

  /* ---------- Projected chips (kept inside the scene, clear of overlays) ---------- */
  const copyEl = hero?.querySelector(".hero-copy") || null;
  const metricsEl = hero?.querySelector(".hero-metrics:not([hidden])") || null;
  const bottomEl = hero?.querySelector(".hero-bottom") || null;
  const topStrip = hero?.querySelector(".stage-mode") || null;
  const projected = new THREE.Vector3();
  const statusColor = { ok: "ok", cross: "cross" };
  const gateLines = gateGroup.userData.lines || {};
  let boxesOn = true;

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
      projected.set(vehicle.mesh.position.x, vehicle.top + 0.3, vehicle.z).project(camera);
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
        if (chip.shown) {
          chip.shown = false;
          chip.el.style.display = "none";
        }
        continue;
      }
      // Keep the simulated speed live and only touch the DOM when something
      // actually changed (position, speed or status dot).
      const kmh = Math.round(chip.vehicle.speed * 3.6);
      if (chip.lastKmh !== kmh) {
        chip.lastKmh = kmh;
        chip.speedEl.textContent = String(kmh);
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
      const dotClass = `map-chip-dot ${statusColor[chip.vehicle.status] || "ok"}`;
      if (chip.lastDot !== dotClass) {
        chip.lastDot = dotClass;
        chip.dot.className = dotClass;
      }
    }
  }

  function updateGateFx() {
    for (const id of ["left", "right"]) {
      const g = gateLines[id];
      const elapsed = simTime - gateFlashes[id];
      const amp = elapsed >= 0 && elapsed < 0.5 ? Math.pow(1 - elapsed / 0.5, 0.6) : 0;
      if (!g) continue;
      g.line.scale.x = 1 + amp * 0.03;
      g.haloMat.opacity = amp * 0.3;
      g.shadowMat.opacity = 0.55 + amp * 0.28;
    }
  }

  function updateOverlay() {
    updateGateFx();
    if (!overlay) return;
    overlay.draw({
      vehicles: vehicles.map((v) => ({
        object: v.mesh,
        width: v.width,
        length: v.length,
        top: v.top,
        speedKmh: v.speed * 3.6,
        hidden: v.hidden,
        vehicle: v,
      })),
      showBoxes: boxesOn,
      mobile: viewWidth < 700,
    });
  }

  /* ---------- Shared runtime / camera ---------- */
  let viewWidth = 1;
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
      camPos.x + pointer.x * 0.9 + drift * 0.25,
      camPos.y - pointer.y * 0.35,
      camPos.z + pointer.x * 0.3,
    );
    camera.lookAt(
      camTarget.x + pointer.x * 0.4 + drift * 0.25,
      camTarget.y - pointer.y * 0.15,
      camTarget.z,
    );
  }

  function setCamera(index) {
    camIndex = ((index % CAM_PRESETS.length) + CAM_PRESETS.length) % CAM_PRESETS.length;
  }

  let labelsOn = true;
  let lastHud = 0;
  let lastTodNow = 0;

  function syncLabels() {
    chipsEl?.classList.toggle("is-off", !labelsOn);
  }

  function prewarm(seconds) {
    const dt = 1 / 30;
    const steps = Math.round(seconds / dt);
    for (let s = 0; s < steps; s++) {
      simTime += dt;
      for (const vehicle of vehicles) {
        adjustSpeed(vehicle, dt);
        stepVehicle(vehicle, dt);
      }
    }
    for (const ring of pulses) {
      ring.active = false;
      ring.mesh.visible = false;
      ring.material.opacity = 0;
    }
    for (const vehicle of vehicles) {
      vehicle.status = "ok";
      vehicle.speed = vehicle.baseSpeed;
    }
    gateFlashes.left = -99;
    gateFlashes.right = -99;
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
    fov: { wide: 38, medium: 44, narrow: 50 },
    pixelRatioCap: (width) =>
      captureMode ? 1.7 : qualityPixelRatioCap(qualityState.profile, width),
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
      simTime += delta;
      for (const vehicle of vehicles) adjustSpeed(vehicle, delta);
      for (const vehicle of vehicles) stepVehicle(vehicle, delta);
      updatePulses(delta);

      // Gentle palm sway
      for (const palm of palms) {
        palm.crown.rotation.z = Math.sin(simTime * 1.15 + palm.phase) * 0.045;
        palm.crown.rotation.x = Math.sin(simTime * 0.85 + palm.phase * 1.6) * 0.03;
      }
      // Pedestrians strolling along the promenade
      for (const w of walkers) {
        w.z += w.dir * w.speed * delta;
        if (w.z > 22) w.z = -52;
        else if (w.z < -52) w.z = 22;
        const stride = Math.sin(simTime * w.speed * 3.4 + w.phase);
        w.group.position.set(w.x, w.baseY + Math.abs(stride) * 0.026, w.z);
        w.group.rotation.y = w.dir > 0 ? 0 : Math.PI;
        w.legL.rotation.x = stride * 0.48;
        w.legR.rotation.x = -stride * 0.48;
        w.armL.rotation.x = -stride * 0.36;
        w.armR.rotation.x = stride * 0.36;
      }

      // Animated sky, sea shader time + shoreline foam and bobbing boats
      skyDome.uniforms.uTime.value = simTime;
      waterUniforms.uTime.value = simTime;
      foamMat.opacity = (0.32 + Math.sin(simTime * 0.8) * 0.12) * todFoam;
      foamMat2.opacity = (0.16 + Math.sin(simTime * 0.8 + 1.7) * 0.08) * todFoam;
      foam2.position.x = SEA_X - 1.15 + Math.sin(simTime * 0.55) * 0.2;
      // Night boost for headlight beams and brake glow sprites
      for (const vehicle of vehicles) {
        if (vehicle.hidden) continue;
        const beamOpacity = 0.36 * (1 + todNight * 0.85);
        for (const beam of vehicle.beams) beam.material.opacity = beamOpacity;
        const braking = vehicle.speed < vehicle.baseSpeed - 0.6 || vehicle.status === "cross";
        for (const glow of vehicle.brakeGlows) {
          const base = glow.userData.baseOpacity || 0.7;
          glow.visible = braking || todNight > 0.55;
          glow.material.opacity = braking ? base * 1.35 : base * 0.8 * todNight;
        }
      }
      for (const boat of boats) {
        boat.group.position.y = boat.baseY + Math.sin(simTime * 0.7 + boat.phase) * 0.045;
        boat.group.rotation.z = Math.sin(simTime * 0.55 + boat.phase) * 0.035;
      }

      // Camera parallax + slow breathing drift
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;
      const drift = captureMode ? 0 : Math.sin(simTime * 0.18) * 0.35;
      applyCamera(drift);
    },
    render: (delta) => postfx.render(scene, camera, simTime, delta),
    afterFrame: (now) => {
      // Day/night cycle in real time (not the frame-clamped delta, so it
      // stays accurate even on slow devices); frozen during captures.
      if (!captureMode && lastTodNow > 0) {
        todPhase = (todPhase + (now - lastTodNow) / (TOD_CYCLE * 1000)) % 1;
      }
      lastTodNow = now;
      updateTod();
      updateChips();
      updateOverlay();
      if (now - lastHud > 250) {
        if (!runtime.isPaused()) updateHud();
        lastHud = now;
      }
    },
    onReady,
    onContextLost,
  });

  prewarm(12);
  updateTod();
  updateHud();
  syncLabels();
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
      gateGroup.visible = Boolean(value);
      runtime.invalidate();
    },
    setCamera(index) {
      setCamera(index);
      runtime.invalidate();
    },
    setQuality(profile) {
      runtime.setPixelRatioCap((w) =>
        captureMode ? 1.7 : qualityPixelRatioCap(profile, w),
      );
      postfx.setProfile(
        captureMode ? "high" : postfxProfileFor(profile, viewWidth || window.innerWidth),
      );
    },
    destroy() {
      runtime.destroy();
      overlay?.destroy();
      postfx.dispose();
      pulses.forEach((p) => p.material.dispose());
      pulseGeo.dispose();
      envMap.dispose?.();
      renderer.forceContextLoss?.();
      renderer.dispose();
    },
  };
}
