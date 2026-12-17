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

export function createEnvMap(renderer, mode = "actual") {
  const w = 512;
  const h = 256;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paintEnv(c.getContext("2d"), w, h, mode);
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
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
