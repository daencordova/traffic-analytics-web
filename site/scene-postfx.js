/* Lightweight procedural post-processing: selective bloom, color grading,
   vignette and film grain. Uses only Three core (no external addon files).
   Desktop-only by default; render() falls back to direct rendering when off. */

import * as THREE from "./assets/vendor/three/three.module.min.js";

const VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BRIGHT_FRAG = `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform float uThreshold;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tDiffuse, vUv).rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float w = smoothstep(uThreshold, uThreshold + 0.35, l);
    gl_FragColor = vec4(c * w, 1.0);
  }
`;

const BLUR_FRAG = `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform vec2 uTexel;
  uniform vec2 uDir;
  varying vec2 vUv;
  void main() {
    vec2 stepUv = uTexel * uDir;
    vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
    sum += texture2D(tDiffuse, vUv + stepUv * 1.384615).rgb * 0.316216;
    sum += texture2D(tDiffuse, vUv - stepUv * 1.384615).rgb * 0.316216;
    sum += texture2D(tDiffuse, vUv + stepUv * 3.230769).rgb * 0.070270;
    sum += texture2D(tDiffuse, vUv - stepUv * 3.230769).rgb * 0.070270;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const COPY_FRAG = `
  precision highp float;
  uniform sampler2D tDiffuse;
  varying vec2 vUv;
  void main() {
    gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb, 1.0);
  }
`;

const COMPOSITE_FRAG = `
  precision highp float;
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform sampler2D tDof;
  uniform sampler2D tDepth;
  uniform float uBloom;
  uniform float uTime;
  uniform float uGrain;
  uniform float uVignette;
  uniform float uSaturation;
  uniform float uContrast;
  uniform float uNear;
  uniform float uFar;
  uniform float uFocusStart;
  uniform float uFocusEnd;
  uniform float uDofStrength;
  varying vec2 vUv;

  vec3 linearToSrgb(vec3 c) {
    return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  }
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    vec3 col = texture2D(tScene, vUv).rgb;
    vec3 bloom = texture2D(tBloom, vUv).rgb;

    // Subtle depth-of-field: blend a blurred copy on far distances only
    float depth = texture2D(tDepth, vUv).x;
    float z = depth * 2.0 - 1.0;
    float linear = (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
    float blur = smoothstep(uFocusStart, uFocusEnd, linear) * uDofStrength;
    vec3 dofColor = texture2D(tDof, vUv).rgb;
    col = mix(col, dofColor, clamp(blur, 0.0, 0.7));

    col += bloom * uBloom;

    // Filmic-ish saturation / contrast in linear space
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(luma), col, uSaturation);
    col = max((col - 0.5) * uContrast + 0.5, vec3(0.0));

    // Vignette
    vec2 q = vUv - 0.5;
    float vig = smoothstep(0.82, 0.28, length(q) * 1.15);
    col *= mix(1.0, vig, uVignette);

    vec3 srgb = linearToSrgb(clamp(col, 0.0, 1.0));

    // Subtle animated grain
    float g = hash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 37.0) - 0.5;
    srgb += g * uGrain;

    gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
  }
`;

export function createPostFX(renderer, options = {}) {
  let enabled = options.enabled !== false;
  let profile = options.profile ?? "high"; // "high" | "medium" | "off"
  const supports = options.supports ?? (() => true);
  const strength = options.bloom ?? 0.62;
  const threshold = options.threshold ?? 0.62;
  let autoDisabled = false;
  let adaptFrames = 0;
  let adaptTime = 0;

  const rtType = renderer.extensions?.has?.("EXT_color_buffer_half_float")
    ? THREE.HalfFloatType
    : THREE.UnsignedByteType;

  const depthTexture = new THREE.DepthTexture(1, 1);
  depthTexture.type = THREE.UnsignedIntType;
  const sceneRT = new THREE.WebGLRenderTarget(1, 1, {
    type: rtType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
    depthTexture,
  });
  sceneRT.texture.colorSpace = THREE.NoColorSpace;

  const bloomOpts = {
    type: rtType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  };
  const bloomA = new THREE.WebGLRenderTarget(1, 1, bloomOpts);
  const bloomB = new THREE.WebGLRenderTarget(1, 1, bloomOpts);
  const dofA = new THREE.WebGLRenderTarget(1, 1, bloomOpts);
  const dofB = new THREE.WebGLRenderTarget(1, 1, bloomOpts);
  for (const rt of [bloomA, bloomB, dofA, dofB]) rt.texture.colorSpace = THREE.NoColorSpace;

  const quadScene = new THREE.Scene();
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);

  const brightMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uThreshold: { value: threshold } },
    vertexShader: VERT,
    fragmentShader: BRIGHT_FRAG,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const blurMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2() } },
    vertexShader: VERT,
    fragmentShader: BLUR_FRAG,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const copyMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: VERT,
    fragmentShader: COPY_FRAG,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const compositeMat = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: null },
      tBloom: { value: null },
      tDof: { value: null },
      tDepth: { value: null },
      uBloom: { value: strength },
      uTime: { value: 0 },
      uGrain: { value: 0.018 },
      uVignette: { value: 0.36 },
      uSaturation: { value: 1.08 },
      uContrast: { value: 1.06 },
      uDofStrength: { value: 0.46 },
      uNear: { value: 0.1 },
      uFar: { value: 260 },
      uFocusStart: { value: 28 },
      uFocusEnd: { value: 138 },
    },
    vertexShader: VERT,
    fragmentShader: COMPOSITE_FRAG,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  quadCamera.position.z = 1;
  const quad = new THREE.Mesh(quadGeo, brightMat);
  quad.frustumCulled = false;
  quadScene.add(quad);
  const size = new THREE.Vector2();

  /* Per-profile look: "high" keeps bloom + depth-of-field + grain; "medium"
     keeps a light bloom for tablets but drops DOF and most grain. */
  function applyProfile() {
    if (profile === "medium") {
      compositeMat.uniforms.uBloom.value = strength * 0.55;
      compositeMat.uniforms.uDofStrength.value = 0.0;
      compositeMat.uniforms.uGrain.value = 0.008;
      compositeMat.uniforms.uVignette.value = 0.28;
    } else {
      compositeMat.uniforms.uBloom.value = strength;
      compositeMat.uniforms.uDofStrength.value = 0.46;
      compositeMat.uniforms.uGrain.value = 0.018;
      compositeMat.uniforms.uVignette.value = 0.36;
    }
  }
  applyProfile();

  function ensureSize() {
    renderer.getDrawingBufferSize(size);
    const w = Math.max(2, Math.floor(size.x));
    const h = Math.max(2, Math.floor(size.y));
    if (sceneRT.width === w && sceneRT.height === h) return;
    sceneRT.setSize(w, h);
    const bw = Math.max(2, Math.floor(w / 4));
    const bh = Math.max(2, Math.floor(h / 4));
    bloomA.setSize(bw, bh);
    bloomB.setSize(bw, bh);
    dofA.setSize(Math.max(2, Math.floor(w / 2)), Math.max(2, Math.floor(h / 2)));
    dofB.setSize(Math.max(2, Math.floor(w / 2)), Math.max(2, Math.floor(h / 2)));
  }

  function draw(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCamera);
  }

  function render(scene, camera, time, delta = 0.016) {
    if (!enabled || autoDisabled || profile === "off" || !supports()) {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }
    // If the device cannot sustain interactive frame times, drop post-fx for
    // the rest of the session and keep the direct render path.
    if (delta > 0 && delta < 0.25) {
      adaptFrames += 1;
      adaptTime += delta;
      if (adaptFrames >= 90) {
        if (adaptTime / adaptFrames > 0.038) {
          autoDisabled = true;
          renderer.setRenderTarget(null);
          renderer.render(scene, camera);
          return;
        }
        adaptFrames = 0;
        adaptTime = 0;
      }
    }
    ensureSize();

    // 1. Scene into HDR/tone-mapped linear-ish target
    renderer.setRenderTarget(sceneRT);
    renderer.clear();
    renderer.render(scene, camera);

    // 2. Depth-of-field source: half-res copy + Gaussian blur (skipped when
    // the profile has no DOF; the composite then samples the sharp scene).
    const dofOn = compositeMat.uniforms.uDofStrength.value > 0;
    if (dofOn) {
      copyMat.uniforms.tDiffuse.value = sceneRT.texture;
      draw(copyMat, dofA);
      blurMat.uniforms.uTexel.value.set(1 / dofA.width, 1 / dofA.height);
      blurMat.uniforms.tDiffuse.value = dofA.texture;
      blurMat.uniforms.uDir.value.set(1, 0);
      draw(blurMat, dofB);
      blurMat.uniforms.tDiffuse.value = dofB.texture;
      blurMat.uniforms.uDir.value.set(0, 1);
      draw(blurMat, dofA);
    }

    // 3. Bright pass at quarter resolution
    brightMat.uniforms.tDiffuse.value = sceneRT.texture;
    draw(brightMat, bloomA);

    // 4. Two ping-pong Gaussian iterations (H + V)
    const bw = bloomA.width;
    const bh = bloomA.height;
    blurMat.uniforms.uTexel.value.set(1 / bw, 1 / bh);
    for (let i = 0; i < 2; i++) {
      const spread = i === 0 ? 1 : 2.1;
      blurMat.uniforms.tDiffuse.value = bloomA.texture;
      blurMat.uniforms.uDir.value.set(spread, 0);
      draw(blurMat, bloomB);
      blurMat.uniforms.tDiffuse.value = bloomB.texture;
      blurMat.uniforms.uDir.value.set(0, spread);
      draw(blurMat, bloomA);
    }

    // 5. Composite to screen
    compositeMat.uniforms.tScene.value = sceneRT.texture;
    compositeMat.uniforms.tBloom.value = bloomA.texture;
    compositeMat.uniforms.tDof.value = dofOn ? dofA.texture : sceneRT.texture;
    compositeMat.uniforms.tDepth.value = sceneRT.depthTexture;
    compositeMat.uniforms.uNear.value = camera.near;
    compositeMat.uniforms.uFar.value = camera.far;
    compositeMat.uniforms.uTime.value = time + delta;
    draw(compositeMat, null);
  }

  function dispose() {
    renderer.setRenderTarget(null);
    sceneRT.dispose();
    depthTexture.dispose();
    bloomA.dispose();
    bloomB.dispose();
    dofA.dispose();
    dofB.dispose();
    quadGeo.dispose();
    brightMat.dispose();
    blurMat.dispose();
    copyMat.dispose();
    compositeMat.dispose();
  }

  return {
    render,
    dispose,
    setEnabled(value) {
      enabled = Boolean(value);
    },
    setProfile(value) {
      if (value !== "high" && value !== "medium" && value !== "off") return;
      profile = value;
      applyProfile();
      if (value === "off") renderer.setRenderTarget(null);
    },
    getProfile() {
      return profile;
    },
    isEnabled() {
      return enabled && !autoDisabled && profile !== "off" && supports();
    },
  };
}
