// The robot must drive through the user's own wires, and a fault must get the right reason.

import { assert, beforeAll, test } from 'vitest';

import { catalogue } from '../../parts/catalogue';
import { starters } from '../../parts/places';
import { wiringGuide, workshop, workshopStarters } from '../../parts/workshop';
import { checkScene, checkWiring, initEngine, runScene, validateScene } from '../../engine/index';
import type { Scene, Wire } from '../../engine/index';

beforeAll(initEngine);

// Tests edit scenes freely, so without type checks.
type Loose = any;

const scene = (edit: (s: Loose) => void = () => {}): Scene => {
  const s: Loose = structuredClone(workshopStarters.empty);
  s.robot.wires = structuredClone(wiringGuide);
  edit(s);
  return s;
};
const run = (edit?: (s: Loose) => void) => {
  const output = runScene(scene(edit), catalogue);
  if (!output.ok) assert.fail(JSON.stringify(output.issues));
  return output;
};
const cause = (edit: (s: Loose) => void) => run(edit).result.cause;

/** Moves the far end of guide wires: { 'driver.out1': 'motorLeft.b' } means out1 now goes to motorLeft.b. */
const rewire = (s: Loose, changes: Record<string, string>) => {
  s.robot.wires = s.robot.wires.map(([from, to]: Wire) => (from.startsWith('battery') ? [from, to] : [from, changes[from] ?? to]));
};
const remove = (s: Loose, ...ends: string[]) => {
  s.robot.wires = s.robot.wires.filter((w: Wire) => !ends.includes(w[1]));
};
const swapLeft = { 'driver.out1': 'motorLeft.b', 'driver.out2': 'motorLeft.a' };
const swapRight = { 'driver.out3': 'motorRight.b', 'driver.out4': 'motorRight.a' };

// --- Correct wiring ---

test('a correctly wired robot drives to the goal without slipping, restarting or tipping', () => {
  const { result, frames, warnings } = run();
  assert.ok(result.passed);
  assert.deepEqual(warnings, []);
  assert.ok(frames.every((f) => f.chipOn && !f.sliding));
  assert.deepEqual(checkWiring(scene(), catalogue), { ready: true, faults: [] });
});

test('steady speed matches a hand calculation of the circuit', () => {
  const { frames } = run();
  const motor = workshop.motor.gear;
  const pack = workshop.battery.aaFresh;
  const ohms = 4 + 0.5;
  const k = (6 - 0.16 * 4) / 26.18; // volts per rad/s
  const power = (k * (0.5 / 0.0325) + 0.16 * ohms) / 6; // what the program sets for 0.5 m/s
  const amps = motor.freeCurrent; // at a steady speed the motors only overcome their own friction
  const volts = pack.voltage - pack.resistance * (0.05 + 2 * power * amps);
  const expected = ((power * volts - amps * ohms) / k) * 0.0325;
  const fastest = Math.max(...frames.map((f) => f.speed));
  assert.ok(Math.abs(fastest - expected) < 0.003, `${fastest} should be ${expected}`);
});

test('the order of wires and the direction they were drawn in do not matter', () => {
  const other = run((s) => { s.robot.wires = s.robot.wires.map(([a, b]: Wire) => [b, a]).reverse(); });
  assert.strictEqual(other.fingerprints.run, run().fingerprints.run);
});

test('two swaps that cancel out are not a fault', () => {
  const both = (s: Loose) => rewire(s, { ...swapLeft, 'chip.p1': 'driver.in2', 'chip.p2': 'driver.in1' });
  assert.ok(run(both).result.passed);
  assert.deepEqual(checkWiring(scene(both), catalogue).faults, []);
});

// --- The mistakes promised in docs/05-virtual-workshop-plan.md ---

test('swapped left motor wires: it spins, and the left motor is named', () => {
  const { result, frames, ghost } = run((s) => rewire(s, swapLeft));
  assert.deepEqual(result.cause, { code: 'MOTOR_BACKWARDS', params: { motor: 'left' }, fix: 'wiring' });
  assert.ok(Math.abs(result.stop.x - 0.5) < 0.02, 'it stays where it started');
  assert.ok(new Set(frames.map((f) => Math.floor(f.dir))).size >= 6, 'it turns all the way round');
  assert.strictEqual(ghost, null);
});

test('a missing ground names the part', () => {
  for (const part of ['chip', 'driver']) {
    const { result } = run((s) => remove(s, `${part}.gnd`));
    assert.strictEqual(result.outcome, 'did_not_start');
    assert.deepEqual(result.cause, { code: 'MISSING_GROUND', params: { part }, fix: 'wiring' });
  }
});

test('a motor straight on the chip asks for too much current', () => {
  const direct = cause((s) => {
    remove(s, 'motorLeft.a', 'motorLeft.b');
    s.robot.wires.push(['chip.p7', 'motorLeft.a'], ['chip.gnd', 'motorLeft.b']);
  });
  assert.strictEqual(direct!.code, 'MOTOR_ON_CHIP');
  const { neededA, maxA } = direct!.params as Record<string, number>;
  assert.ok(neededA > 10 * maxA);
});

test('a battery connected backwards never switches on', () => {
  const flip: Record<string, string> = { 'battery.plus': 'battery.minus', 'battery.minus': 'battery.plus' };
  const { result } = run((s) => { s.robot.wires = s.robot.wires.map(([a, b]: Wire) => [flip[a] ?? a, b]); });
  assert.strictEqual(result.outcome, 'did_not_start');
  assert.deepEqual(result.cause, { code: 'POWER_BACKWARDS', params: { part: 'battery', voltageV: 6 }, fix: 'wiring' });
});

test('a worn battery makes the chip restart; driving slower works', () => {
  const { result } = run((s) => { s.robot.battery = 'aaWorn'; });
  assert.strictEqual(result.outcome, 'kept_restarting');
  assert.strictEqual(result.cause!.code, 'BATTERY_TOO_WEAK');
  const { lowestV, neededV } = result.cause!.params as Record<string, number>;
  assert.ok(lowestV < neededV);
  assert.ok(run((s) => { s.robot.battery = 'aaWorn'; s.rules[1].do.speed = 0.3; }).result.passed);
});

test('a sensor on the battery stops working, so the robot hits the wall', () => {
  const { result, frames } = run((s) => { remove(s, 'sensor.power'); s.robot.wires.push(['battery.plus', 'sensor.power']); });
  assert.strictEqual(result.outcome, 'hit');
  assert.deepEqual(result.cause, {
    code: 'TOO_MUCH_VOLTAGE', params: { part: 'sensor', pin: 'sensor.power', givenV: 6, maxV: 5 }, fix: 'wiring',
  });
  assert.ok(frames.every((f) => f.sensors === null));
});

// --- Other faults ---

test('other wiring faults are named', () => {
  const code = (edit: (s: Loose) => void) => cause(edit)?.code;
  const add = (...wires: Wire[]) => (s: Loose) => { s.robot.wires.push(...wires); };
  assert.strictEqual(code((s) => { s.robot.wires = []; }), 'MISSING_POWER');
  assert.strictEqual(code(add(['battery.plus', 'battery.minus'])), 'SHORT_CIRCUIT');
  assert.strictEqual(code(add(['battery.plus', 'chip.p6'])), 'TOO_MUCH_VOLTAGE');
  assert.strictEqual(code(add(['chip.3v3', 'chip.gnd'])), 'OUTPUTS_JOINED');
  assert.strictEqual(code((s) => remove(s, 'motorLeft.a')), 'MOTOR_NOT_CONNECTED');
  assert.strictEqual(code((s) => remove(s, 'driver.in1')), 'SIGNAL_NOT_CONNECTED');
  assert.strictEqual(code((s) => remove(s, 'sensor.echo')), 'SENSOR_NOT_CONNECTED');
  assert.deepEqual(cause((s) => rewire(s, { ...swapLeft, ...swapRight }))!.params, { motor: 'both' });
  assert.strictEqual(
    code((s) => { remove(s, 'motorLeft.a', 'motorLeft.b'); add(['battery.plus', 'motorLeft.a'], ['battery.minus', 'motorLeft.b'])(s); }),
    'MOTOR_BYPASSES_DRIVER',
  );
  // Swapped sides only matter when the robot has to turn.
  assert.strictEqual(
    code((s) => {
      rewire(s, { 'driver.out1': 'motorRight.a', 'driver.out2': 'motorRight.b', 'driver.out3': 'motorLeft.a', 'driver.out4': 'motorLeft.b' });
      s.place.start.dir = 1;
      s.rules = [{ when: { type: 'otherwise' }, do: { type: 'goToGoal', speed: 0.4 } }];
    }),
    'MOTOR_ON_WRONG_SIDE',
  );
});

test('a fault that made no difference is not blamed', () => {
  // The "left back" wire is never used when driving forward; the dead sensor is the reason.
  assert.deepEqual(cause((s) => remove(s, 'driver.in2', 'sensor.echo'))!.params, { pin: 'sensor.echo' });
  // Here the only problem is the strict rule about distance.
  assert.strictEqual(cause((s) => { remove(s, 'driver.in2'); s.pass.minGap = 1; })!.code, 'TOO_CLOSE');
});

test('the starters: nothing wired, half wired, and a fault to find', () => {
  const codes = (s: Scene) => checkWiring(s, catalogue).faults.map((f) => f.code);
  assert.ok(codes(workshopStarters.empty).includes('MISSING_POWER'));
  assert.deepEqual(codes(workshopStarters.halfWired), ['MOTOR_NOT_CONNECTED', 'MOTOR_NOT_CONNECTED', 'SENSOR_NOT_CONNECTED']);
  assert.deepEqual(codes(workshopStarters.findTheFault), ['MOTOR_BACKWARDS']);
  for (const s of Object.values(workshopStarters)) assert.deepEqual(validateScene(s, catalogue).issues, []);
});

test('live checks do not give away a wiring fault', () => {
  assert.deepEqual(checkScene(workshopStarters.findTheFault, catalogue).warnings, []);
});

test('a card that looks sideways needs a sensor that does', () => {
  const s = scene((x) => { x.rules[0].when.dir = 'left'; });
  assert.deepEqual(checkScene(s, catalogue).warnings.map((w) => w.code), ['NEEDS_SENSOR']);
});

// --- Untrusted wiring ---

test('bad wires and mixed-up parts are refused', () => {
  const refused = (edit: (s: Loose) => void) => validateScene(scene(edit), catalogue).issues.map((i) => i.code);
  const wires = (value: unknown) => refused((s) => { s.robot.wires = value; });
  assert.deepEqual(wires([['battery.plus', 'chip.<img>']]), ['UNKNOWN_PIN']);
  assert.deepEqual(wires([['battery.plus', 'constructor']]), ['UNKNOWN_PIN']);
  assert.deepEqual(wires([['battery.plus']]), ['WRONG_TYPE']);
  assert.deepEqual(wires([['chip.p1', 'chip.p1']]), ['WIRE_TO_ITSELF']);
  assert.deepEqual(wires([['chip.p1', 'driver.in1'], ['driver.in1', 'chip.p1']]), ['WIRE_TWICE']);
  assert.deepEqual(wires(Array.from({ length: 41 }, () => ['chip.p1', 'driver.in1'])), ['TOO_MANY']);
  assert.deepEqual(refused((s) => { s.robot.sensors = []; }), Array(4).fill('UNKNOWN_PIN'));
  assert.deepEqual(refused((s) => { s.robot.motor = 'standard'; }), ['UNKNOWN_PART']);
  const ready: Loose = structuredClone(starters.kitchen);
  ready.robot.motor = 'gear';
  assert.deepEqual(validateScene(ready, catalogue).issues.map((i) => i.code), ['UNKNOWN_PART']);
});
