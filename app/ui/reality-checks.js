// Pure calculations for Phase 1 reality checks, group round scoring, and applying measurements to a scene.

import { LIMITS } from '../engine/index.js';

/** Compute friction grip = height / distance across up to 3 trials, returning the median. */
export function computeSlipperyGrip(heightCm, distancesCm) {
  const h = Number(heightCm);
  if (!Number.isFinite(h) || h <= 0) return null;

  const grips = (distancesCm || [])
    .map(Number)
    .filter((d) => Number.isFinite(d) && d > 0)
    .map((d) => h / d)
    .sort((a, b) => a - b);

  if (grips.length === 0) return null;
  const mid = Math.floor(grips.length / 2);
  const medianRaw = grips.length % 2 === 1 ? grips[mid] : (grips[mid - 1] + grips[mid]) / 2;
  const medianGrip = Math.max(0.05, Math.min(1.5, Number(medianRaw.toFixed(3))));
  return {
    grips,
    medianGrip,
    minGrip: grips[0],
    maxGrip: grips[grips.length - 1],
  };
}

/** Return a cloned scene with a "measured" surface patch applied in the active approach zone. */
export function applyMeasuredSurface(scene, grip) {
  const next = structuredClone(scene);
  const clamped = Math.max(0.05, Math.min(1.5, Number(grip)));
  const cleaned = next.place.surfaces.filter((s) => s.kind !== 'measured');

  let patch;
  if (cleaned.length > 0) {
    const base = cleaned[cleaned.length - 1];
    patch = { x: base.x, y: base.y, w: base.w, h: base.h, kind: 'measured', grip: clamped };
  } else {
    const { goal, w, h } = next.place;
    const pw = Math.min(1.5, w * 0.35);
    const ph = Math.min(2.0, h * 0.6);
    const px = Math.max(0, Math.min(w - pw, goal.x - pw * 0.65));
    const py = Math.max(0, Math.min(h - ph, goal.y - ph / 2));
    patch = {
      x: Number(px.toFixed(2)),
      y: Number(py.toFixed(2)),
      w: Number(pw.toFixed(2)),
      h: Number(ph.toFixed(2)),
      kind: 'measured',
      grip: clamped,
    };
  }

  next.place.surfaces = [...cleaned, patch];
  return next;
}

/** Remove any measured surface patch from a cloned scene. */
export function clearMeasuredSurface(scene) {
  const next = structuredClone(scene);
  next.place.surfaces = next.place.surfaces.filter((s) => s.kind !== 'measured');
  return next;
}

/** Compare robot + load width (m) against a measured opening (cm). */
export function computeFitCheck(robotWidthM, openingCm) {
  const gapCm = Number(openingCm);
  const robotCm = Number(robotWidthM) * 100;
  if (!Number.isFinite(gapCm) || gapCm <= 0 || !Number.isFinite(robotCm)) return null;
  const marginCm = gapCm - robotCm;
  return { fits: marginCm > 0, marginCm };
}

/** Apply a measured opening width (cm) to the place's gap (two opposing boxes or doorway). */
export function applyMeasuredGap(scene, openingCm) {
  const gapM = Math.max(0.2, Math.min(scene.place.w - 0.4, Number(openingCm) / 100));
  if (!Number.isFinite(gapM)) return structuredClone(scene);
  const next = structuredClone(scene);
  const boxes = next.place.boxes;

  if (boxes.length >= 2) {
    const sorted = [...boxes].sort((a, b) => a.y - b.y);
    const lower = sorted[0];
    const upper = sorted[1];
    const midY = (lower.y + lower.h + upper.y) / 2;
    const clampedGap = Math.min(next.place.h - 0.2, gapM);
    lower.h = Number(Math.max(0.1, midY - clampedGap / 2 - lower.y).toFixed(2));
    const newUpperY = Number(Math.min(next.place.h - 0.1, midY + clampedGap / 2).toFixed(2));
    const upperTop = upper.y + upper.h;
    upper.y = newUpperY;
    upper.h = Number(Math.max(0.1, upperTop - newUpperY).toFixed(2));
  } else {
    const midY = next.place.goal.y;
    const gx = Math.max(0.5, Math.min(next.place.w - 1.2, (next.place.start.x + next.place.goal.x) / 2));
    const halfGap = gapM / 2;
    const lowH = Math.max(0.1, Number((midY - halfGap).toFixed(2)));
    const upY = Math.min(next.place.h - 0.1, Number((midY + halfGap).toFixed(2)));
    next.place.boxes = [
      { x: Number(gx.toFixed(2)), y: 0, w: 0.4, h: lowH, kind: 'door' },
      { x: Number(gx.toFixed(2)), y: upY, w: 0.4, h: Number(Math.max(0.1, next.place.h - upY).toFixed(2)), kind: 'door' },
    ];
  }
  return next;
}

/** Apply a measured load's mass (kg), height (cm), and base height above deck (cm) to the robot. */
export function applyMeasuredLoad(scene, { massKg, heightCm, baseCm }) {
  const next = structuredClone(scene);
  const existing = next.robot.load || { mass: 2, length: 0.25, width: 0.25, height: 0.25, base: 0, forward: 0 };
  const clamp = (v, r) => Math.max(r.min, Math.min(r.max, v));
  next.robot.load = {
    ...existing,
    mass: clamp(Number(massKg) || existing.mass, LIMITS.load.mass),
    height: clamp((Number(heightCm) || 25) / 100, LIMITS.load.height),
    base: clamp((Number(baseCm) || 0) / 100, LIMITS.load.base),
  };
  return next;
}

/** Rank group-round guesses by Euclidean distance to the true stop position. */
export function rankGroupGuesses(guesses, stopPos) {
  if (!guesses || guesses.length === 0 || !stopPos) return [];
  const ranked = guesses
    .filter((g) => Number.isFinite(g.x) && Number.isFinite(g.y))
    .map((g) => {
      const dx = g.x - stopPos.x;
      const dy = g.y - stopPos.y;
      return { ...g, errorM: Math.hypot(dx, dy) };
    });
  if (ranked.length === 0) return [];
  const best = Math.min(...ranked.map((r) => r.errorM));
  return ranked.map((r) => ({ ...r, isClosest: Math.abs(r.errorM - best) < 1e-6 }));
}
