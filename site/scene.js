/* Scene manager.
   - Current scene ("actual") is the default and loads on boot.
   - Conceptual scene ("concept") is clearly labelled as not implemented and is
     lazy-loaded only when selected; it is discarded when hidden.
   - Falls back to static posters when WebGL is unavailable, creation fails or
     the user prefers reduced motion. */

import { createAmbientAudio } from "./scene-audio.js";
import { QUALITY_LABELS, qualityState } from "./scene-quality.js";

const hero = document.querySelector(".hero");
const stage = document.querySelector(".hero-stage");
const wrapFor = (mode) => document.querySelector(`.hero-scene[data-scene="${mode}"]`);
const wraps = { actual: wrapFor("actual"), concept: wrapFor("concept") };
const chipsFor = (mode) => wraps[mode]?.querySelector("[data-scene-chips]") || null;
const controlsFor = (mode) => document.querySelector(`[data-scene-controls][data-controls="${mode}"]`);
const modes = ["actual", "concept"];

const badge = document.querySelector("[data-concept-badge]");
const announcer = document.querySelector("[data-scene-announcer]");
const metricsActual = document.querySelector(".metrics-actual");
const metricsConcept = document.querySelector(".metrics-concept");
const disclaimerActual = document.querySelector(".disclaimer-actual");
const disclaimerConcept = document.querySelector(".disclaimer-concept");
const modeButtons = Array.from(document.querySelectorAll("[data-mode]"));

const STATIC_HUD = {
  actual: {
    "left-car": "89",
    "left-moto": "0",
    "left-bus": "2",
    "left-truck": "6",
    "left-total": "97",
    "right-car": "93",
    "right-moto": "0",
    "right-bus": "1",
    "right-truck": "2",
    "right-total": "96",
    flow: "9 060",
    avg: "73",
    p85: "106",
    crossings: "193",
  },
  concept: {
    total: "18",
    avg: "54 <small>km/h</small>",
    events: "7",
  },
};

const requestedMode = new URLSearchParams(window.location.search).get("scene");
const state = {
  mode: requestedMode === "concept" ? "concept" : "actual",
  labels: { actual: true, concept: true },
  boxes: { actual: true, concept: true },
  gate: true,
  paused: { actual: false, concept: false },
  camera: { actual: 0, concept: 0 },
  rain: false,
};
qualityState.load();
const CAMERA_COUNT = 3;
const ambientAudio = createAmbientAudio();
let soundOn = false;
function toggleSound() {
  soundOn = ambientAudio.toggle();
  syncUi();
}
const controllers = { actual: null, concept: null };
const loading = { actual: null, concept: null };

const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const saveDataQuery = window.matchMedia("(prefers-reduced-data: reduce)");
function wantsSaveData() {
  return saveDataQuery.matches || navigator.connection?.saveData === true;
}
let canRender = false;
let inView = true;
let pageVisible = !document.hidden;
let booted = false;
let leaving = null;
let leaveTimer = 0;
let conceptPreloaded = false;

function preloadConcept() {
  if (conceptPreloaded || !canRender) return;
  conceptPreloaded = true;
  import("./scene-concept.js").catch(() => {
    conceptPreloaded = false;
  });
}

function scheduleIdle(fn) {
  if ("requestIdleCallback" in window) window.requestIdleCallback(fn, { timeout: 2800 });
  else setTimeout(fn, 1800);
}

function syncUrl(mode) {
  try {
    const url = new URL(window.location.href);
    if (mode === "concept") url.searchParams.set("scene", "concept");
    else url.searchParams.delete("scene");
    if (url.href !== window.location.href) {
      window.history.replaceState(null, "", url);
    }
  } catch {
    /* history API unavailable */
  }
}

function finishLeaving() {
  const prev = leaving;
  leaving = null;
  clearTimeout(leaveTimer);
  leaveTimer = 0;
  if (prev === "concept") discard("concept");
  syncUi();
}

function hasWebGL() {
  try {
    const test = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (test.getContext("webgl2") || test.getContext("webgl") || test.getContext("experimental-webgl")),
    );
  } catch {
    return false;
  }
}

function modeIsActive(mode) {
  return state.mode === mode && inView && pageVisible && !reducedMotionQuery.matches;
}

function applyStaticHud(mode) {
  const prefix = mode === "actual" ? "data-hud" : "data-concept-hud";
  for (const [key, value] of Object.entries(STATIC_HUD[mode])) {
    const el = document.querySelector(`[${prefix}="${key}"]`);
    if (el) el.innerHTML = value;
  }
}

function markFallback(mode, error) {
  const wrap = wraps[mode];
  if (!wrap) return;
  if (error) console.warn("Hero 3D no disponible; se muestra la imagen estática.", error);
  wrap.classList.add("is-fallback");
  if (!hasWebGL()) wrap.classList.add("no-webgl");
  applyStaticHud(mode);
  const chips = chipsFor(mode);
  if (chips) chips.classList.add("is-off");
}

function syncControls(mode) {
  const group = controlsFor(mode);
  if (!group) return;
  const available = Boolean(controllers[mode]) && state.mode === mode;
  group.hidden = !available;
  group.querySelectorAll("[data-control]").forEach((btn) => {
    const key = btn.dataset.control;
    if (key === "pause") {
      btn.setAttribute("aria-pressed", String(state.paused[mode]));
      btn.textContent = state.paused[mode] ? "Reanudar" : "Pausar";
    } else if (key === "labels") {
      btn.setAttribute("aria-pressed", String(state.labels[mode]));
    } else if (key === "boxes") {
      btn.setAttribute("aria-pressed", String(state.boxes[mode]));
    } else if (key === "gate") {
      btn.setAttribute("aria-pressed", String(state.gate));
    } else if (key === "camera") {
      btn.textContent = `Cámara ${state.camera[mode] + 1}/${CAMERA_COUNT}`;
    } else if (key === "quality") {
      btn.textContent = `Calidad: ${QUALITY_LABELS[qualityState.profile]}`;
    } else if (key === "rain") {
      btn.setAttribute("aria-pressed", String(state.rain));
    } else if (key === "sound") {
      btn.setAttribute("aria-pressed", String(soundOn));
    }
  });
  const pausedBadge = group.querySelector("[data-paused-badge]");
  if (pausedBadge) pausedBadge.hidden = !state.paused[mode];
}

function syncUi() {
  const mode = state.mode;
  for (const name of modes) {
    const wrap = wraps[name];
    if (!wrap) continue;
    const active = name === mode;
    const isLeaving = !active && name === leaving;
    wrap.hidden = !(active || isLeaving);
    wrap.classList.toggle("is-active", active);
    wrap.classList.toggle("is-leaving", isLeaving);
    // concept sits after actual in the DOM: entering concept needs an
    // opacity fade on top, while leaving concept fades out over actual.
    wrap.classList.toggle("enter-top", active && name === "concept" && leaving === "actual");
    wrap.classList.toggle("leave-top", isLeaving && name === "concept");
    wrap.setAttribute("aria-hidden", String(!active));
    syncControls(name);
  }
  if (badge) badge.hidden = mode !== "concept";
  if (metricsActual) {
    metricsActual.hidden = mode !== "actual";
    if (mode === "actual") metricsActual.classList.add("is-visible");
  }
  if (metricsConcept) {
    metricsConcept.hidden = mode !== "concept";
    if (mode === "concept") metricsConcept.classList.add("is-visible");
  }
  if (disclaimerActual) disclaimerActual.hidden = mode !== "actual";
  if (disclaimerConcept) disclaimerConcept.hidden = mode !== "concept";
  for (const btn of modeButtons) {
    btn.setAttribute("aria-pressed", String(btn.dataset.mode === mode));
  }
  if (hero) hero.dataset.sceneMode = mode;
  if (stage) stage.dataset.sceneMode = mode;
}

function pushState(mode) {
  const controller = controllers[mode];
  if (!controller) return;
  controller.setLabels(state.labels[mode]);
  controller.setBoxes?.(state.boxes[mode]);
  controller.setGate?.(state.gate);
  controller.setPaused(state.paused[mode]);
  controller.setCamera?.(state.camera[mode]);
  controller.setRain?.(state.rain);
  controller.setQuality?.(qualityState.profile);
  controller.setActive(modeIsActive(mode));
}

function ensureController(mode) {
  if (controllers[mode] || loading[mode] || !canRender) return loading[mode] || Promise.resolve();
  const wrap = wraps[mode];
  const canvas = wrap?.querySelector("[data-scene-canvas]");
  if (!wrap || !canvas) return Promise.resolve();
  loading[mode] = (async () => {
    try {
      wrap.classList.add("is-loading");
      if (announcer) {
        announcer.textContent =
          mode === "concept" ? "Cargando escena conceptual…" : "Cargando escena…";
      }
      const module =
        mode === "actual" ? await import("./scene-actual.js") : await import("./scene-concept.js");
      if (state.mode !== mode) return; // mode changed while the module was loading
      const factory = mode === "actual" ? module.createActualScene : module.createConceptScene;
      const controller = factory({
        canvas,
        chipsEl: chipsFor(mode),
        hero,
        onReady: () => wrap.classList.add("is-ready"),
        onContextLost: () => {
          if (controllers[mode] !== controller) return;
          discard(mode);
          markFallback(mode, new Error("Contexto WebGL perdido"));
          if (announcer) {
            announcer.textContent =
              "La animación 3D no está disponible; se muestra la imagen estática.";
          }
          syncUi();
        },
      });
      controllers[mode] = controller;
      wrap.classList.remove("no-webgl", "is-fallback");
      const chipBox = chipsFor(mode);
      if (chipBox) chipBox.classList.remove("is-off");
      pushState(mode);
    } catch (error) {
      markFallback(mode, error);
    } finally {
      loading[mode] = null;
      wrap.classList.remove("is-loading");
      syncUi();
    }
  })();
  return loading[mode];
}

function applyQuality(controller) {
  controller?.setQuality?.(qualityState.profile);
}

function applyQualityToAll() {
  for (const name of modes) applyQuality(controllers[name]);
}

function discard(mode) {
  const controller = controllers[mode];
  if (controller) {
    controller.destroy?.();
    controllers[mode] = null;
  }
  const wrap = wraps[mode];
  if (wrap) {
    wrap.classList.remove("is-ready", "is-leaving", "leave-top", "enter-top");
  }
  wrap?.querySelector(".scene-chips")?.replaceChildren();
}

function applyMode(next) {
  if (!modes.includes(next) || next === state.mode) {
    syncUi();
    return;
  }
  const previous = state.mode;
  controllers[previous]?.setActive(false);
  // If a previous crossfade was still running, finish it immediately.
  if (leaving) {
    const stale = leaving;
    leaving = null;
    clearTimeout(leaveTimer);
    leaveTimer = 0;
    if (stale === "concept" && stale !== previous) discard("concept");
  }
  leaving = previous;
  clearTimeout(leaveTimer);
  leaveTimer = setTimeout(finishLeaving, reducedMotionQuery.matches ? 0 : 500);
  state.mode = next;
  syncUrl(next);
  if (announcer) {
    announcer.textContent =
      next === "concept"
        ? "Escena conceptual seleccionada. Funciones aún no implementadas en el prototipo; datos y placas simulados."
        : "Escena actual seleccionada. Funcionalidad implementada; animación y datos simulados.";
  }
  syncUi();
  if (!canRender) {
    markFallback(next);
    syncUi();
    return;
  }
  if (controllers[next]) {
    pushState(next);
    syncUi();
    return;
  }
  ensureController(next).then(() => {
    syncUi();
  });
}

function refreshActive() {
  for (const name of modes) {
    if (!controllers[name]) continue;
    controllers[name].setActive(modeIsActive(name));
  }
}

function boot() {
  canRender = !reducedMotionQuery.matches && !wantsSaveData() && hasWebGL();
  if (booted && !canRender) {
    for (const name of modes) discard(name);
  }
  booted = true;
  syncUi();
  if (!canRender) {
    markFallback(state.mode);
    syncUi();
    return;
  }
  for (const name of modes) {
    const wrap = wraps[name];
    if (wrap) wrap.classList.remove("is-fallback", "no-webgl");
  }
  ensureController(state.mode).then(() => {
    syncUi();
    if (controllers[state.mode]) pushState(state.mode);
    scheduleIdle(preloadConcept);
  });
}

/* ---------- Event wiring ---------- */
modeButtons.forEach((btn) => {
  btn.addEventListener("click", () => applyMode(btn.dataset.mode));
  if (btn.dataset.mode === "concept") {
    btn.addEventListener("pointerenter", preloadConcept);
    btn.addEventListener("focus", preloadConcept);
  }
});

window.addEventListener("popstate", () => {
  const requested =
    new URLSearchParams(window.location.search).get("scene") === "concept" ? "concept" : "actual";
  applyMode(requested);
});

if (stage) {
  stage.addEventListener("keydown", (event) => {
    if (event.target.closest("button, a, input, textarea, select")) return;
    const isSpace = event.key === " " || event.code === "Space";
    const isM = event.key.toLowerCase() === "m" || event.code === "KeyM";
    if (!isSpace && !isM) return;
    event.preventDefault();
    if (isM) {
      toggleSound();
      return;
    }
    const mode = state.mode;
    state.paused[mode] = !state.paused[mode];
    pushState(mode);
    syncUi();
  });
}

document.querySelectorAll("[data-scene-controls]").forEach((group) => {
  group.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-control]");
    if (!btn) return;
    const mode = group.dataset.controls;
    const key = btn.dataset.control;
    if (key === "pause") state.paused[mode] = !state.paused[mode];
    else if (key === "labels") state.labels[mode] = !state.labels[mode];
    else if (key === "boxes") state.boxes[mode] = !state.boxes[mode];
    else if (key === "gate") state.gate = !state.gate;
    else if (key === "camera") state.camera[mode] = (state.camera[mode] + 1) % CAMERA_COUNT;
    else if (key === "quality") qualityState.cycle();
    else if (key === "rain") state.rain = !state.rain;
    else if (key === "sound") {
      toggleSound();
      return;
    }
    if (key === "quality") {
      applyQualityToAll();
      syncUi();
      return;
    }
    pushState(mode);
    syncUi();
  });
});

if ("IntersectionObserver" in window) {
  new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        inView = entry.isIntersecting;
      });
      refreshActive();
    },
    { threshold: 0.02 },
  ).observe(stage || hero || document.body);
}

document.addEventListener("visibilitychange", () => {
  pageVisible = !document.hidden;
  refreshActive();
  ambientAudio.setSuspended(document.hidden);
});

function disable3D() {
  for (const name of modes) discard(name);
  canRender = false;
  markFallback(state.mode);
  syncUi();
  const wrap = wraps[state.mode];
  if (wrap) wrap.classList.remove("is-ready");
}

if (typeof reducedMotionQuery.addEventListener === "function") {
  reducedMotionQuery.addEventListener("change", () => {
    if (reducedMotionQuery.matches || wantsSaveData()) disable3D();
    else boot();
  });
}
if (typeof saveDataQuery.addEventListener === "function") {
  saveDataQuery.addEventListener("change", () => {
    if (wantsSaveData() || reducedMotionQuery.matches) disable3D();
    else boot();
  });
}

boot();
