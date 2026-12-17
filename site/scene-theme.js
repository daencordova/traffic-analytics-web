/* Core visual language shared with the traffic-analytics annotated-video
   renderer (viz/style.py, ops-demo preset). Keep these values in sync. */

export const CLASS_COLORS = {
  car: 0x0072b2, // (0, 114, 178)
  moto: 0xcc79a7, // (204, 121, 167)
  bus: 0x009e73, // (0, 158, 115)
  truck: 0xd55e00, // (213, 94, 0)
};

export const CLASS_INITIALS = { car: "C", moto: "M", bus: "B", truck: "T" };

export const STATUS_COLORS = {
  ok: 0xcdd2d8,
  cross: 0x00c878,
  stop: 0xffb928,
  wrong: 0xe63c3c,
};

export const STATUS_CSS = {
  ok: "#cdd2d8",
  cross: "#00c878",
  stop: "#ffb928",
  wrong: "#e63c3c",
};

/* SPEED_COLOR_STOPS from viz/style.py: 0, 30, 60, 90, 120 km/h. */
const SPEED_STOPS = [
  [0, [0, 114, 178]],
  [30, [0, 180, 220]],
  [60, [0, 158, 115]],
  [90, [230, 160, 0]],
  [120, [213, 60, 0]],
];

export function speedRgb(kmh) {
  const v = Math.max(0, Math.min(120, Number.isFinite(kmh) ? kmh : 0));
  for (let i = 0; i < SPEED_STOPS.length - 1; i++) {
    const [a, ca] = SPEED_STOPS[i];
    const [b, cb] = SPEED_STOPS[i + 1];
    if (v <= b) {
      const t = b === a ? 0 : (v - a) / (b - a);
      return [
        Math.round(ca[0] + (cb[0] - ca[0]) * t),
        Math.round(ca[1] + (cb[1] - ca[1]) * t),
        Math.round(ca[2] + (cb[2] - ca[2]) * t),
      ];
    }
  }
  return SPEED_STOPS[SPEED_STOPS.length - 1][1];
}

export function speedCss(kmh, alpha = 1) {
  const [r, g, b] = speedRgb(kmh);
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}

/* Core HUD helpers. */
export function formatHudCount(value, width = 0) {
  const n = Math.max(0, Math.round(value));
  if (width === 5 && n > 99999) {
    return n >= 1_000_000
      ? `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`
      : `${Math.round(n / 1000)}k`;
  }
  const s = String(n);
  return width ? s.padStart(width, " ") : s;
}

export function compactHudCount(value) {
  const n = Math.max(0, Math.round(value));
  if (n > 99999) {
    return n >= 1_000_000
      ? `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`
      : `${Math.round(n / 1000)}k`;
  }
  return String(n);
}

export function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}
