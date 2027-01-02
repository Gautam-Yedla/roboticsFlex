// The robot as a solid 3D body, in Rapier. The floor is at z = 0 and z points up.
//
// Rapier works out weight, rocking, falling and touching. The push of the wheels comes from our own
// motor and grip model, so the body stands on four smooth feet, one where each wheel meets the floor.

import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import type { Collider, RigidBody, World } from '@dimforge/rapier3d-deterministic-compat';
import { cos, length, sin } from './math';
import { gravityOn } from './slope';
import type { Hit, Place, RobotInfo } from './types';

const OBSTACLE_HEIGHT = 3; // m; every obstacle is taller than any robot for now
const WALL = 0.5; // m thick, outside the room
const FOOT = 0.2; // foot radius, as a part of the wheel radius
const LIFTED = 0.005; // how far the body leans (as a slope) before it counts as rocking

let started: Promise<void> | null = null;
let isReady = false;

/** Loads the physics. Must finish before the first run. */
export function initEngine(): Promise<void> {
  started ??= RAPIER.init().then(() => {
    isReady = true;
  });
  return started;
}

export interface BodyState {
  x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number;
  /** Heading as seen from above. */
  cos: number; sin: number;
  /** Speed of the wheels along and across the heading, and the robot's spin. */
  forward: number; sideways: number; turn: number;
  /** How far "up" leans forward and to the left, and what is left of it upright (1 = level). */
  leanForward: number; leanLeft: number; upright: number;
  /** Fastest rocking movement, rad/s. */
  rocking: number;
}

function worldGravity(place: Place) {
  const g = gravityOn(place);
  return { x: g.x, y: g.y, z: -g.into };
}

export class RobotBody {
  private world: World;
  private body: RigidBody;
  private parts: Collider[] = [];
  private obstacles = new Map<number, { type: 'wall' | 'box'; index: number | null }>();

  constructor(private robot: RobotInfo, place: Place, start: { cos: number; sin: number; speed?: number }, dt: number, canTip: boolean) {
    if (!isReady) throw new Error('Call initEngine() and wait for it before running a scene.');
    this.world = new RAPIER.World(worldGravity(place));
    this.world.timestep = dt;

    const floor = RAPIER.ColliderDesc.cuboid(place.w + 5, place.h + 5, 0.5).setTranslation(place.w / 2, place.h / 2, -0.5);
    this.world.createCollider(floor.setFriction(0));

    // Half the heading angle, without functions that vary between browsers.
    const qw = Math.sqrt(Math.max(0, (1 + start.cos) / 2));
    const qz = Math.sqrt(Math.max(0, (1 - start.cos) / 2)) * (start.sin < 0 ? -1 : 1);
    this.body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(place.start.x, place.start.y, 0)
        .setRotation({ x: 0, y: 0, z: qz, w: qw })
        .setLinvel((start.speed ?? 0) * start.cos, (start.speed ?? 0) * start.sin, 0)
        .enabledRotations(canTip, canTip, true)
        .setCanSleep(false),
    );

    for (const b of robot.blocks) {
      const size = { x: b.length, y: b.width, z: b.height };
      const inertia = {
        x: (b.mass * (size.y * size.y + size.z * size.z)) / 12,
        y: (b.mass * (size.x * size.x + size.z * size.z)) / 12,
        z: (b.mass * (size.x * size.x + size.y * size.y)) / 12,
      };
      const block = RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2)
        .setTranslation(b.forward, 0, b.z)
        .setMassProperties(b.mass, { x: b.offForward ?? 0, y: b.offLeft ?? 0, z: b.balanceHeight - b.z }, inertia, { x: 0, y: 0, z: 0, w: 1 })
        .setFriction(0);
      this.parts.push(this.world.createCollider(block, this.body));
    }
    const radius = robot.wheelRadius * FOOT;
    for (const x of [robot.wheelBase / 2, -robot.wheelBase / 2]) {
      for (const y of [robot.trackWidth / 2, -robot.trackWidth / 2]) {
        this.world.createCollider(RAPIER.ColliderDesc.ball(radius).setTranslation(x, y, radius).setMass(0).setFriction(0), this.body);
      }
    }

    // Obstacles only report a touch: the run ends there, so they never need to push back.
    const addObstacle = (type: 'wall' | 'box', index: number | null, x: number, y: number, w: number, h: number, angle = 0) => {
      const desc = RAPIER.ColliderDesc.cuboid(w / 2, h / 2, OBSTACLE_HEIGHT / 2)
        .setTranslation(x + w / 2, y + h / 2, OBSTACLE_HEIGHT / 2)
        .setSensor(true);
      if (angle) desc.setRotation({ x: 0, y: 0, z: sin(angle / 2), w: cos(angle / 2) });
      this.obstacles.set(this.world.createCollider(desc).handle, { type, index });
    };
    addObstacle('wall', null, -WALL, -WALL, WALL, place.h + 2 * WALL);
    addObstacle('wall', null, place.w, -WALL, WALL, place.h + 2 * WALL);
    addObstacle('wall', null, 0, -WALL, place.w, WALL);
    addObstacle('wall', null, 0, place.h, place.w, WALL);
    place.boxes.forEach((b, i) => addObstacle('box', i, b.x, b.y, b.w, b.h, b.angle));
  }

  state(): BodyState {
    const p = this.body.translation();
    const q = this.body.rotation();
    const spin = this.body.angvel();
    const velocity = this.body.linvel();
    const balance = this.body.worldCom();

    const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
    const fy = 2 * (q.x * q.y + q.w * q.z);
    const size = length(fx, fy) || 1;
    const cos = fx / size;
    const sin = fy / size;
    const upX = 2 * (q.x * q.z + q.w * q.y);
    const upY = 2 * (q.y * q.z - q.w * q.x);

    const leanForward = upX * cos + upY * sin;
    // The wheels' speed, worked out from that of the balance point. When the robot rocks, use the wheels still on the floor.
    const reach = Math.abs(leanForward) > LIFTED ? (leanForward > 0 ? 0.5 : -0.5) * this.robot.wheelBase : 0;
    const rx = p.x + reach * fx - balance.x;
    const ry = p.y + reach * fy - balance.y;
    const rz = p.z + reach * 2 * (q.x * q.z - q.w * q.y) - balance.z;
    const vx = velocity.x + spin.y * rz - spin.z * ry;
    const vy = velocity.y + spin.z * rx - spin.x * rz;

    return {
      x: p.x, y: p.y, z: p.z, qx: q.x, qy: q.y, qz: q.z, qw: q.w,
      cos,
      sin,
      forward: vx * cos + vy * sin,
      sideways: -vx * sin + vy * cos,
      turn: spin.z,
      leanForward,
      leanLeft: -upX * sin + upY * cos,
      upright: 1 - 2 * (q.x * q.x + q.y * q.y),
      rocking: length(spin.x, spin.y),
    };
  }

  /**
   * Pushes the robot at floor level, under its balance point. `along` and `sideways` are in m/s².
   * `exact` marks a push chosen to give the wheels one exact speed, rather than a push of a known force.
   */
  push(s: BodyState, along: number, sideways: number, turnChange: number, exact: { along: boolean; sideways: boolean }, dt: number) {
    const { mass, inertia, rockInertia, rollInertia, balanceHeight } = this.robot;
    // While wheels are off the floor the body gives way, so a smaller push gives the same change of speed.
    const share = (lean: number, resistance: number) =>
      Math.abs(lean) > LIFTED ? 1 / (1 + (mass * balanceHeight * balanceHeight) / resistance) : 1;
    const a = exact.along ? along * share(s.leanForward, rockInertia) : along;
    const b = exact.sideways ? sideways * share(s.leanLeft, rollInertia) : sideways;
    const balance = this.body.worldCom();
    this.body.applyImpulseAtPoint(
      { x: (a * s.cos - b * s.sin) * mass * dt, y: (a * s.sin + b * s.cos) * mass * dt, z: 0 },
      { x: balance.x, y: balance.y, z: 0 },
      true,
    );
    this.body.applyTorqueImpulse({ x: 0, y: 0, z: inertia * turnChange }, true);
  }

  /** Changes the pull on the robot, as it drives on or off a ramp. */
  setGravity(g: { x: number; y: number; into: number }) {
    this.world.gravity = { x: g.x, y: g.y, z: -g.into };
  }

  step() {
    this.world.step();
  }

  /** What the robot touches, or null. The chassis is checked before the load, and walls before boxes. */
  findHit(): Hit | null {
    for (const [i, part] of this.parts.entries()) {
      let found: { type: 'wall' | 'box'; index: number | null } | null = null;
      this.world.intersectionPairsWith(part, (other) => {
        const touched = this.obstacles.get(other.handle);
        if (!touched || !this.world.intersectionPair(part, other)) return;
        if (!found || (touched.index ?? -1) < (found.index ?? -1)) found = touched;
      });
      if (found) return { ...(found as { type: 'wall' | 'box'; index: number | null }), rect: this.robot.rects[i] };
    }
    return null;
  }

  free() {
    this.world.free();
  }
}
