// Shapes seen from above. A box is { x, y, w, h } with x, y at its lower-left corner.

import { cos, length, sin } from './math';
import type { Box, Hit, Place, Pose, Rect, RobotInfo } from './types';

type Point = [number, number];

/** Corners of a robot rectangle, given the robot's position and heading. */
export function corners(rect: Rect, pose: Pose): Point[] {
  const { front, back, half } = rect;
  return [[front, half], [front, -half], [back, -half], [back, half]].map(([f, s]) => [
    pose.x + f * pose.cos - s * pose.sin,
    pose.y + f * pose.sin + s * pose.cos,
  ]);
}

export function boxCorners(b: Box): Point[] {
  // A box that is not turned keeps its exact corners, so older runs do not change.
  if (!b.angle) return [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const c = cos(b.angle);
  const s = sin(b.angle);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
    const dx = (i * b.w) / 2;
    const dy = (j * b.h) / 2;
    return [cx + dx * c - dy * s, cy + dx * s + dy * c];
  });
}

/** Half the width and height of the space a box takes up, measured along the room's walls. */
export function halfExtent(b: Box): { x: number; y: number } {
  if (!b.angle) return { x: b.w / 2, y: b.h / 2 };
  const c = Math.abs(cos(b.angle));
  const s = Math.abs(sin(b.angle));
  return { x: (b.w * c + b.h * s) / 2, y: (b.w * s + b.h * c) / 2 };
}

/** A point seen by the box as if the box were not turned. */
function unturned(b: Box, x: number, y: number): Point {
  if (!b.angle) return [x, y];
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const c = cos(b.angle);
  const s = sin(b.angle);
  return [cx + (x - cx) * c + (y - cy) * s, cy - (x - cx) * s + (y - cy) * c];
}

export function contains(b: Box, x: number, y: number): boolean {
  const [px, py] = unturned(b, x, y);
  return px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
}

function separatedAlong(ax: number, ay: number, p: Point[], q: Point[]): boolean {
  let pMin = Infinity, pMax = -Infinity, qMin = Infinity, qMax = -Infinity;
  for (const [x, y] of p) {
    const d = x * ax + y * ay;
    pMin = Math.min(pMin, d);
    pMax = Math.max(pMax, d);
  }
  for (const [x, y] of q) {
    const d = x * ax + y * ay;
    qMin = Math.min(qMin, d);
    qMax = Math.max(qMax, d);
  }
  return pMax < qMin || qMax < pMin;
}

export function overlaps(points: Point[], pose: Pose, box: Box): boolean {
  const other = boxCorners(box);
  const c = box.angle ? cos(box.angle) : 1;
  const s = box.angle ? sin(box.angle) : 0;
  return !(
    separatedAlong(c, s, points, other) ||
    separatedAlong(-s, c, points, other) ||
    separatedAlong(pose.cos, pose.sin, points, other) ||
    separatedAlong(-pose.sin, pose.cos, points, other)
  );
}

/** What the robot touches: { type: 'wall' }, { type: 'box', index } or null. */
export function findHit(robot: RobotInfo, pose: Pose, place: Place): Hit | null {
  for (const rect of robot.rects) {
    const points = corners(rect, pose);
    if (points.some(([x, y]) => x < 0 || y < 0 || x > place.w || y > place.h)) return { type: 'wall', index: null, rect };
    const index = place.boxes.findIndex((box) => overlaps(points, pose, box));
    if (index >= 0) return { type: 'box', index, rect };
  }
  return null;
}

/** Distance from a point, along a direction, to the first box or wall. */
export function castRay(x: number, y: number, dx: number, dy: number, place: Place): number {
  let best = Infinity;
  if (dx > 0) best = Math.min(best, (place.w - x) / dx);
  if (dx < 0) best = Math.min(best, -x / dx);
  if (dy > 0) best = Math.min(best, (place.h - y) / dy);
  if (dy < 0) best = Math.min(best, -y / dy);
  for (const box of place.boxes) {
    let near = 0;
    let far = best;
    // A turned box is the same as a square one looked at from a turned ray.
    const [ox, oy] = unturned(box, x, y);
    const c = box.angle ? cos(box.angle) : 1;
    const s = box.angle ? sin(box.angle) : 0;
    const rx = box.angle ? dx * c + dy * s : dx;
    const ry = box.angle ? dy * c - dx * s : dy;
    for (const [start, step, low, high] of [[ox, rx, box.x, box.x + box.w], [oy, ry, box.y, box.y + box.h]]) {
      if (step === 0) {
        if (start < low || start > high) far = -1;
        continue;
      }
      const a = (low - start) / step;
      const b = (high - start) / step;
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
    }
    if (near <= far) best = Math.min(best, near);
  }
  return Math.max(0, best);
}

function pointToSegment([px, py]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const ex = bx - ax;
  const ey = by - ay;
  const size = ex * ex + ey * ey;
  const t = size === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * ex + (py - ay) * ey) / size));
  return length(px - ax - t * ex, py - ay - t * ey);
}

/** Smallest space between the robot and anything else. Assumes they do not overlap. */
export function clearance(robot: RobotInfo, pose: Pose, place: Place): number {
  let best = Infinity;
  for (const rect of robot.rects) {
    const mine = corners(rect, pose);
    for (const [x, y] of mine) best = Math.min(best, x, y, place.w - x, place.h - y);
    const middle = (rect.front + rect.back) / 2;
    const cx = pose.x + middle * pose.cos;
    const cy = pose.y + middle * pose.sin;
    const reach = length((rect.front - rect.back) / 2, rect.half);
    for (const box of place.boxes) {
      // A box that is certainly further away than the best so far needs no exact check.
      const half = halfExtent(box);
      const gapX = box.angle ? Math.max(Math.abs(cx - box.x - box.w / 2) - half.x, 0) : Math.max(box.x - cx, 0, cx - box.x - box.w);
      const gapY = box.angle ? Math.max(Math.abs(cy - box.y - box.h / 2) - half.y, 0) : Math.max(box.y - cy, 0, cy - box.y - box.h);
      if (length(gapX, gapY) - reach > best) continue;
      const theirs = boxCorners(box);
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          best = Math.min(
            best,
            pointToSegment(mine[i], theirs[j], theirs[(j + 1) % 4]),
            pointToSegment(theirs[i], mine[j], mine[(j + 1) % 4]),
          );
        }
      }
    }
  }
  return Math.max(0, best);
}
