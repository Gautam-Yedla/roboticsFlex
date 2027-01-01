// Parts for the virtual workshop: small robots that the user wires. Data only, no code.
// Units: metres, kilograms, seconds, volts, amperes, ohms, newton metres.
//
// Parts are generic. Every entry has a `source`. DESIGN marks values we chose ourselves.
// Pins: `source` pushes a voltage out, `maxV` is the most voltage the pin survives,
// `maxA` the most current it can give, and `input` names the pin that controls a driver output.

const DESIGN = 'design value, not measured';
const CHIP = 'RP2350 datasheet, tables 1680 and 1683';
const DRIVER = 'Toshiba TB6612FNG datasheet, 2007-06-30, pages 3 and 4';
const AA = 'Energizer E91 datasheet: 1.5 V, 0.15 to 0.30 ohm (fresh), about 23 g a cell';

const signalPin = { source: true, maxV: 5.5, maxA: 0.012 };
const inputPin = { maxV: 5.5, maxA: 0.012 };

export const workshop = {
  chassis: {
    mini: { length: 0.2, width: 0.15, deckHeight: 0.06, trackWidth: 0.13, wheelBase: 0.1, mass: 0.25, balanceHeight: 0.035, source: DESIGN },
  },
  // mass: both wheels together.
  wheels: {
    mini: { radius: 0.0325, mass: 0.06, source: `65 mm wheel sold for this motor type (Adafruit); mass is a ${DESIGN}` },
  },
  // One gear motor. freeSpeed and freeCurrent: turning with nothing to push. stall: held still.
  motor: {
    gear: {
      voltage: 6, freeSpeed: 26.18, freeCurrent: 0.16, stallCurrent: 1.5, stallTorque: 0.0785, resistance: 4, mass: 0.0306,
      source: 'Adafruit 3777 at 6 V. Bench: 250 rpm and 0.16 A free, 1.5 A stalled. Product page: 0.8 kg cm stall, 30.6 g, and 200 rpm (we use the bench speed). Resistance is 6 V / 1.5 A',
      pins: { a: {}, b: {} },
    },
  },
  battery: {
    aaFresh: {
      voltage: 6, resistance: 0.9, mass: 0.092,
      source: `4 cells. ${AA}. We use 0.225 ohm a cell, the middle of the range`,
      pins: { plus: { source: true }, minus: { source: true } },
    },
    aaWorn: {
      voltage: 4.8, resistance: 3, mass: 0.092,
      source: `4 nearly empty cells. Voltage and resistance are ${DESIGN}s`,
      pins: { plus: { source: true }, minus: { source: true } },
    },
  },
  // A Pico-type chip on a board with its own voltage regulator.
  board: {
    basic: {
      mass: 0.02, minV: 3.5, signalVoltage: 3.3, idleCurrent: 0.05, calibratedV: 6,
      source: `Pins: ${CHIP}. Regulator (up to 12 V in, restarts below 3.5 V), idle current and mass are ${DESIGN}s`,
      pins: {
        power: { maxV: 12 },
        gnd: {},
        '3v3': { source: true, maxV: 3.63, maxA: 0.3 },
        p1: signalPin, p2: signalPin, p3: signalPin, p4: signalPin, p5: signalPin,
        p6: inputPin, p7: inputPin, p8: inputPin,
      },
      // The pins that the program uses.
      program: { leftForward: 'p1', leftBack: 'p2', rightForward: 'p3', rightBack: 'p4', trigger: 'p5', echo: 'p6' },
    },
  },
  // Two motors. Both inputs off means brake. The board handles standby and its own logic supply.
  driver: {
    dual: {
      mass: 0.01, resistance: 0.5,
      source: `Voltages and resistance: ${DRIVER}. Two inputs a motor with no extra control pins, and mass, are ${DESIGN}s`,
      pins: {
        power: { maxV: 13.5 },
        gnd: {},
        in1: { maxV: 5.5 }, in2: { maxV: 5.5 }, in3: { maxV: 5.5 }, in4: { maxV: 5.5 },
        out1: { source: true, input: 'in1' }, out2: { source: true, input: 'in2' },
        out3: { source: true, input: 'in3' }, out4: { source: true, input: 'in4' },
      },
    },
  },
  sensors: {
    echo: {
      range: 4, directions: ['front'], mass: 0.01,
      source: `SparkFun HC-SR04 (3.3 V version) datasheet: 3.3 to 5 V, 4 m. We treat its 15 degree beam as one line and ignore the 2 cm minimum. Mass is a ${DESIGN}`,
      pins: { power: { maxV: 5 }, gnd: {}, trigger: { maxV: 5 }, echo: { source: true, maxV: 5 } },
    },
  },
};

/** A complete, correct set of wires, in a good order for a guide. */
export const wiringGuide = [
  ['battery.plus', 'chip.power'],
  ['battery.minus', 'chip.gnd'],
  ['battery.plus', 'driver.power'],
  ['battery.minus', 'driver.gnd'],
  ['chip.p1', 'driver.in1'],
  ['chip.p2', 'driver.in2'],
  ['chip.p3', 'driver.in3'],
  ['chip.p4', 'driver.in4'],
  ['driver.out1', 'motorLeft.a'],
  ['driver.out2', 'motorLeft.b'],
  ['driver.out3', 'motorRight.a'],
  ['driver.out4', 'motorRight.b'],
  ['chip.3v3', 'sensor.power'],
  ['chip.gnd', 'sensor.gnd'],
  ['chip.p5', 'sensor.trigger'],
  ['chip.p6', 'sensor.echo'],
];

const firstDrive = (wires) => ({
  format: 'rf-scene', v: 2, engine: '0.1.0', seed: 1, mode: 'run',
  label: { words: [0, 0], number: 0, picture: 4 },
  robot: {
    body: 'wheels', chassis: 'mini', wheels: 'mini', motor: 'gear', battery: 'aaFresh', board: 'basic', driver: 'dual',
    sensors: ['echo'], load: null, wires,
  },
  place: {
    pack: 'workshop', gravity: 9.81, surface: 'dry', w: 2.4, h: 1.4, boxes: [], surfaces: [], people: [],
    start: { x: 0.5, y: 0.7, dir: 0 }, goal: { x: 2, y: 0.7, r: 0.15 },
  },
  // Drive forward and stop before the wall.
  rules: [
    { when: { type: 'near', dir: 'front', dist: 0.35 }, do: { type: 'stop' } },
    { when: { type: 'otherwise' }, do: { type: 'forward', speed: 0.5 } },
  ],
  pass: { timeLimit: 15, minGap: 0.05 },
});

const swapped = { 'driver.out1': 'motorLeft.b', 'driver.out2': 'motorLeft.a' };

/** Kept apart from `starters` until the workshop screens exist. */
export const workshopStarters = {
  /** Nothing is wired yet. */
  empty: firstDrive([]),
  /** Power and signals are done. The motors and the sensor are left for the user. */
  halfWired: firstDrive(wiringGuide.slice(0, 8)),
  /** Everything is wired, but the two wires of the left motor are swapped. */
  findTheFault: firstDrive(wiringGuide.map(([from, to]) => [from, swapped[from] || to])),
};
