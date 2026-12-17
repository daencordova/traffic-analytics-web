/* 2D detection overlay faithful to the ops-demo preset of traffic-analytics:
   speed-coloured corner ticks, ground anchor ring and fading trails. Drawn on
   a DPR-aware canvas between WebGL and the HTML label chips. */

import * as THREE from "./assets/vendor/three/three.module.min.js";
import { speedCss, speedRgb } from "./scene-theme.js";

const TRAIL_MAX = 15;

export function createTrackingOverlay({ canvas, sceneEl, camera }) {
  const ctx = canvas.getContext("2d");
  let width = 1;
  let height = 1;
  let dpr = 1;
  const trails = new WeakMap();
  const tmp = new THREE.Vector3();

  function resize() {
    const rect = sceneEl.getBoundingClientRect();
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (w === width && h === height && canvas.width === Math.round(w * dpr)) return;
    width = Math.max(1, w);
    height = Math.max(1, h);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  let observer = null;
  if ("ResizeObserver" in window) {
    observer = new ResizeObserver(resize);
    observer.observe(sceneEl);
  } else {
    window.addEventListener("resize", resize);
  }
  resize();

  function projectLocal(object, x, y, z) {
    tmp.set(x, y, z);
    object.localToWorld(tmp);
    tmp.project(camera);
    if (tmp.z < -1 || tmp.z > 1) return null;
    return { x: (tmp.x * 0.5 + 0.5) * width, y: (-tmp.y * 0.5 + 0.5) * height };
  }

  function drawCornerTicks(x1, y1, x2, y2, color, tickMax = 6) {
    const bw = x2 - x1;
    const bh = y2 - y1;
    const tick = Math.max(2, Math.min(tickMax, bw / 2, bh / 2));
    const segs = [
      [x1, y1, x1 + tick, y1],
      [x1, y1, x1, y1 + tick],
      [x2, y1, x2 - tick, y1],
      [x2, y1, x2, y1 + tick],
      [x1, y2, x1 + tick, y2],
      [x1, y2, x1, y2 - tick],
      [x2, y2, x2 - tick, y2],
      [x2, y2, x2, y2 - tick],
    ];
    ctx.lineCap = "square";
    ctx.strokeStyle = "rgba(0,0,0,0.78)";
    ctx.lineWidth = 4;
    for (const [ax, ay, bx, by] of segs) {
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    for (const [ax, ay, bx, by] of segs) {
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
  }

  function drawAnchor(x, y, color) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.58)";
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(0,0,0,0.86)";
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawTrail(vehicle, anchor, speedKmh, alphaScale = 1) {
    let trail = trails.get(vehicle);
    if (!trail) {
      trail = [];
      trails.set(vehicle, trail);
    }
    const last = trail[trail.length - 1];
    if (last) {
      const jump = Math.hypot(last.x - anchor.x, last.y - anchor.y);
      if (jump > 140) trail.length = 0;
      else if (jump > 0.6) {
        trail.push({ x: anchor.x, y: anchor.y });
        if (trail.length > TRAIL_MAX) trail.shift();
      }
    } else {
      trail.push({ x: anchor.x, y: anchor.y });
    }
    if (trail.length < 2) return;
    ctx.lineCap = "round";
    for (let i = 1; i < trail.length; i++) {
      const fade = i / trail.length;
      const [r, g, b] = speedRgb(speedKmh);
      ctx.strokeStyle = `rgba(${r},${g},${b},${(0.1 + fade * 0.55) * alphaScale})`;
      ctx.lineWidth = 1 + fade * 1.6;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
  }

  function draw({ vehicles = [], showBoxes = true, mobile = false }) {
    resize();
    ctx.clearRect(0, 0, width, height);
    if (!showBoxes) return;

    for (const entry of vehicles) {
      const { object, width: vw, length: vl, top, speedKmh, hidden } = entry;
      if (hidden || !object) {
        trails.delete(entry.vehicle || object);
        continue;
      }
      const anchor = projectLocal(object, 0, 0.03, 0);
      if (!anchor || anchor.x < -40 || anchor.x > width + 40 || anchor.y < -40 || anchor.y > height + 40) {
        trails.delete(entry.vehicle || object);
        continue;
      }
      const color = speedCss(speedKmh);
      const pts = [];
      for (const sx of [-vw / 2, vw / 2]) {
        for (const sy of [0.15, top]) {
          for (const sz of [-vl / 2, vl / 2]) {
            const p = projectLocal(object, sx, sy, sz);
            if (p) pts.push(p);
          }
        }
      }
      if (pts.length >= 4 && anchor.y > 0) {
        let x1 = Infinity;
        let y1 = Infinity;
        let x2 = -Infinity;
        let y2 = -Infinity;
        for (const p of pts) {
          if (p.x < x1) x1 = p.x;
          if (p.y < y1) y1 = p.y;
          if (p.x > x2) x2 = p.x;
          if (p.y > y2) y2 = p.y;
        }
        const bw = x2 - x1;
        const bh = y2 - y1;
        const minSize = mobile ? 14 : 20;
        if (bw > minSize * 0.55 && bh > minSize * 0.55 && bw < width * 0.8 && bh < height * 0.85) {
          drawTrail(entry.vehicle || object, anchor, speedKmh);
          drawCornerTicks(x1, y1, x2, y2, color, mobile ? 5 : 6);
        }
      }
      drawAnchor(anchor.x, anchor.y, color);
    }
  }

  function destroy() {
    if (observer) observer.disconnect();
    else window.removeEventListener("resize", resize);
  }

  return { draw, destroy };
}
