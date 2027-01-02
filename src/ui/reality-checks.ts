// Pure calculations for Phase 1 reality checks, group round scoring, and applying measurements to a Scene.

import { LIMITS } from '../engine/index';
import type { Scene } from '../engine/types';

export interface SlipperyResult {
  grips: number[];
  medianGrip: number;
  minGrip: number;
  maxGrip: number;
}

export function computeSlipperyGrip(heightCm: number, distancesCm: number[]): SlipperyResult | null {
  const h = Number(heightCm);
  if (!Number.isFinite(h) || h <= 0) return null;

  const grips = distancesCm
    .map(Number)
    .filter((d) => Number.isFinite(d) && d > 0)
    .map((d) => h / d)
    .sort((a, b) => a - b);

  if (grips.length === 0) return null;
  const mid = Math.floor(grips.length / 2);
  const medianRaw = grips.length % 2 === 1 ? grips[mid] : (grips[mid - 1] + grips[mid]) / 2;
  const medianGrip = Math.max(0.05, Math.min(1.5, Number(medianRaw.toFixed(3))));
  return { grips, medianGrip, minGrip: grips[0], maxGrip: grips[grips.length - 1] };
}

export function applyMeasuredSurface(scene: Scene, grip: number): Scene {
  const next = structuredClone(scene);
  const clamped = Math.max(LIMITS.grip.min, Math.min(LIMITS.grip.max, Number(grip)));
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

export function clearMeasuredSurface(scene: Scene): Scene {
  const next = structuredClone(scene);
  next.place.surfaces = next.place.surfaces.filter((s) => s.kind !== 'measured');
  return next;
}

export function computeFitCheck(robotWidthM: number, openingCm: number): { fits: boolean; marginCm: number } | null {
  const gapCm = Number(openingCm);
  const robotCm = Number(robotWidthM) * 100;
  if (!Number.isFinite(gapCm) || gapCm <= 0 || !Number.isFinite(robotCm)) return null;
  const marginCm = gapCm - robotCm;
  return { fits: marginCm > 0, marginCm };
}

export function applyMeasuredGap(scene: Scene, openingCm: number): Scene {
  const gapM = Math.max(0.2, Math.min(scene.place.w - 0.4, Number(openingCm) / 100));
  if (!Number.isFinite(gapM)) return structuredClone(scene);
  const next = structuredClone(scene);
  const boxes = next.place.boxes;

  if (boxes.length >= 2) {
    const sorted = [...boxes].sort((a, b) => a.y - b.y);
    const lower = sorted[0];
    const upper = sorted[1];
    // The opening is measured between square edges.
    delete lower.angle;
    delete upper.angle;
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

export function applyMeasuredLoad(scene: Scene, opts: { massKg: number; heightCm: number; baseCm: number }): Scene {
  const next = structuredClone(scene);
  const existing = next.robot.load || { mass: 2, length: 0.25, width: 0.25, height: 0.25, base: 0, forward: 0 };
  const clamp = (v: number, r: { min: number; max: number }) => Math.max(r.min, Math.min(r.max, v));
  next.robot.load = {
    ...existing,
    mass: clamp(Number(opts.massKg) || existing.mass, LIMITS.load.mass),
    height: clamp((Number(opts.heightCm) || 25) / 100, LIMITS.load.height),
    base: clamp((Number(opts.baseCm) || 0) / 100, LIMITS.load.base),
  };
  return next;
}

export function rankGroupGuesses<T extends { x: number; y: number }>(
  guesses: T[],
  stopPos: { x: number; y: number },
): Array<T & { errorM: number; isClosest: boolean }> {
  if (!guesses.length) return [];
  const ranked = guesses
    .filter((g) => Number.isFinite(g.x) && Number.isFinite(g.y))
    .map((g) => ({ ...g, errorM: Math.hypot(g.x - stopPos.x, g.y - stopPos.y) }));
  if (!ranked.length) return [];
  const best = Math.min(...ranked.map((r) => r.errorM));
  return ranked.map((r) => ({ ...r, isClosest: Math.abs(r.errorM - best) < 1e-6 }));
}
