// Portable maths. Browsers may differ slightly in Math.sin, Math.atan2 and similar,
// so the engine uses only + - * /, Math.sqrt, Math.floor, Math.abs, Math.min and Math.max.

export const PI = 3.141592653589793;
const TWO_PI = 2 * PI;
const HALF_PI = PI / 2;

/** Brings an angle into the range -PI to PI. */
export function wrapAngle(a: number): number {
  return a - TWO_PI * Math.floor(a / TWO_PI + 0.5);
}

export function sin(angle: number): number {
  let x = wrapAngle(angle);
  if (x > HALF_PI) x = PI - x;
  else if (x < -HALF_PI) x = -PI - x;
  const x2 = x * x;
  let term = x;
  let sum = x;
  for (let n = 2; n <= 22; n += 2) {
    term = (-term * x2) / (n * (n + 1));
    sum += term;
  }
  return sum;
}

export function cos(angle: number): number {
  return sin(angle + HALF_PI);
}

function atan(x: number): number {
  // Halving the angle twice keeps the series argument below 0.2.
  let y = x / (1 + Math.sqrt(1 + x * x));
  y = y / (1 + Math.sqrt(1 + y * y));
  const y2 = y * y;
  let power = y;
  let sum = y;
  for (let n = 3; n <= 23; n += 2) {
    power = -power * y2;
    sum += power / n;
  }
  return 4 * sum;
}

export function atan2(y: number, x: number): number {
  if (x === 0 && y === 0) return 0;
  if (Math.abs(y) > Math.abs(x)) return (y > 0 ? HALF_PI : -HALF_PI) - atan(x / y);
  if (x > 0) return atan(y / x);
  return y >= 0 ? atan(y / x) + PI : atan(y / x) - PI;
}

export function length(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

export function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}
