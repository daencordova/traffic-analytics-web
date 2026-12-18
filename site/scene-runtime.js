/* Shared scene runtime: resize/ResizeObserver, adaptive pixel ratio, pointer
   parallax wiring, active/pause RAF loop and WebGL context-loss handling.
   Both the current and conceptual scenes delegate their lifecycle here. */

export function createSceneRuntime({
  canvas,
  sceneEl,
  scene,
  camera,
  renderer,
  pointerTarget = null,
  pointer = null,
  captureMode = false,
  fov = { wide: 38, medium: 44, narrow: 50 },
  pixelRatioCap = (width) => Math.min(window.devicePixelRatio || 1, width < 700 ? 1.3 : 1.7),
  onResize = null,
  tick,
  render = null,
  afterFrame = null,
  onReady = null,
  onContextLost = null,
}) {
  let viewWidth = 1;
  let viewHeight = 1;
  let prCap = pixelRatioCap;
  let pixelRatio = pixelRatioCap(1);
  let started = false;
  let active = false;
  let paused = false;
  let disposed = false;
  let renderDirty = true;
  let rafId = 0;
  let last = performance.now();
  let adaptFrames = 0;
  let adaptTime = 0;

  function resize() {
    const rect = sceneEl.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return;
    viewWidth = Math.round(rect.width);
    viewHeight = Math.round(rect.height);
    const aspect = viewWidth / viewHeight;
    const compact = aspect < 1.4;
    camera.aspect = aspect;
    camera.fov = compact ? (aspect < 1.05 ? fov.narrow : fov.medium) : fov.wide;
    camera.updateProjectionMatrix();
    pixelRatio = prCap(viewWidth);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(viewWidth, viewHeight, false);
    renderDirty = true;
    onResize?.(viewWidth, viewHeight);
  }

  let resizeObserver = null;
  if ("ResizeObserver" in window) {
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(sceneEl);
  } else {
    window.addEventListener("resize", resize);
  }

  const onPointerMove = (event) => {
    if (!pointerTarget || !pointer) return;
    const rect = pointerTarget.getBoundingClientRect();
    pointer.tx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    pointer.ty = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
  };
  const onPointerLeave = () => {
    if (!pointer) return;
    pointer.tx = 0;
    pointer.ty = 0;
  };
  const pointerEnabled = Boolean(
    pointerTarget && pointer && !captureMode && window.matchMedia("(pointer: fine)").matches,
  );
  if (pointerEnabled) {
    pointerTarget.addEventListener("pointermove", onPointerMove, { passive: true });
    pointerTarget.addEventListener("pointerleave", onPointerLeave, { passive: true });
  }

  function handleContextLost(event) {
    event.preventDefault();
    active = false;
    cancelAnimationFrame(rafId);
    onContextLost?.();
  }
  canvas.addEventListener("webglcontextlost", handleContextLost, false);

  function maybeAdapt(rawDelta) {
    if (captureMode || !started) return;
    if (rawDelta > 0.25) return;
    adaptFrames += 1;
    adaptTime += rawDelta;
    if (adaptFrames < 70) return;
    const avg = adaptTime / adaptFrames;
    adaptFrames = 0;
    adaptTime = 0;
    const floor = viewWidth < 700 ? 0.82 : 1.0;
    const ceiling = prCap(viewWidth);
    if (avg > 0.032 && pixelRatio > floor) {
      pixelRatio = Math.max(floor, +(pixelRatio - 0.18).toFixed(2));
      renderer.setPixelRatio(pixelRatio);
      renderDirty = true;
    } else if (avg < 0.021 && pixelRatio < ceiling) {
      pixelRatio = Math.min(ceiling, +(pixelRatio + 0.1).toFixed(2));
      renderer.setPixelRatio(pixelRatio);
      renderDirty = true;
    }
  }

  function frame(now) {
    if (disposed || !active) return;
    rafId = requestAnimationFrame(frame);
    const rawDelta = (now - last) / 1000;
    last = now;
    maybeAdapt(rawDelta);
    const delta = Math.min(0.05, Math.max(0, rawDelta));
    if (!paused) tick?.(delta);
    if (!paused || renderDirty) {
      if (render) render(delta);
      else renderer.render(scene, camera);
      renderDirty = false;
      if (!started) {
        started = true;
        onReady?.();
      }
    }
    afterFrame?.(now, delta);
  }

  resize();

  return {
    start() {
      if (disposed) return;
      if (active) return;
      active = true;
      last = performance.now();
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(frame);
    },
    setActive(value) {
      const next = Boolean(value);
      if (active === next) return;
      active = next;
      if (active) {
        last = performance.now();
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(frame);
      } else {
        cancelAnimationFrame(rafId);
      }
    },
    setPaused(value) {
      paused = Boolean(value);
      if (!paused) last = performance.now();
      renderDirty = true;
    },
    isPaused() {
      return paused;
    },
    invalidate() {
      renderDirty = true;
    },
    getSize() {
      return { width: viewWidth, height: viewHeight, pixelRatio };
    },
    setPixelRatioCap(fn) {
      if (disposed || typeof fn !== "function") return;
      prCap = fn;
      if (viewWidth > 1) {
        pixelRatio = prCap(viewWidth);
        renderer.setPixelRatio(pixelRatio);
        renderDirty = true;
      }
    },
    resize,
    destroy() {
      if (disposed) return;
      disposed = true;
      active = false;
      cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      else window.removeEventListener("resize", resize);
      canvas.removeEventListener("webglcontextlost", handleContextLost, false);
      if (pointerEnabled) {
        pointerTarget.removeEventListener("pointermove", onPointerMove);
        pointerTarget.removeEventListener("pointerleave", onPointerLeave);
      }
    },
  };
}
