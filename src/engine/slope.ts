// A sloped floor. The run is worked out with the floor level and gravity tilted, which is exact
// for a straight slope: positions stay floor positions, and only the forces change.

import { cos, sin } from './math';
import type { Place } from './types';

export interface Gravity {
  /** Pull along the floor, towards downhill, in the room's x and y (m/s²). */
  x: number; y: number;
  /** Pull into the floor (m/s²). */
  into: number;
}

export function gravityOn(place: Place): Gravity {
  const { slope, gravity } = place;
  // A level floor keeps its exact numbers, so older runs do not change.
  if (!slope) return { x: 0, y: 0, into: gravity };
  const angle = (slope.deg * 3.141592653589793) / 180;
  const along = gravity * sin(angle);
  return { x: along * cos(slope.dir), y: along * sin(slope.dir), into: gravity * cos(angle) };
}
