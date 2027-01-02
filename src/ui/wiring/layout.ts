// Lays out the circuit diagram so that no wire runs through a part.
// Parts stand in three columns with a gap between them. A wire leaves its pin into the gap beside it
// and goes up or down in a lane of its own. A wire from one gap to the other goes over the top.
// Pins of the middle column sit half a row away from the others, so two wires never share a level line.

import type { Wire } from '../../engine/types';
import { partOf } from './helpers';

const ROW = 20;
const LANE = 7;
const HEAD = 26;
const SIDE_W = 130;
const MID_W = 150;
const EDGE = 12;
const GAP_MIN = 60;

const LEFT = ['battery', 'sensor', 'servo', 'line'];
const RIGHT = ['driver', 'motorLeft', 'motorRight'];
/** Chip pins that face the motor driver. The others face the left column. */
const CHIP_RIGHT = ['chip.p1', 'chip.p2', 'chip.p3', 'chip.p4'];

export interface Box { key: string; x: number; y: number; w: number; h: number }
export interface Point { x: number; y: number }
export interface SchematicPin extends Point { name: string; side: 'left' | 'right'; gap: 0 | 1 }
export interface Layout { width: number; height: number; boxes: Box[]; pins: Record<string, SchematicPin>; paths: (Point[] | null)[] }

/** `shift` moves a wire's lane sideways, as the user dragged it. */
export function layoutSchematic(pinNames: string[], wires: Wire[], shift: (wire: Wire) => number = () => 0): Layout {
  const gapOf = (pin: string): 0 | 1 => (LEFT.includes(partOf(pin)) || (partOf(pin) === 'chip' && !CHIP_RIGHT.includes(pin)) ? 0 : 1);
  const known = wires.map((w) => w.every((pin) => pinNames.includes(pin)));

  // How many lanes each gap needs, and how many wires cross over the top.
  const used = [0, 0];
  let over = 0;
  wires.forEach(([a, b], i) => {
    if (!known[i]) return;
    const ends = [gapOf(a), gapOf(b)];
    used[ends[0]] += 1;
    if (ends[0] !== ends[1]) { used[ends[1]] += 1; over += 1; }
  });
  const gaps = used.map((n) => Math.max(GAP_MIN, (n + 1) * LANE));
  const leftX = EDGE;
  const midX = leftX + SIDE_W + gaps[0];
  const rightX = midX + MID_W + gaps[1];
  const top = EDGE + over * LANE + (over > 0 ? LANE : 0);

  const boxes: Box[] = [];
  const pins: Record<string, SchematicPin> = {};
  const add = (name: string, x: number, y: number, side: 'left' | 'right') => { pins[name] = { name, x, y, side, gap: gapOf(name) }; };
  const ownPins = (key: string) => pinNames.filter((name) => partOf(name) === key);

  const column = (keys: string[], x: number, side: 'left' | 'right') => {
    let y = top;
    for (const key of keys) {
      const own = ownPins(key);
      if (own.length === 0) continue;
      // Kept to whole rows with the space below, so the next box stays half a row from the chip's pins.
      const h = HEAD + own.length * ROW + 14;
      boxes.push({ key, x, y, w: SIDE_W, h });
      // A left column pin is on the box's right edge, and the other way round.
      own.forEach((name, i) => add(name, side === 'right' ? x + SIDE_W : x, y + HEAD + i * ROW + ROW / 2, side));
      y += h + ROW;
    }
    return y;
  };
  const leftEnd = column(LEFT, leftX, 'right');
  const rightEnd = column(RIGHT, rightX, 'left');

  const chip = ownPins('chip');
  const chipSides = [chip.filter((p) => !CHIP_RIGHT.includes(p)), chip.filter((p) => CHIP_RIGHT.includes(p))];
  const chipH = HEAD + Math.max(chipSides[0].length, chipSides[1].length) * ROW + ROW;
  boxes.push({ key: 'chip', x: midX, y: top, w: MID_W, h: chipH });
  chipSides[0].forEach((name, i) => add(name, midX, top + HEAD + i * ROW + ROW, 'left'));
  chipSides[1].forEach((name, i) => add(name, midX + MID_W, top + HEAD + i * ROW + ROW, 'right'));

  const next = [0, 0];
  const gapStart = [leftX + SIDE_W, midX + MID_W];
  const lane = (gap: 0 | 1, moved: number) => {
    next[gap] += 1;
    const x = gapStart[gap] + next[gap] * LANE + moved;
    return Math.min(gapStart[gap] + gaps[gap] - 2, Math.max(gapStart[gap] + 2, x));
  };
  let bus = 0;
  const paths = wires.map((wire, i) => {
    if (!known[i]) return null;
    const [a, b] = wire.map((name) => pins[name]);
    const moved = shift(wire);
    const xa = lane(a.gap, moved);
    if (a.gap === b.gap) return [a, { x: xa, y: a.y }, { x: xa, y: b.y }, b];
    const xb = lane(b.gap, moved);
    bus += 1;
    const y = EDGE + (bus - 1) * LANE;
    return [a, { x: xa, y: a.y }, { x: xa, y }, { x: xb, y }, { x: xb, y: b.y }, b];
  });

  return { width: rightX + SIDE_W + EDGE, height: Math.max(leftEnd, rightEnd, top + chipH + ROW) + EDGE, boxes, pins, paths };
}
