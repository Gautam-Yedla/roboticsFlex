import {
  assemblyOf, defaultMount, listParts, mountLimits, mountOf, movableParts, overlaps, quarters,
} from '../../engine/index';
import type { Assembly, Slot } from '../../engine/index';
import { isWired } from '../../engine/types';
import type { Mount, MountedPart, Scene } from '../../engine/types';
import { TEXT } from '../../i18n/en';
import { catalogue } from '../../parts/catalogue';
import type { BuildShape } from '../../scene3d/build-models';
import { MOUNT_PRESETS, QUANTITY, READY_SLOTS, SLOT_ORDER } from './constants';
import type { MountPreset } from './constants';

export interface Choice { slot: Slot; id: string; name: string }

const choiceName = (id: string): string => (TEXT.parts.choices as Record<string, string>)[id] || id;

const readyName = (slot: Slot, id: string): string =>
  slot === 'chassis' ? choiceName(id) : (TEXT.build.ready as Record<string, string>)[slot] ?? choiceName(id);

export function nameOf(scene: Scene, slot: Slot, id: string): string {
  if (!isWired(scene.robot)) return readyName(slot, id);
  // Wheel ids repeat chassis ids, so a wheel is named by its size.
  const wheel = slot === 'wheels' ? catalogue.workshop.wheels[id] : undefined;
  return wheel ? TEXT.build.wheel(Math.round(wheel.radius * 2000)) : choiceName(id);
}

export const slotName = (slot: Slot): string => TEXT.parts.slots[slot];

/** What is fitted, slot by slot. `draft` is a workshop robot that is still missing a needed part. */
export function fitted(scene: Scene, draft: Assembly | null): Assembly {
  if (draft) return draft;
  const { robot } = scene;
  // A two-wheel robot always has a caster: the ball, unless another was chosen.
  if (isWired(robot)) return { ...(hasCaster(robot.chassis) ? { caster: 'ball' } : {}), ...assemblyOf(robot) };
  return { chassis: robot.chassis, wheels: 'standard', motor: 'standard', battery: 'standard', sensor: robot.sensors[0] };
}

/** Four-wheel and tracked robots stand without a caster. */
const hasCaster = (chassis: string | undefined): boolean => {
  const frame = catalogue.workshop.chassis[chassis ?? 'mini'];
  return !frame?.motorsPerSide && !frame?.tracked;
};

export const slotsOf = (scene: Scene, parts: Assembly): Slot[] =>
  (isWired(scene.robot) ? SLOT_ORDER.filter((slot) => slot !== 'caster' || hasCaster(parts.chassis)) : READY_SLOTS);

const motorsPerSide = (parts: Assembly): number => catalogue.workshop.chassis[parts.chassis ?? '']?.motorsPerSide ?? 1;

/** How many pieces a slot holds: four-wheel drive doubles the wheels and motors. */
export const quantityOf = (slot: Slot, parts: Assembly): number =>
  QUANTITY[slot] * (slot === 'wheels' || slot === 'motor' ? motorsPerSide(parts) : 1);

/** The parts that can be picked. A ready-made robot only offers a chassis and a sensor. */
export function choicesFor(scene: Scene, parts: Assembly): Choice[] {
  const wired = isWired(scene.robot);
  const groups: { slot: Slot; ids: string[] }[] = wired
    ? listParts(catalogue).map((g) => ({ slot: g.slot, ids: g.choices.map((c) => c.id) }))
    : [{ slot: 'chassis', ids: Object.keys(catalogue.chassis) }, { slot: 'sensor', ids: Object.keys(catalogue.sensors) }];
  return SLOT_ORDER.filter((slot) => slot !== 'caster' || hasCaster(parts.chassis)).flatMap((slot) => (groups.find((g) => g.slot === slot)?.ids ?? []).map((id) => ({ slot, id, name: nameOf(scene, slot, id) })));
}

/** Weight of the chosen pieces in a slot. Only workshop parts are listed piece by piece. */
export const massOf = (slot: Slot, parts: Assembly): number =>
  (listParts(catalogue).find((g) => g.slot === slot)?.choices.find((c) => c.id === parts[slot])?.massKg ?? 0)
  * (slot === 'wheels' || slot === 'motor' ? motorsPerSide(parts) : 1);

export function chassisOf(scene: Scene, id: string | undefined) {
  if (!id) return null;
  return (isWired(scene.robot) ? catalogue.workshop.chassis : catalogue.chassis)[id] ?? null;
}

export function wheelRadiusOf(scene: Scene, id: string | undefined): number | null {
  if (!id) return null;
  return (isWired(scene.robot) ? catalogue.workshop.wheels : catalogue.wheels)[id]?.radius ?? null;
}

export function shapeOf(scene: Scene, parts: Assembly): BuildShape {
  const wired = isWired(scene.robot);
  const frame = wired ? catalogue.workshop.chassis[parts.chassis ?? ''] : undefined;
  return {
    layout: frame?.motorsPerSide ? 'four' : frame?.tracked ? 'tracks' : 'two',
    caster: parts.caster === 'swivel' ? 'swivel' : 'ball',
    eyes: parts.sensor === 'ir' ? 'ir' : parts.sensor === 'lidar' ? 'lidar' : 'sonar',
    servo: Boolean(parts.servo),
    line: Boolean(parts.line),
    chassis: chassisOf(scene, parts.chassis),
    wheels: wheelRadiusOf(scene, parts.wheels),
    motor: Boolean(parts.motor),
    board: wired && Boolean(parts.board),
    driver: wired && Boolean(parts.driver),
    battery: Boolean(parts.battery),
    sensor: Boolean(parts.sensor),
    load: scene.robot.load,
    mounts: scene.robot.mounts,
  };
}

/** Where the numbers for a part came from, as written in the parts file. */
export function sourceOf(scene: Scene, slot: Slot, id: string): string {
  const { workshop } = catalogue;
  const groups: Partial<Record<Slot, Record<string, { source: string }>>> = isWired(scene.robot)
    ? {
      chassis: workshop.chassis, wheels: workshop.wheels, motor: workshop.motor, board: workshop.board,
      driver: workshop.driver, battery: workshop.battery, sensor: workshop.sensors, caster: workshop.caster, servo: workshop.servo,
      line: workshop.line,
    }
    : { chassis: catalogue.chassis, wheels: catalogue.wheels, motor: catalogue.motor, battery: catalogue.battery, sensor: catalogue.sensors };
  return groups[slot]?.[id]?.source ?? '';
}

export function aboutOf(scene: Scene, slot: Slot, id: string): string {
  if (slot !== 'sensor') return TEXT.build.about[slot];
  const sensors = isWired(scene.robot) ? catalogue.workshop.sensors : catalogue.sensors;
  return TEXT.build.about.sensor(sensors[id]?.range ?? 0);
}

export const batteryVolts = (scene: Scene, id: string | undefined): number | null =>
  isWired(scene.robot) && id ? catalogue.workshop.battery[id]?.voltage ?? null : null;

export const cm = (metres: number): string => `${Math.round(metres * 1000) / 10} cm`;
export const grams = (kg: number): string => (kg < 1 ? `${Math.round(kg * 1000)} g` : `${kg.toFixed(2)} kg`);

export const isMovable = (scene: Scene, slot: Slot): slot is MountedPart => (movableParts(scene.robot) as Slot[]).includes(slot);

/** Where each part that can be moved is now. */
export function movableMounts(scene: Scene): Partial<Record<MountedPart, Mount>> {
  const chassis = chassisOf(scene, scene.robot.chassis);
  if (!chassis) return {};
  return Object.fromEntries(movableParts(scene.robot).map((part) => [part, mountOf(scene.robot, chassis, part)]));
}

const toMillimetre = (metres: number) => Math.round(metres * 1000) / 1000;
const within = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));

/** The scene with a part moved, kept on the deck. Null when it would sit on another part. */
export function movePart(scene: Scene, part: MountedPart, wanted: Mount): Scene | null {
  const chassis = chassisOf(scene, scene.robot.chassis);
  if (!chassis) return null;
  const turn = quarters(wanted.turn) * (Math.PI / 2);
  const limit = mountLimits(chassis, part, turn);
  const usual = defaultMount(chassis, part);
  // Rounded to a millimetre, but never past the edge.
  const snap = (value: number, most: number) => within(toMillimetre(value), most);
  const mount: Mount = { forward: snap(wanted.forward, limit.forward), left: snap(wanted.left, limit.left), ...(turn ? { turn } : {}) };
  if (overlaps(scene.robot, chassis, part, mount)) return null;
  const { [part]: _old, ...others } = scene.robot.mounts ?? {};
  const unmoved = !turn && Math.abs(mount.forward - usual.forward) < 0.001 && Math.abs(mount.left) < 0.001;
  const mounts = unmoved ? others : { ...others, [part]: mount };
  const { mounts: _before, ...robot } = scene.robot;
  return { ...scene, robot: Object.keys(mounts).length > 0 ? { ...robot, mounts } : robot };
}

/** The quarter turns a part may take, in the order the Rotate button steps through them. */
export function turnsOf(scene: Scene, part: MountedPart): number[] {
  if (part !== 'sensor') return [0, 1, 2, -1];
  // A servo, or a sensor that already looks three ways, cannot be turned by hand.
  const oneWay = isWired(scene.robot) && !scene.robot.servo
    && catalogue.workshop.sensors[scene.robot.sensors[0]]?.directions.length === 1;
  return oneWay ? [0, 1, -1] : [0];
}

/** A named spot on the deck, as a place for the part. */
export function presetMount(scene: Scene, part: MountedPart, preset: MountPreset): Mount | null {
  const chassis = chassisOf(scene, scene.robot.chassis);
  if (!chassis) return null;
  const { turn } = mountOf(scene.robot, chassis, part);
  if (preset === 'usual') return { ...defaultMount(chassis, part), turn };
  const limit = mountLimits(chassis, part, turn);
  const [forward, left] = MOUNT_PRESETS[preset];
  return { forward: forward * limit.forward, left: left * limit.left, turn };
}
