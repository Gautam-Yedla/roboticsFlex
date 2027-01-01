// Shapes seen from above. A box is { x, y, w, h } with x, y at its lower-left corner.

import { length } from './math.js';

/** Corners of a robot rectangle, given the robot's position and heading. */
export function corners(rect, pose) {
  const { front, back, half } = rect;
  return [[front, half], [front, -half], [back, -half], [back, half]].map(([f, s]) => [
    pose.x + f * pose.cos - s * pose.sin,
    pose.y + f * pose.sin + s * pose.cos,
  ]);
}

const boxCorners = (b) => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];

function separatedAlong(ax, ay, p, q) {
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

export function overlaps(points, pose, box) {
  const other = boxCorners(box);
  return !(
    separatedAlong(1, 0, points, other) ||
    separatedAlong(0, 1, points, other) ||
    separatedAlong(pose.cos, pose.sin, points, other) ||
    separatedAlong(-pose.sin, pose.cos, points, other)
  );
}

/** What the robot touches: { type: 'wall' }, { type: 'box', index } or null. */
export function findHit(robot, pose, place) {
  for (const rect of robot.rects) {
    const points = corners(rect, pose);
    if (points.some(([x, y]) => x < 0 || y < 0 || x > place.w || y > place.h)) return { type: 'wall', index: null, rect };
    const index = place.boxes.findIndex((box) => overlaps(points, pose, box));
    if (index >= 0) return { type: 'box', index, rect };
  }
  return null;
}

/** Distance from a point, along a direction, to the first box or wall. */
export function castRay(x, y, dx, dy, place) {
  let best = Infinity;
  if (dx > 0) best = Math.min(best, (place.w - x) / dx);
  if (dx < 0) best = Math.min(best, -x / dx);
  if (dy > 0) best = Math.min(best, (place.h - y) / dy);
  if (dy < 0) best = Math.min(best, -y / dy);
  for (const box of place.boxes) {
    let near = 0;
    let far = best;
    for (const [start, step, low, high] of [[x, dx, box.x, box.x + box.w], [y, dy, box.y, box.y + box.h]]) {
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

function pointToSegment([px, py], [ax, ay], [bx, by]) {
  const ex = bx - ax;
  const ey = by - ay;
  const size = ex * ex + ey * ey;
  const t = size === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * ex + (py - ay) * ey) / size));
  return length(px - ax - t * ex, py - ay - t * ey);
}

/** Smallest space between the robot and anything else. Assumes they do not overlap. */
export function clearance(robot, pose, place) {
  let best = Infinity;
  for (const rect of robot.rects) {
    const mine = corners(rect, pose);
    for (const [x, y] of mine) best = Math.min(best, x, y, place.w - x, place.h - y);
    for (const box of place.boxes) {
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
