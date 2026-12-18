/* Shared graphics-quality state for the landing scenes.
   - "auto": adaptive pixel ratio and width-gated post-processing (current
     default behaviour).
   - "alta": higher pixel-ratio ceiling and post-fx whenever the viewport is
     wide enough, including a medium tier for tablets.
   - "rendimiento": conservative pixel ratio and no post-processing.
   Persisted in localStorage; read by scene.js and both scene controllers. */

export const QUALITY_PROFILES = ["auto", "alta", "rendimiento"];

const STORAGE_KEY = "ta-quality";

export const qualityState = {
  profile: "auto",
  load() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (QUALITY_PROFILES.includes(stored)) this.profile = stored;
    } catch {
      /* storage unavailable */
    }
  },
  save() {
    try {
      localStorage.setItem(STORAGE_KEY, this.profile);
    } catch {
      /* storage unavailable */
    }
  },
  cycle() {
    const idx = QUALITY_PROFILES.indexOf(this.profile);
    this.profile = QUALITY_PROFILES[(idx + 1) % QUALITY_PROFILES.length];
    this.save();
    return this.profile;
  },
};

export const QUALITY_LABELS = {
  auto: "Auto",
  alta: "Calidad",
  rendimiento: "Rendimiento",
};

export function qualityPixelRatioCap(profile, width) {
  const dpr = window.devicePixelRatio || 1;
  if (profile === "rendimiento") return Math.min(dpr, width < 700 ? 1.0 : 1.1);
  if (profile === "alta") return Math.min(dpr, width < 700 ? 1.5 : 2.0);
  return Math.min(dpr, width < 700 ? 1.3 : 1.7);
}

/* "high" | "medium" | "off" for createPostFX.setProfile(). */
export function postfxProfileFor(profile, width) {
  if (profile === "rendimiento") return "off";
  if (profile === "alta") return width >= 640 ? (width < 1024 ? "medium" : "high") : "off";
  return width >= 1024 ? "high" : width >= 768 ? "medium" : "off";
}
