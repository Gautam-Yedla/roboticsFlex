// Ramps and platforms. The run is worked out on the room's floor plan; height is read from here.
// A robot on a ramp feels part of gravity pulling it down the ramp, as on a sloped floor.

import { atan2, cos, length, sin } from './math';
import { gravityOn } from './slope';
import type { Gravity } from './slope';
import type { Place, Terrain } from './types';

/** A step in height greater than this is an edge, not part of a slope (m). */
export const EDGE = 0.03;

const covers = (p: Terrain, x: number, y: number) => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;

/** For a ramp: the length it climbs over, and how far up (0 to 1) a point is. */
function along(p: Terrain, x: number, y: number) {
  const c = cos(p.dir ?? 0);
  const s = sin(p.dir ?? 0);
  const run = Math.abs(c) > 0.5 ? p.w : p.h;
  const t = ((x - p.x - p.w / 2) * c + (y - p.y - p.h / 2) * s) / run + 0.5;
  return { run, t: Math.max(0, Math.min(1, t)), c, s };
}

const heightOf = (p: Terrain, x: number, y: number) => (p.kind === 'ramp' ? p.rise * along(p, x, y).t : p.rise);

export function heightAt(place: Place, x: number, y: number): number {
  let height = 0;
  for (const p of place.terrain ?? []) {
    if (covers(p, x, y)) height = Math.max(height, heightOf(p, x, y));
  }
  return height;
}

export const rampDegrees = (p: Terrain) => (atan2(p.rise, along(p, p.x, p.y).run) * 180) / 3.141592653589793;

/** Gravity as felt at a point: the room's, unless the point is on a ramp. */
export function gravityAt(place: Place, x: number, y: number): Gravity & { rampDeg: number } {
  const ramp = (place.terrain ?? []).find((p) => p.kind === 'ramp' && covers(p, x, y) && heightOf(p, x, y) >= heightAt(place, x, y));
  if (!ramp) return { ...gravityOn(place), rampDeg: 0 };
  const { run, c, s } = along(ramp, x, y);
  const size = length(run, ramp.rise);
  const pull = (place.gravity * ramp.rise) / size;
  // Downhill is the opposite of the way the ramp climbs.
  return { x: -pull * c, y: -pull * s, into: (place.gravity * run) / size, rampDeg: rampDegrees(ramp) };
}
