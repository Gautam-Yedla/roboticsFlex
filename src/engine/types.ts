// Shapes of the data that passes between the parts, the engine and the screens.
// Units: metres, kilograms, seconds, radians, volts, amperes.

// --- Scene ---

export type Direction = 'front' | 'left' | 'right';
export type Side = 'left' | 'right';
/** One thing to check. `near` is closer than `dist`, `far` is farther. `after` is time since the start. */
export type Check =
  | { type: 'near'; dir: Direction; dist: number } | { type: 'far'; dir: Direction; dist: number }
  | { type: 'atGoal' } | { type: 'onLine' } | { type: 'after'; seconds: number };
export type When = Check | { type: 'all'; of: Check[] } | { type: 'any'; of: Check[] } | { type: 'otherwise' };
/** One step of a sequence. `deg` is anticlockwise: a positive turn goes left. */
export type Step = { type: 'stop' } | { type: 'turn'; deg: number } | { type: 'move'; metres: number; speed: number } | { type: 'wait'; seconds: number };
export type Action =
  | { type: 'stop' } | { type: 'goToGoal'; speed: number } | { type: 'forward'; speed: number } | { type: 'followLine'; speed: number }
  /** The steps run to the end before the rules are checked again. */
  | { type: 'steps'; steps: Step[] };
export interface Rule { when: When; do: Action }

export interface Load { mass: number; length: number; width: number; height: number; base: number; forward: number }
/** Two joined pins, such as ['battery.plus', 'chip.power']. */
export type Wire = [string, string];

/** The parts that can be moved on the chassis. */
export type MountedPart = 'battery' | 'board' | 'driver' | 'sensor';
/** Where a part's middle is, in metres from the middle of the chassis. `turn` is in quarter turns, anticlockwise (radians). */
export interface Mount { forward: number; left: number; turn?: number }
export type Mounts = Partial<Record<MountedPart, Mount>>;

export interface ReadyRobot {
  body: 'wheels'; chassis: string; wheels: string; motor: string; battery: string; sensors: string[]; load: Load | null;
  /** Only the parts moved from their usual places. Left out when none are. */
  mounts?: Mounts;
}
export interface WiredRobot extends ReadyRobot {
  board: string; driver: string; wires: Wire[];
  /** Optional extras, left out when not fitted. `caster` is left out for the usual ball. */
  caster?: string; servo?: string; line?: string;
}
export type Robot = ReadyRobot | WiredRobot;
export const isWired = (robot: Robot): robot is WiredRobot => 'wires' in robot;

/**
 * A rectangle seen from above. `x, y` is its lower-left corner before turning.
 * `angle` turns it anticlockwise about its middle (radians); floor patches are never turned.
 */
export interface Box { x: number; y: number; w: number; h: number; angle?: number }
/**
 * Raised ground. A ramp climbs `rise` metres towards `dir` (0, ±π/2 or π); a platform is flat at `rise`.
 */
export interface Terrain extends Box { kind: 'ramp' | 'platform'; rise: number; dir?: number }
export interface Place {
  pack: string; gravity: number; surface: string; w: number; h: number;
  boxes: (Box & { kind: string })[];
  surfaces: (Box & { kind: string; grip?: number })[];
  people: never[];
  /** `speed` is how fast the robot is already rolling when the run starts (m/s). */
  start: { x: number; y: number; dir: number; speed?: number };
  goal: { x: number; y: number; r: number };
  /** A sloped floor: how steep in degrees, and which way is downhill (radians). Left out when level. */
  slope?: { deg: number; dir: number };
  /** Dark tape on the floor for a line sensor. Left out when there is none. */
  tape?: Box[];
  /** Ramps and platforms. Left out when there are none. */
  terrain?: Terrain[];
}
export interface Scene {
  format: 'rf-scene'; v: 1 | 2; engine: string; seed: number; mode: 'run' | 'challenge';
  label: { words: number[]; number: number; picture: number };
  robot: Robot; place: Place; rules: Rule[];
  pass: { timeLimit: number; minGap: number };
}

// --- Parts ---

export interface Chassis {
  length: number; width: number; deckHeight: number; clearance: number; trackWidth: number; wheelBase: number;
  mass: number; balanceHeight: number; source: string;
  /** Four-wheel drive has two motors and wheels a side. */
  motorsPerSide?: number;
  tracked?: boolean;
  /** Grip compared with wheels on the same floor. */
  grip?: number;
  /** How hard it is to turn, as a share of the weight dragged sideways. */
  scrub?: number;
}
export interface Sensor { range: number; directions: Direction[]; source: string }
export interface Pin { source?: boolean; maxV?: number; maxA?: number; input?: string }
export type Pins = Record<string, Pin>;
export type ProgramUse = 'leftForward' | 'leftBack' | 'rightForward' | 'rightBack' | 'trigger' | 'echo';
type Group<T> = Record<string, T>;

export interface Workshop {
  chassis: Group<Chassis>;
  wheels: Group<{ radius: number; mass: number; source: string }>;
  motor: Group<{
    voltage: number; freeSpeed: number; freeCurrent: number; stallCurrent: number; stallTorque: number;
    resistance: number; mass: number; source: string; pins: Pins;
  }>;
  battery: Group<{ voltage: number; resistance: number; mass: number; source: string; pins: Pins }>;
  board: Group<{
    mass: number; minV: number; signalVoltage: number; idleCurrent: number; calibratedV: number;
    source: string; pins: Pins; program: Record<ProgramUse, string>;
  }>;
  driver: Group<{ mass: number; resistance: number; source: string; pins: Pins }>;
  /** `far` is what a short-range sensor reports when nothing is near. */
  sensors: Group<Sensor & { mass: number; pins: Pins; far?: number }>;
  caster: Group<{ mass: number; scrub: number; source: string }>;
  servo: Group<{ mass: number; source: string; pins: Pins }>;
  line: Group<{ mass: number; source: string; pins: Pins }>;
}
export interface Catalogue {
  version: number;
  chassis: Group<Chassis>;
  wheels: Group<{ radius: number; mass: number; source: string }>;
  motor: Group<{ turnRate: number; driveTorque: number; brakeTorque: number; mass: number; source: string }>;
  battery: Group<{ mass: number; source: string }>;
  sensors: Group<Sensor>;
  surfaces: Group<{ grip: number; source: string }>;
  workshop: Workshop;
}

// --- What the engine works out ---

export interface Rect { front: number; back: number; half: number; part: 'chassis' | 'load' }
/** One solid block of the robot. `z` is the height of its middle above the floor. */
export interface Block {
  part: 'chassis' | 'load'; length: number; width: number; height: number; forward: number; z: number;
  mass: number; balanceHeight: number;
  /** Where this block's own balance point is from its middle, when parts have been moved. */
  offForward?: number; offLeft?: number;
}
export interface Electric {
  packV: number; packResistance: number; resistance: number; turnVoltage: number; turnForce: number;
  freeCurrent: number; wheelRadius: number; idleCurrent: number; minV: number; calibratedV: number;
  /** Motors on each side, when more than one. */
  motors?: number;
}
export interface RobotInfo {
  mass: number; balanceHeight: number; balanceForward: number; balanceLeft: number;
  /** Where the distance sensor looks from, when it has been moved. */
  sensorMount?: Mount;
  /** What a short-range sensor reports when nothing is near. */
  sensorFar?: number;
  scrub?: number; grip?: number; servo?: boolean; line?: boolean;
  /** Resistance to spinning on the spot, rocking forward or back, and rocking sideways, about the balance point (kg·m²). */
  inertia: number; rockInertia: number; rollInertia: number;
  trackWidth: number; wheelBase: number; wheelRadius: number;
  width: number; chassisWidth: number; front: number; back: number; rects: Rect[]; blocks: Block[];
  support: { front: number; back: number; side: number };
  tipLimits: { braking: number; startingUp: number; turning: number };
  fallsOver: boolean;
  topSpeed: number; maxDrive: number; maxBrake: number;
  sensorRange: number; sensorDirections: Direction[];
  electric: Electric | null;
}

export interface Command { speed: number; turn: number }
export type Distances = Record<Direction, number>;
export interface Pose { x: number; y: number; cos: number; sin: number }

export type MotorEnd = { signal: ProgramUse } | { level: 0 | 1; out?: string } | null;
export type Drive = Record<Side, { a: MotorEnd; b: MotorEnd }>;
export interface Fault { code: string; params: Record<string, unknown>; stopsRun: boolean }
export interface Circuit { ready: boolean; faults: Fault[]; drive: Drive; sensorWorks: boolean; servoWorks: boolean; lineWorks: boolean }

export interface Issue { code: string; path: string; params: Record<string, unknown> }
export interface Warning { code: string; rule?: number | null; params?: Record<string, unknown> }

export type Outcome =
  | 'passed' | 'hit' | 'tipped' | 'stopped_outside_goal' | 'too_close' | 'out_of_time' | 'did_not_start' | 'kept_restarting' | 'fell';
export type Belief = 'brakes-always-work' | 'load-height-does-not-matter';

/** `x, y, z` is the middle of the chassis at floor level; `qx..qw` is the full 3D rotation. */
export interface Frame {
  t: number; x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number;
  /** Which step of a sequence is running. Left out otherwise. */
  step?: number;
  dir: number; speed: number; rule: number; surface: string; sensors: Distances | null; sliding: boolean;
  battery: number | null; chipOn: boolean | null; motors: Record<Side, number> | null;
}
export interface Cause { code: string; params: Record<string, unknown>; fix: 'rules' | 'robot' | 'place' | 'wiring' }
export interface Summary {
  outcome: Outcome; stop: { x: number; y: number; dir: number }; durationS: number; closestM: number; goalDistanceM: number;
}
export type RunOutput =
  | { ok: false; issues: Issue[] }
  | {
    ok: true; engine: string; warnings: Warning[]; frames: Frame[];
    result: Summary & { passed: boolean; cause: Cause | null };
    ghost: { belief: Belief; frames: Frame[]; result: Summary } | null;
    fingerprints: { scene: string; run: string };
  };

/** `edge` is the side of a ramp or platform. */
export interface Hit { type: 'wall' | 'box' | 'edge'; index: number | null; rect: Rect }
export interface Tip { during: 'braking' | 'startingUp' | 'turning' | 'standing'; neededMs2?: number; tipsAtMs2?: number }
/** Everything one run produces, before it is explained. */
export interface Run {
  outcome: Outcome; hit: Hit | null; tip: Tip | null; frames: Frame[];
  final: Pose & { dir: number };
  speed: number; rule: number;
  brakeStart: { x: number; y: number; speed: number; gapM: number | null; slid: boolean } | null;
  surface: { kind: string; grip: number };
  /** The last ramp the robot stood on: how steep, and what gravity did there. */
  ramp?: { deg: number; x: number; y: number; into: number } | null;
  durationS: number; closestM: number; goalDistanceM: number; fingerprint: string;
  wired: { wrong: Record<Side, boolean>; restarts: number; lowestV: number; highestA: number } | null;
}
