/* Procedural environment map and PBR texture helpers shared by both scenes.
   Everything is generated at runtime: no external HDRI or texture assets. */

import * as THREE from "./assets/vendor/three/three.module.min.js";

function paintEnv(ctx, w, h, mode) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  if (mode === "concept") {
    sky.addColorStop(0.0, "#050916");
    sky.addColorStop(0.28, "#0e1a3a");
    sky.addColorStop(0.44, "#2b2c5e");
    sky.addColorStop(0.5, "#a35f7c");
    sky.addColorStop(0.54, "#f0a074");
    sky.addColorStop(0.58, "#7a4a5e");
    sky.addColorStop(0.66, "#201f34");
    sky.addColorStop(1.0, "#0d0e18");
  } else {
    sky.addColorStop(0.0, "#071a2c");
    sky.addColorStop(0.26, "#1c4a63");
    sky.addColorStop(0.42, "#7d7a86");
    sky.addColorStop(0.5, "#f3b078");
    sky.addColorStop(0.54, "#d68a62");
    sky.addColorStop(0.62, "#3b3f4a");
    sky.addColorStop(1.0, "#161d22");
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Warm low sun glow (equirect: horizon at y = 0.5h)
  const sunX = mode === "concept" ? w * 0.37 : w * 0.57;
  const sunY = h * 0.5;
  const glow = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, h * 0.42);
  glow.addColorStop(0, "rgba(255,240,214,0.98)");
  glow.addColorStop(0.16, "rgba(255,190,128,0.72)");
  glow.addColorStop(0.5, "rgba(240,130,96,0.24)");
  glow.addColorStop(1, "rgba(240,120,96,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Cool fill opposite the sun so paint/glass reflections are not monochrome.
  const coolX = (sunX + w * 0.5) % w;
  const cool = ctx.createRadialGradient(coolX, h * 0.28, 2, coolX, h * 0.28, h * 0.45);
  cool.addColorStop(0, "rgba(120,180,255,0.36)");
  cool.addColorStop(1, "rgba(80,130,220,0)");
  ctx.fillStyle = cool;
  ctx.fillRect(0, 0, w, h);
}

/* The painted equirectangular source is cached per mode; only the PMREM
   prefilter needs to run per renderer/context (it is GPU-only). */
const envSourceCache = new Map();

export function createEnvMap(renderer, mode = "actual") {
  let base = envSourceCache.get(mode);
  if (!base) {
    const w = 512;
    const h = 256;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    paintEnv(c.getContext("2d"), w, h, mode);
    base = new THREE.CanvasTexture(c);
    base.mapping = THREE.EquirectangularReflectionMapping;
    base.colorSpace = THREE.SRGBColorSpace;
    base.needsUpdate = true;
    envSourceCache.set(mode, base);
  }
  const tex = base.clone();
  tex.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(tex).texture;
  pmrem.dispose();
  tex.dispose();
  return env;
}

export function canvasTexture(renderer, width, height, draw, repeat = [1, 1], opts = {}) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  draw(c.getContext("2d"), width, height);
  const tex = new THREE.CanvasTexture(c);
  if (opts.srgb !== false) tex.colorSpace = THREE.SRGBColorSpace;
  else tex.colorSpace = THREE.NoColorSpace;
  const wrap = opts.wrap ?? THREE.RepeatWrapping;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;
  return tex;
}

/* Build a tangent-space normal map from a height canvas. */
export function normalMapFromCanvas(renderer, draw, size = 256, strength = 2.2, repeat = [1, 1]) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  draw(ctx, size, size);
  const src = ctx.getImageData(0, 0, size, size).data;
  const out = document.createElement("canvas");
  out.width = size;
  out.height = size;
  const octx = out.getContext("2d");
  const img = octx.createImageData(size, size);
  const dst = img.data;
  const h = (x, y) => {
    const xi = ((x % size) + size) % size;
    const yi = ((y % size) + size) % size;
    const i = (yi * size + xi) * 4;
    return (src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114) / 255;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      const i = (y * size + x) * 4;
      dst[i] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      dst[i + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      dst[i + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      dst[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(out);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;
  return tex;
}

/* Procedural animated sky dome: gradient, sun/moon glow, layered fbm clouds
   (dusk for "actual", hazy night with stars for "concept"). */
export function createSkyDome(mode = "actual", radius = 235) {
  const isNight = mode === "concept";
  const uniforms = {
    uTime: { value: 0 },
    uIsNight: { value: isNight ? 1 : 0 },
    uSunDir: { value: new THREE.Vector3(isNight ? 0.1 : 0.25, isNight ? 0.08 : 0.14, -1).normalize() },
    uZenith: { value: new THREE.Color(isNight ? 0x040817 : 0x061a2d) },
    uHorizon: { value: new THREE.Color(isNight ? 0x8a536f : 0xd8824f) },
    uGround: { value: new THREE.Color(isNight ? 0x0b1020 : 0x142530) },
    uSun: { value: new THREE.Color(isNight ? 0xffc48a : 0xffd9a4) },
    uCloud: { value: new THREE.Color(isNight ? 0x2a2138 : 0x5e586c) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime;
      uniform float uIsNight;
      uniform vec3 uSunDir;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSun;
      uniform vec3 uCloud;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = p * 2.03 + vec2(17.3, 9.1);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        float t = uTime;

        vec3 col = mix(uHorizon, uZenith, smoothstep(-0.04, 0.42, h));
        col = mix(col, uGround, smoothstep(0.0, -0.12, h));

        vec3 sdir = normalize(uSunDir);
        float sd = max(dot(d, sdir), 0.0);
        // warm horizon glow around sun azimuth
        float azimuth = max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(sdir.x, 0.0, sdir.z))), 0.0);
        col += uSun * pow(azimuth, 6.0) * exp(-abs(h) * 9.0) * 0.28;
        col += uSun * pow(sd, 22.0) * 0.32;
        col += uSun * pow(sd, 180.0) * 0.9;

        // Clouds projected onto a plane above the horizon, scrolling slowly
        if (h > 0.01) {
          vec2 uv = d.xz / (h + 0.22);
          uv.x += t * 0.006;
          uv.y += t * 0.002;
          float n = fbm(uv * 1.15);
          float n2 = fbm(uv * 2.6 + vec2(t * 0.012, 0.0));
          float mask = smoothstep(0.56, 0.8, n * 0.75 + n2 * 0.25);
          float band = smoothstep(0.01, 0.1, h) * (1.0 - smoothstep(0.24, 0.52, h));
          float cover = mask * band * mix(0.74, 0.46, uIsNight);
          vec3 lit = mix(uCloud * 0.65, uSun * 0.9, clamp(exp(-h * 8.0) * (0.28 + 0.72 * azimuth), 0.0, 1.0));
          lit = mix(lit, uCloud * 1.15, smoothstep(0.55, 0.85, n2));
          col = mix(col, lit, clamp(cover, 0.0, 0.78));
        }

        // Sun / moon disc (partially behind clouds via slight haze)
        float disc = smoothstep(0.99955, 0.99985, sd);
        col = mix(col, uSun * 1.35, disc * 0.92);

        // Night stars
        if (uIsNight > 0.5 && h > 0.03) {
          vec2 g = floor(d.xz / (h + 0.15) * 420.0);
          float star = step(0.996, hash(g)) * (0.55 + 0.45 * sin(t * 1.3 + hash(g) * 40.0));
          col += vec3(0.85, 0.9, 1.0) * star * smoothstep(0.03, 0.25, h) * 0.9;
        }

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 18), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

/* Soft studio-ish reflection panel sprite used to add subtle lens glow. */
export function makeSoftGlowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.22, "rgba(255,255,255,0.72)");
  g.addColorStop(0.55, "rgba(255,255,255,0.18)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
