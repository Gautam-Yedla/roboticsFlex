// The robot as drawn on the Build screen, and small models for the part cards. One unit is one metre.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Slot } from '../engine/assemble';
import { defaultMount } from '../engine/mounts';
import type { Chassis, Mount, MountedPart, Mounts } from '../engine/types';
import {
  WHEEL_MODEL_RADIUS, buildBatteryPack, buildGearMotor, buildIrSensor, buildLidarSensor, buildLineSensor, buildMotorDriverBoard,
  buildPicoBoard, buildServo, buildUltrasonicSensor, buildWheel,
} from './workbench-models';

const SIZE = { length: 0.2, width: 0.15, deckHeight: 0.06, trackWidth: 0.13, wheelBase: 0.1 };

export interface BuildShape {
  chassis: { length: number; width: number; deckHeight: number; trackWidth: number; wheelBase: number } | null;
  /** Wheel radius, or null with no wheels fitted. */
  wheels: number | null;
  motor: boolean;
  board: boolean;
  driver: boolean;
  battery: boolean;
  sensor: boolean;
  load: { length: number; width: number; height: number; base: number; forward: number } | null;
  /** Parts moved from their usual places. */
  mounts?: Mounts;
  /** Two wheels and a caster, four driven wheels, or tracks. */
  layout?: 'two' | 'four' | 'tracks';
  caster?: 'ball' | 'swivel';
  eyes?: 'sonar' | 'ir' | 'lidar';
  servo?: boolean;
  line?: boolean;
}

const mat = (color: number, roughness = 0.5, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const acrylic = () => new THREE.MeshStandardMaterial({ color: 0xdfeaf2, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.55 });
const brass = () => mat(0xc9a24b, 0.3, 0.9);

function mesh(group: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

/** A flat chassis plate, with a cut-out at each side for a wheel. */
function plate(length: number, width: number, notchAt: number | null, notch: number): THREE.ExtrudeGeometry {
  const x = length / 2;
  const z = width / 2;
  const cut = z * 0.72;
  const shape = new THREE.Shape();
  shape.moveTo(-x, -z);
  if (notchAt !== null) {
    shape.lineTo(notchAt - notch, -z);
    shape.lineTo(notchAt - notch, -cut);
    shape.lineTo(notchAt + notch, -cut);
    shape.lineTo(notchAt + notch, -z);
  }
  shape.lineTo(x * 0.8, -z);
  shape.lineTo(x, -z * 0.7);
  shape.lineTo(x, z * 0.7);
  shape.lineTo(x * 0.8, z);
  if (notchAt !== null) {
    shape.lineTo(notchAt + notch, z);
    shape.lineTo(notchAt + notch, cut);
    shape.lineTo(notchAt - notch, cut);
    shape.lineTo(notchAt - notch, z);
  }
  shape.lineTo(-x, z);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.003, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

/** Puts a model at a place, scaled and turned. */
function place(model: THREE.Object3D, scale: number, x: number, y: number, z: number, turn = 0): THREE.Object3D {
  model.scale.setScalar(scale);
  model.position.set(x, y, z);
  model.rotation.y = turn;
  return model;
}

/**
 * The whole robot, facing +x. Each part is a child with `userData.slot`, and `userData.apart`,
 * the way it moves when the view is exploded.
 */
/** The rear support of a two-wheel robot: a steel ball, or a small wheel on a pivot. */
function addCaster(group: THREE.Group, kind: 'ball' | 'swivel', x: number, height: number) {
  if (kind === 'swivel') {
    const r = height * 0.36;
    mesh(group, new THREE.CylinderGeometry(r, r, r * 0.8, 24), mat(0x1a1c20, 0.9), x - r * 0.6, r, 0).rotation.x = Math.PI / 2;
    mesh(group, new THREE.CylinderGeometry(r * 0.35, r * 0.35, height - r, 16), mat(0x8b95a5, 0.35, 0.8), x, (height + r) / 2, 0);
    return;
  }
  const ball = height * 0.42;
  mesh(group, new THREE.SphereGeometry(ball, 20, 16), mat(0xc9ced6, 0.22, 0.95), x, ball, 0);
  mesh(group, new THREE.CylinderGeometry(ball * 0.7, ball * 1.1, height - ball, 20), mat(0x3a4049, 0.5, 0.3), x, (height + ball) / 2, 0);
}

export function buildRobot(shape: BuildShape): THREE.Group {
  const robot = new THREE.Group();
  const part = (slot: Slot | 'load', apart: [number, number, number]) => {
    const group = new THREE.Group();
    group.userData = { slot, apart };
    robot.add(group);
    return group;
  };
  // With no chassis yet, parts are laid out as if on the smallest one.
  const size = shape.chassis ?? { length: 0.2, width: 0.15, deckHeight: 0.06, trackWidth: 0.13, wheelBase: 0.1 };
  const { length, width, trackWidth, wheelBase } = size;
  const radius = shape.wheels ?? 0.0325;
  const lower = radius + 0.011;
  const upper = Math.max(lower + 0.032, size.deckHeight);
  const top = upper + 0.003;
  const axle = wheelBase / 2;
  const scale = length / 0.2;
  // Where a movable part sits: the scene's place if it was moved, the usual one otherwise.
  const at = (slot: MountedPart): Mount => shape.mounts?.[slot] ?? defaultMount(size as Chassis, slot);

  if (shape.chassis) {
    const group = part('chassis', [0, 0, 0]);
    const layout = shape.layout ?? 'two';
    // With wheels at both ends or tracks down the sides, the plate fits between them instead of being notched.
    const plateWidth = Math.min(width, trackWidth - (layout === 'two' ? 0.002 : 0.022));
    mesh(group, plate(length, plateWidth, layout === 'two' ? axle : null, radius * 1.08), acrylic(), 0, lower, 0);
    const deck = part('chassis', [0, 0.09, 0]);
    deck.userData.deck = true;
    mesh(deck, plate(length * 0.94, plateWidth * 0.78, null, 0), acrylic(), 0, upper, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      mesh(group, new THREE.CylinderGeometry(0.0032, 0.0032, upper - lower, 6), brass(), sx * length * 0.34, (upper + lower) / 2, sz * plateWidth * 0.33);
      mesh(deck, new THREE.SphereGeometry(0.0034, 12, 8), mat(0xc9ced6, 0.3, 0.9), sx * length * 0.34, top, sz * plateWidth * 0.33);
    }
  }
  if (shape.chassis && (shape.layout ?? 'two') === 'two') addCaster(part('caster', [-0.06, 0, 0]), shape.caster ?? 'ball', -axle, lower);

  const axles = (shape.layout ?? 'two') === 'two' ? [axle] : [axle, -axle];
  for (const side of [-1, 1]) {
    for (const x of axles) {
      if (shape.wheels !== null) {
        const wheel = buildWheel();
        // The far wheel is turned round so its spokes face out.
        place(wheel, radius / WHEEL_MODEL_RADIUS, x, radius, side * trackWidth / 2, side < 0 ? Math.PI : 0);
        part('wheels', [0, 0, side * 0.07]).add(wheel);
      }
      // A tracked robot drives one end of each track; four-wheel drive has a motor at every wheel.
      if (shape.motor && (x > 0 || shape.layout === 'four')) {
        const { group: motor } = buildGearMotor(false);
        const s = 0.6 * scale;
        place(motor, s, x - 0.014 * s, radius - 0.034 * s, side * (trackWidth / 2 - 0.031 * s));
        // The two motors are mirror images, so each shaft points out towards its wheel.
        motor.scale.z = side * s;
        part('motor', [0, -0.02, side * 0.035]).add(motor);
      }
    }
    if (shape.layout === 'tracks' && shape.wheels !== null) {
      const belt = part('wheels', [0, 0, side * 0.07]);
      for (const y of [radius * 2 + 0.002, 0.004]) {
        mesh(belt, new RoundedBoxGeometry(wheelBase, 0.006, 0.024, 2, 0.002), mat(0x15171c, 0.92), 0, y - 0.002, side * trackWidth / 2);
      }
    }
  }
  /** Puts a deck part where it is mounted; `base` is the way its model faces when not turned. */
  const deckPart = (slot: MountedPart, apart: [number, number, number], model: THREE.Object3D, modelScale: number, base = 0) => {
    const { forward, left, turn = 0 } = at(slot);
    part(slot, apart).add(place(model, modelScale, forward, top, -left, base + turn));
  };
  if (shape.battery) deckPart('battery', [-0.03, 0.17, 0], buildBatteryPack().group, 0.56 * scale);
  if (shape.board) deckPart('board', [0, 0.2, 0], buildPicoBoard().group, 0.5 * scale, Math.PI / 2);
  if (shape.driver) deckPart('driver', [0.04, 0.17, 0], buildMotorDriverBoard().group, 0.4 * scale);
  if (shape.sensor) {
    const eyes = shape.eyes ?? 'sonar';
    const { forward, left, turn = 0 } = at('sensor');
    const group = part('sensor', [0.08, 0, 0]);
    if (eyes === 'lidar') {
      // The scanner lies flat, on the front of the top deck's level.
      group.add(place(buildLidarSensor().group, 0.38 * scale, forward - 0.012, top + 0.012, -left));
    } else {
      const sensor = (eyes === 'ir' ? buildIrSensor() : buildUltrasonicSensor()).group;
      // Stood on its edge inside a holder, looking outwards.
      sensor.rotation.x = Math.PI / 2;
      const upright = new THREE.Group();
      upright.add(sensor);
      place(upright, 0.46 * scale, forward + 0.006 * Math.cos(turn), lower + 0.018 * scale, -(left + 0.006 * Math.sin(turn)), Math.PI / 2 + turn);
      group.add(upright);
    }
  }
  if (shape.servo) {
    const { forward, left } = at('sensor');
    part('servo', [0.08, -0.03, 0]).add(place(buildServo().group, 0.42 * scale, forward - 0.012, lower - 0.016 * scale, -left));
  }
  if (shape.line) {
    const module = buildLineSensor().group;
    // Upside down, so its eyes look at the floor.
    module.rotation.x = Math.PI;
    part('line', [0.05, -0.04, 0]).add(place(new THREE.Group().add(module), 0.4 * scale, length / 2 - 0.028, lower - 0.008, 0));
  }
  if (shape.load) {
    const { load } = shape;
    mesh(part('load', [0, 0.3, 0]), new RoundedBoxGeometry(load.length, load.height, load.width, 3, 0.008), mat(0xb07d48, 0.75), load.forward, top + load.base + load.height / 2, 0);
  }
  return robot;
}

/** One part on its own, for its card. `id` is the choice in that slot. */
export function partModel(slot: Slot, id: string, chassis: BuildShape['chassis']): THREE.Object3D {
  switch (slot) {
    case 'chassis': {
      if (id === 'fourWheel' || id === 'tracked') {
        return buildRobot({
          chassis: chassis ?? SIZE, wheels: 0.0325, motor: false, board: false, driver: false, battery: false, sensor: false,
          load: null, layout: id === 'tracked' ? 'tracks' : 'four',
        });
      }
      const group = new THREE.Group();
      const size = chassis ?? SIZE;
      mesh(group, plate(size.length, size.width, size.wheelBase / 2, 0.035), mat(0x9fb4c6, 0.3, 0.3), 0, 0, 0);
      return group;
    }
    case 'wheels': return place(buildWheel(), id === 'large' ? 1.38 : 1, 0, 0, 0, -0.5);
    case 'motor': return buildGearMotor(false).group;
    case 'board': return buildPicoBoard().group;
    case 'driver': return buildMotorDriverBoard().group;
    case 'battery': return buildBatteryPack().group;
    case 'caster': {
      const group = new THREE.Group();
      addCaster(group, id === 'swivel' ? 'swivel' : 'ball', 0, 0.045);
      return group;
    }
    case 'servo': return buildServo().group;
    case 'line': return buildLineSensor().group;
    default: return id === 'ir' ? buildIrSensor().group : id === 'lidar' ? buildLidarSensor().group : buildUltrasonicSensor().group;
  }
}
