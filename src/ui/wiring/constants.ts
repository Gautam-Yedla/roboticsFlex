/** The ready-made wiring exercises. */
export const WORKSHOP_STARTERS = ['empty', 'halfWired', 'findTheFault'] as const;

export type Mode = '3d' | 'schematic';
export type Tool = 'select' | 'draw' | 'delete' | 'route';
export const TOOLS: Tool[] = ['select', 'draw', 'delete', 'route'];
export type ColorMode = 'purpose' | 'each';
export type PinKind = 'power' | 'gnd' | 'digital' | 'pwm';
export const PIN_FILTERS = ['all', 'power', 'gnd', 'digital', 'pwm'] as const;
export type PinFilter = (typeof PIN_FILTERS)[number];

/** Colours by what a wire is for. */
export const PURPOSE_COLORS: Record<PinKind, string> = { power: '#dc2626', gnd: '#1e293b', digital: '#2563eb', pwm: '#9333ea' };
/** Colours that only tell one wire from the next. */
export const EACH_COLORS = ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#0891b2', '#db2777', '#65a30d', '#1e293b', '#f97316', '#4f46e5', '#0d9488'];

/** Parts in the order they are listed, with the build slot that fills each one. */
export const PARTS = [
  { key: 'chip', slot: 'board' },
  { key: 'driver', slot: 'driver' },
  { key: 'battery', slot: 'battery' },
  { key: 'sensor', slot: 'sensor' },
  { key: 'motorLeft', slot: 'motor' },
  { key: 'motorRight', slot: 'motor' },
  { key: 'servo', slot: 'servo' },
  { key: 'line', slot: 'line' },
] as const;
export type PartKey = (typeof PARTS)[number]['key'];

/** Which validation row each fault code belongs to. A code not listed goes to `other`. */
export const CHECK_ROWS = {
  power: ['SHORT_CIRCUIT', 'POWER_BACKWARDS', 'TOO_MUCH_VOLTAGE', 'MISSING_POWER'],
  ground: ['MISSING_GROUND'],
  motors: ['MOTOR_NOT_CONNECTED', 'MOTOR_BACKWARDS', 'MOTOR_ON_WRONG_SIDE', 'MOTOR_SIGNALS_MIXED', 'SIGNAL_NOT_CONNECTED', 'MOTOR_ENDS_JOINED', 'MOTOR_BYPASSES_DRIVER'],
  sensor: ['SENSOR_NOT_CONNECTED'],
  servo: ['SERVO_NOT_CONNECTED'],
  line: ['LINE_NOT_CONNECTED'],
  pins: ['OUTPUTS_JOINED', 'MOTOR_ON_CHIP'],
  other: [] as string[],
};
export type CheckRow = keyof typeof CHECK_ROWS;
