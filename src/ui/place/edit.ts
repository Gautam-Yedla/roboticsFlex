// Changes to a room, as plain functions: each takes a place and returns a new one.

import { LIMITS } from '../../engine/index';
import { halfExtent } from '../../engine/geometry';
import type { Box, Place, Terrain } from '../../engine/types';

export type AreaType = 'box' | 'patch' | 'terrain' | 'tape';
export type Selection = { type: AreaType; index: number } | { type: 'start' } | { type: 'goal' } | null;

export interface ObjectType { kind: string; tab: 'objects' | 'obstacles'; w: number; h: number }

export const OBJECT_TYPES: ObjectType[] = [
  { kind: 'box', tab: 'objects', w: 0.5, h: 0.5 },
  { kind: 'table', tab: 'objects', w: 0.75, h: 1.5 },
  { kind: 'chair', tab: 'objects', w: 0.5, h: 0.5 },
  { kind: 'shelf', tab: 'objects', w: 1.25, h: 0.5 },
  { kind: 'cone', tab: 'obstacles', w: 0.3, h: 0.3 },
  { kind: 'wall', tab: 'obstacles', w: 1.5, h: 0.2 },
  { kind: 'gate', tab: 'obstacles', w: 1, h: 0.2 },
];

export const ZONE_KINDS = ['wet', 'soapy', 'ice'] as const;

const MIN_SIZE = 0.1;
/** Tape is a thin strip. */
export const MIN_TAPE = 0.02;
export const TAPE = { w: 1, h: 0.05 };
const round = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, min: number, max: number) => round(Math.max(min, Math.min(Math.max(min, max), n)));
/** A step of 0 means no snapping. */
export const snap = (n: number, step: number) => round(step > 0 ? Math.round(n / step) * step : n);

const areaOf = (place: Place, sel: Selection) =>
  sel?.type === 'box' ? place.boxes[sel.index]
    : sel?.type === 'patch' ? place.surfaces[sel.index]
      : sel?.type === 'terrain' ? place.terrain?.[sel.index]
        : sel?.type === 'tape' ? place.tape?.[sel.index] : undefined;

export const isArea = (sel: Selection): sel is { type: AreaType; index: number } =>
  sel?.type === 'box' || sel?.type === 'patch' || sel?.type === 'terrain' || sel?.type === 'tape';

/** A ramp's length along the way it climbs. */
export const runOf = (piece: Terrain) => (Math.abs(Math.cos(piece.dir ?? 0)) > 0.5 ? piece.w : piece.h);
export const steepnessOf = (piece: Terrain) => Math.round((Math.atan(piece.rise / runOf(piece)) * 180) / Math.PI);

/** No ramp may be steeper than the limit, however it is resized. */
function limitRise(piece: Terrain) {
  const most = piece.kind === 'ramp' ? Math.floor(runOf(piece) * 36.3) / 100 : LIMITS.rise.max;
  piece.rise = clamp(piece.rise, LIMITS.rise.min, Math.min(LIMITS.rise.max, most));
}

export function canAddTerrain(place: Place): boolean {
  return !place.slope && (place.terrain?.length ?? 0) < LIMITS.terrain;
}

export function addTerrain(place: Place, kind: Terrain['kind']): { place: Place; sel: Selection } {
  if (!canAddTerrain(place)) return { place, sel: null };
  const next = structuredClone(place);
  const w = round(Math.min(kind === 'ramp' ? 1.5 : 1, next.w));
  const h = round(Math.min(1, next.h));
  const piece: Terrain = {
    x: clamp((next.w - w) / 2, 0, next.w), y: clamp((next.h - h) / 2, 0, next.h), w, h, kind, rise: 0.25,
    ...(kind === 'ramp' ? { dir: 0 } : {}),
  };
  limitRise(piece);
  next.terrain = [...(next.terrain ?? []), piece];
  return { place: next, sel: { type: 'terrain', index: next.terrain.length - 1 } };
}

/** Changes a ramp's or platform's height, or the way a ramp climbs. */
export function shapeTerrain(place: Place, sel: Selection, change: { rise?: number; dir?: number }): Place {
  const next = structuredClone(place);
  const piece = sel?.type === 'terrain' ? next.terrain?.[sel.index] : undefined;
  if (!piece) return place;
  if (change.dir !== undefined && piece.kind === 'ramp') {
    // Turning a ramp sideways swaps its length and width, about its middle.
    if ((Math.abs(Math.cos(change.dir)) > 0.5) !== (Math.abs(Math.cos(piece.dir ?? 0)) > 0.5)) {
      const middle = { x: piece.x + piece.w / 2, y: piece.y + piece.h / 2 };
      [piece.w, piece.h] = [round(Math.min(piece.h, next.w)), round(Math.min(piece.w, next.h))];
      settle(piece, next, middle.x - piece.w / 2, middle.y - piece.h / 2);
    }
    piece.dir = change.dir;
  }
  if (change.rise !== undefined) piece.rise = change.rise;
  limitRise(piece);
  return next;
}

export const TURN_STEP_DEG = 15;
export const degreesOf = (box: Box) => round(((box.angle ?? 0) * 180) / Math.PI);

/** Moves a box so that the space it takes up has this lower-left corner, kept inside the room. */
function settle(area: Box, place: Place, left: number, bottom: number) {
  const half = halfExtent(area);
  const cx = clamp(left, 0, place.w - 2 * half.x) + Math.min(half.x, place.w / 2);
  const cy = clamp(bottom, 0, place.h - 2 * half.y) + Math.min(half.y, place.h / 2);
  area.x = round(cx - area.w / 2);
  area.y = round(cy - area.h / 2);
}

const cornerOf = (area: Box) => {
  const half = halfExtent(area);
  return { x: round(area.x + area.w / 2 - half.x), y: round(area.y + area.h / 2 - half.y) };
};

export function exists(place: Place, sel: Selection): boolean {
  return sel !== null && (sel.type === 'start' || sel.type === 'goal' || areaOf(place, sel) !== undefined);
}

/** The lower-left corner of a box or patch, or the centre of the start or goal. */
export function positionOf(place: Place, sel: Selection): { x: number; y: number } | null {
  if (sel?.type === 'start' || sel?.type === 'goal') return place[sel.type];
  const area = areaOf(place, sel);
  return area ? cornerOf(area) : null;
}

/** Turns a box or a tape line to an angle in degrees. Floor patches do not turn. */
export function rotate(place: Place, sel: Selection, degrees: number): Place {
  const next = structuredClone(place);
  const area = sel?.type === 'box' ? next.boxes[sel.index] : sel?.type === 'tape' ? next.tape?.[sel.index] : undefined;
  if (!area) return place;
  const turned = ((Math.round(degrees) % 360) + 360) % 360;
  const angle = turned > 180 ? turned - 360 : turned;
  const middle = { x: area.x + area.w / 2, y: area.y + area.h / 2 };
  if (angle === 0) delete area.angle;
  else area.angle = (angle * Math.PI) / 180;
  const half = halfExtent(area);
  settle(area, next, middle.x - half.x, middle.y - half.y);
  return next;
}

export function move(place: Place, sel: Selection, x: number, y: number, step = 0): Place {
  const next = structuredClone(place);
  const area = areaOf(next, sel);
  if (area) settle(area, next, snap(x, step), snap(y, step));
  else if (sel?.type === 'start' || sel?.type === 'goal') {
    next[sel.type].x = clamp(snap(x, step), 0.2, next.w - 0.2);
    next[sel.type].y = clamp(snap(y, step), 0.2, next.h - 0.2);
  }
  return next;
}

export function resize(place: Place, sel: Selection, w: number, h: number, step = 0): Place {
  const next = structuredClone(place);
  const area = areaOf(next, sel);
  if (area && sel?.type === 'terrain') {
    area.w = clamp(snap(w, step), MIN_SIZE, next.w - area.x);
    area.h = clamp(snap(h, step), MIN_SIZE, next.h - area.y);
    limitRise(area as Terrain);
  } else if (area && sel?.type === 'tape' && !(area as Box).angle) {
    area.w = clamp(snap(w, step), MIN_TAPE, next.w - area.x);
    area.h = clamp(h, MIN_TAPE, next.h - area.y);
  } else if (area?.angle) {
    // A turned box grows and shrinks about its middle.
    const middle = { x: area.x + area.w / 2, y: area.y + area.h / 2 };
    area.w = clamp(snap(w, step), MIN_SIZE, Math.max(next.w, next.h));
    area.h = clamp(snap(h, step), MIN_SIZE, Math.max(next.w, next.h));
    area.x = round(middle.x - area.w / 2);
    area.y = round(middle.y - area.h / 2);
    const corner = cornerOf(area);
    settle(area, next, corner.x, corner.y);
  } else if (area) {
    area.w = clamp(snap(w, step), MIN_SIZE, next.w - area.x);
    area.h = clamp(snap(h, step), MIN_SIZE, next.h - area.y);
  }
  return next;
}

export function canAdd(place: Place, type: 'box' | 'patch'): boolean {
  return type === 'box' ? place.boxes.length < LIMITS.boxes : place.surfaces.length < LIMITS.surfaces;
}

/** Adds an obstacle or floor patch in the middle of the room. */
export function add(place: Place, type: 'box' | 'patch', kind: string, w: number, h: number): { place: Place; sel: Selection } {
  if (!canAdd(place, type)) return { place, sel: null };
  const next = structuredClone(place);
  const size = { w: round(Math.min(w, next.w)), h: round(Math.min(h, next.h)) };
  const area = { x: clamp((next.w - size.w) / 2, 0, next.w), y: clamp((next.h - size.h) / 2, 0, next.h), ...size, kind };
  const list = type === 'box' ? next.boxes : next.surfaces;
  list.push(area);
  return { place: next, sel: { type, index: list.length - 1 } };
}

export const canAddTape = (place: Place): boolean => (place.tape?.length ?? 0) < LIMITS.tape;

/** Adds a straight strip of tape in the middle of the room. */
export function addTape(place: Place): { place: Place; sel: Selection } {
  if (!canAddTape(place)) return { place, sel: null };
  const next = structuredClone(place);
  const w = round(Math.min(TAPE.w, next.w));
  next.tape = [...(next.tape ?? []), { x: clamp((next.w - w) / 2, 0, next.w), y: clamp((next.h - TAPE.h) / 2, 0, next.h), w, h: TAPE.h }];
  return { place: next, sel: { type: 'tape', index: next.tape.length - 1 } };
}

export function duplicate(place: Place, sel: Selection): { place: Place; sel: Selection } {
  if (!isArea(sel)) return { place, sel };
  const room = sel.type === 'terrain' ? canAddTerrain(place) : sel.type === 'tape' ? canAddTape(place) : canAdd(place, sel.type);
  if (!room) return { place, sel };
  const next = structuredClone(place);
  const list: Box[] = sel.type === 'box' ? next.boxes : sel.type === 'patch' ? next.surfaces : sel.type === 'tape' ? next.tape! : next.terrain!;
  const copy = { ...list[sel.index] };
  list.push(copy);
  const index = list.length - 1;
  const corner = cornerOf(copy);
  return { place: move(next, { type: sel.type, index }, corner.x + 0.25, corner.y - 0.25), sel: { type: sel.type, index } };
}

export function remove(place: Place, sel: Selection): Place {
  const next = structuredClone(place);
  if (sel?.type === 'box') next.boxes.splice(sel.index, 1);
  if (sel?.type === 'patch') next.surfaces.splice(sel.index, 1);
  if (sel?.type === 'terrain') {
    next.terrain?.splice(sel.index, 1);
    // An empty list is left out, so the scene is the same as one that never had any.
    if (!next.terrain?.length) delete next.terrain;
  }
  if (sel?.type === 'tape') {
    next.tape?.splice(sel.index, 1);
    if (!next.tape?.length) delete next.tape;
  }
  return next;
}

/** Changes the room size, moving back in anything that would now be outside. */
export function resizeRoom(place: Place, w: number, h: number): Place {
  const next = structuredClone(place);
  next.w = clamp(w, LIMITS.placeSize.min, LIMITS.placeSize.max);
  next.h = clamp(h, LIMITS.placeSize.min, LIMITS.placeSize.max);
  for (const area of [...next.boxes, ...next.surfaces, ...(next.terrain ?? []), ...(next.tape ?? [])] as Box[]) {
    area.w = round(Math.min(area.w, area.angle ? Math.max(next.w, next.h) : next.w));
    area.h = round(Math.min(area.h, area.angle ? Math.max(next.w, next.h) : next.h));
    const corner = cornerOf(area);
    settle(area, next, corner.x, corner.y);
  }
  next.terrain?.forEach(limitRise);
  for (const point of [next.start, next.goal]) {
    point.x = clamp(point.x, 0.2, next.w - 0.2);
    point.y = clamp(point.y, 0.2, next.h - 0.2);
  }
  return next;
}
