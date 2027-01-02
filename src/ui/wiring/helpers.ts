import type { Fault, Scene, Wire, WiredRobot } from '../../engine/types';
import { wiringGuide, workshopStarters } from '../../parts/workshop';
import { CHECK_ROWS, EACH_COLORS, PURPOSE_COLORS } from './constants';
import type { CheckRow, ColorMode, PinKind } from './constants';

export const wireKey = ([a, b]: Wire) => `${a}|${b}`;

export const partOf = (pin: string) => pin.split('.')[0];
export const shortName = (pin: string) => pin.split('.')[1];

export function pinKind(pin: string): PinKind {
  if (/\.(plus|power|3v3)$/.test(pin)) return 'power';
  if (/\.(minus|gnd)$/.test(pin)) return 'gnd';
  if (/^(motor(Left|Right)|driver)\.|^chip\.p[12349]$|^servo\.signal$/.test(pin)) return 'pwm';
  return 'digital';
}

/** Power beats ground beats motor signals beats plain signals. */
export function wireKind([a, b]: Wire): PinKind {
  const kinds = [pinKind(a), pinKind(b)];
  return (['power', 'gnd', 'pwm'] as PinKind[]).find((k) => kinds.includes(k)) ?? 'digital';
}

export const wireColor = (wire: Wire, index: number, mode: ColorMode) =>
  mode === 'each' ? EACH_COLORS[index % EACH_COLORS.length] : PURPOSE_COLORS[wireKind(wire)];

/** The pins a pin is wired straight to. */
export const linkedTo = (wires: Wire[], pin: string) =>
  wires.flatMap(([a, b]) => (a === pin ? [b] : b === pin ? [a] : []));

export const hasWire = (wires: Wire[], a: string, b: string) => linkedTo(wires, a).includes(b);

export function checkRowOf(code: string): CheckRow {
  return (Object.keys(CHECK_ROWS) as CheckRow[]).find((row) => CHECK_ROWS[row].includes(code)) ?? 'other';
}

/** The rows to show: extras only when fitted, `other` only when something landed there. */
export function checkRows(faults: Fault[], fitted: string[]): { row: CheckRow; faults: Fault[] }[] {
  const optional: CheckRow[] = ['sensor', 'servo', 'line'];
  return (Object.keys(CHECK_ROWS) as CheckRow[])
    .map((row) => ({ row, faults: faults.filter((f) => checkRowOf(f.code) === row) }))
    .filter(({ row, faults: own }) => (optional.includes(row) ? fitted.includes(row) : row !== 'other' || own.length > 0));
}

/** A ready-made robot drawn with workshop parts, wired by the guide. Its load, the room and the rules stay. */
export function asWorkshop(scene: Scene): Scene {
  const { v, robot } = structuredClone(workshopStarters.empty);
  return { ...scene, v, robot: { ...robot, load: scene.robot.load, wires: structuredClone(wiringGuide) } as WiredRobot };
}
