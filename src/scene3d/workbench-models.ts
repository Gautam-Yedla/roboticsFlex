// Procedural models and printed textures for the 3D wiring workbench.
// One unit is about 100 mm at true size; small boards are drawn 1.6x larger so pins can be clicked.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** A part and the points, in its own coordinates, where a jumper wire plugs in. */
export interface PartModel {
  group: THREE.Group;
  pins: Record<string, [number, number, number]>;
  /** Half width and half depth of the footprint. */
  half: [number, number];
}

const mat = (color: number, roughness = 0.5, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
const GOLD = () => mat(0xd9b45b, 0.28, 0.95);
const STEEL = () => mat(0xc9ced6, 0.3, 0.95);
const BLACK = () => mat(0x15171c, 0.55);

function add(
  g: THREE.Group, geo: THREE.BufferGeometry, material: THREE.Material | THREE.Material[],
  x: number, y: number, z: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

const rounded = (w: number, h: number, d: number, r: number) =>
  new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.05, h / 2.05, d / 2.05));
const box = (g: THREE.Group, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0.0008) =>
  add(g, rounded(w, h, d, r), m, x, y, z);
const cyl = (g: THREE.Group, radius: number, length: number, m: THREE.Material | THREE.Material[], x: number, y: number, z: number, axis: 'x' | 'y' | 'z' = 'y') => {
  const mesh = add(g, new THREE.CylinderGeometry(radius, radius, length, 36), m, x, y, z);
  if (axis === 'x') mesh.rotation.z = -Math.PI / 2;
  if (axis === 'z') mesh.rotation.x = Math.PI / 2;
  return mesh;
};

export function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function makeWoodTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 1024, (ctx) => {
    ctx.fillStyle = '#9c7249';
    ctx.fillRect(0, 0, 1024, 1024);
    // Fixed pseudo-random grain, the same on every visit.
    for (let i = 0; i < 420; i++) {
      const y = (i * 131) % 1024;
      ctx.strokeStyle = i % 3 ? 'rgba(104,66,34,0.16)' : 'rgba(255,226,186,0.14)';
      ctx.lineWidth = 1 + (i % 4);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(340, y + ((i * 7) % 23) - 11, 690, y - ((i * 13) % 29) + 14, 1024, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(70,42,20,0.35)';
    for (let x = 256; x < 1024; x += 256) ctx.fillRect(x, 0, 3, 1024);
  });
}

export function makeCuttingMatTexture(width: number, depth: number): THREE.CanvasTexture {
  const px = 2000;
  return canvasTexture(Math.round(width * px), Math.round(depth * px), (ctx) => {
    const { width: w, height: h } = ctx.canvas;
    ctx.fillStyle = '#2c5f55';
    ctx.fillRect(0, 0, w, h);
    for (let x = 30, i = 0; x <= w - 30; x += 20, i++) {
      ctx.fillStyle = i % 5 ? 'rgba(220,245,235,0.10)' : 'rgba(220,245,235,0.28)';
      ctx.fillRect(x, 30, 1.5, h - 60);
    }
    for (let y = 30, i = 0; y <= h - 30; y += 20, i++) {
      ctx.fillStyle = i % 5 ? 'rgba(220,245,235,0.10)' : 'rgba(220,245,235,0.28)';
      ctx.fillRect(30, y, w - 60, 1.5);
    }
    ctx.strokeStyle = 'rgba(220,245,235,0.5)';
    ctx.lineWidth = 3;
    ctx.strokeRect(30, 30, w - 60, h - 60);
  });
}

interface BoardPin { x: number; z: number; label: string; side: 'left' | 'right' | 'up' | 'down' }

/** A circuit board with its pin names printed beside the pins, and a header post on each pin. */
function board(g: THREE.Group, width: number, depth: number, color: string, pins: BoardPin[], title: string, titleZ: number): number {
  const px = 5200;
  const top = canvasTexture(Math.round(width * px), Math.round(depth * px), (ctx) => {
    const { width: w, height: h } = ctx.canvas;
    const at = (x: number, z: number): [number, number] => [(x + width / 2) * px, (z + depth / 2) * px];
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.13)';
    ctx.lineWidth = 3;
    for (const pin of pins) {
      const [x, y] = at(pin.x, pin.z);
      const midX = w / 2 + (x - w / 2) * 0.45;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(midX, y);
      ctx.lineTo(w / 2, y + (h / 2 - y) * 0.45);
      ctx.lineTo(w / 2, h / 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#d8b766';
    for (const pin of pins) {
      const [x, y] = at(pin.x, pin.z);
      ctx.beginPath();
      ctx.arc(x, y, 17, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f4f7f5';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 30px Arial, sans-serif';
    for (const pin of pins) {
      const [x, y] = at(pin.x, pin.z);
      ctx.textAlign = pin.side === 'left' ? 'left' : pin.side === 'right' ? 'right' : 'center';
      const dx = pin.side === 'left' ? 32 : pin.side === 'right' ? -32 : 0;
      const dy = pin.side === 'up' ? 42 : pin.side === 'down' ? -42 : 0;
      ctx.fillText(pin.label, x + dx, y + dy);
    }
    ctx.textAlign = 'center';
    ctx.font = 'bold 32px Arial, sans-serif';
    ctx.fillText(title, w / 2, at(0, titleZ)[1]);
  });
  const edge = mat(new THREE.Color(color).multiplyScalar(0.75).getHex(), 0.5);
  const face = new THREE.MeshStandardMaterial({ map: top, roughness: 0.48, metalness: 0.05 });
  const y = 0.008;
  add(g, new THREE.BoxGeometry(width, 0.003, depth), [edge, edge, face, edge, edge, edge], 0, y, 0);
  // Rubber feet keep the board off the mat.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.003, 0.0065, BLACK(), sx * (width / 2 - 0.006), 0.0033, sz * (depth / 2 - 0.006));
  const gold = GOLD();
  const plastic = BLACK();
  for (const pin of pins) {
    box(g, 0.0062, 0.0035, 0.0062, plastic, pin.x, y + 0.0032, pin.z);
    box(g, 0.0016, 0.008, 0.0016, gold, pin.x, y + 0.009, pin.z, 0.0003);
  }
  return y + 0.0015;
}

const pinMap = (pins: (BoardPin & { name: string })[], y: number): PartModel['pins'] =>
  Object.fromEntries(pins.filter((p) => p.name).map((p) => [p.name, [p.x, y, p.z]]));

/** A Pico-type board, 21 x 51 mm, with its USB socket at the far end. */
export function buildPicoBoard(servoPin = false): PartModel {
  const group = new THREE.Group();
  const width = 0.052;
  const depth = 0.108;
  const left = ['power', '', '3v3', '', 'p2', '', 'p4', '', 'p6', '', 'p8'];
  const right = ['gnd', '', 'p1', '', 'p3', '', 'p5', '', 'p7', '', servoPin ? 'p9' : ''];
  const names: Record<string, string> = { power: 'VSYS', '3v3': '3V3', gnd: 'GND' };
  const pins = [left, right].flatMap((column, side) => column.map((name, i) => ({
    name,
    x: (side ? 1 : -1) * 0.0215,
    z: -0.032 + i * 0.0078,
    label: names[name] ?? name.toUpperCase(),
    side: side ? 'right' as const : 'left' as const,
  })));
  const y = board(group, width, depth, '#1f7a45', pins, 'Pico', 0.05);
  box(group, 0.018, 0.007, 0.015, STEEL(), 0, y + 0.0035, -depth / 2 + 0.005, 0.0015);
  box(group, 0.012, 0.0032, 0.001, BLACK(), 0, y + 0.0038, -depth / 2 - 0.003);
  box(group, 0.008, 0.002, 0.008, STEEL(), 0, y + 0.001, -0.022);
  cyl(group, 0.0026, 0.003, mat(0xeeeeea, 0.4), 0, y + 0.003, -0.022);
  box(group, 0.017, 0.003, 0.017, mat(0x17191f, 0.35), 0, y + 0.0015, 0.004).rotation.y = Math.PI / 4;
  box(group, 0.008, 0.0028, 0.005, STEEL(), 0, y + 0.0014, 0.026);
  box(group, 0.004, 0.0015, 0.003, new THREE.MeshStandardMaterial({ color: 0x66ff88, emissive: 0x22cc55 }), -0.009, y + 0.001, -0.038);
  for (const [x, z] of [[-0.007, 0.018], [0.007, 0.018], [-0.007, -0.009], [0.007, -0.009], [0.008, 0.032]]) {
    box(group, 0.0042, 0.002, 0.0024, mat(0xa88a63, 0.45), x, y + 0.001, z);
  }
  return { group, pins: pinMap(pins, y + 0.011), half: [width / 2, depth / 2] };
}

/** A two-motor driver board: signals in on the left, motors out on the right. */
export function buildMotorDriverBoard(): PartModel {
  const group = new THREE.Group();
  const width = 0.072;
  const depth = 0.108;
  const pins = [
    ...['power', 'gnd', 'in1', 'in2', 'in3', 'in4'].map((name, i) => ({
      name, x: -0.031, z: -0.038 + i * 0.015,
      label: name === 'power' ? 'VM' : name === 'gnd' ? 'GND' : name.toUpperCase(),
      side: 'left' as const,
    })),
    ...['out1', 'out2', 'out3', 'out4'].map((name, i) => ({
      name, x: 0.027, z: -0.032 + i * 0.019 + (i > 1 ? 0.007 : 0),
      label: name.toUpperCase(), side: 'right' as const,
    })),
  ];
  const y = board(group, width, depth, '#a8262b', pins, 'MOTOR DRIVER', 0.046);
  // Screw terminals behind the motor outputs.
  for (const i of [0, 2]) {
    const z = (pins[6 + i].z + pins[7 + i].z) / 2;
    box(group, 0.01, 0.012, 0.034, mat(0x1f6fb8, 0.45), 0.0375, y + 0.006, z, 0.0015);
    for (const dz of [-0.0095, 0.0095]) cyl(group, 0.003, 0.001, STEEL(), 0.0375, y + 0.0122, z + dz);
  }
  box(group, 0.018, 0.004, 0.022, mat(0x17191f, 0.35), -0.002, y + 0.002, -0.004);
  cyl(group, 0.0075, 0.017, mat(0x23272f, 0.35, 0.2), 0, y + 0.0085, -0.036);
  cyl(group, 0.0073, 0.0012, STEEL(), 0, y + 0.0172, -0.036);
  for (const [x, z] of [[-0.01, 0.022], [0.006, 0.022], [-0.002, 0.032]]) {
    box(group, 0.0045, 0.002, 0.0026, mat(0xa88a63, 0.45), x, y + 0.001, z);
  }
  return { group, pins: pinMap(pins, y + 0.011), half: [width / 2 + 0.006, depth / 2] };
}

/** Four AA cells in a holder, with the two terminals on the right. */
export function buildBatteryPack(): PartModel {
  const group = new THREE.Group();
  const holder = mat(0x17191f, 0.6);
  const steel = STEEL();
  box(group, 0.104, 0.005, 0.122, holder, 0, 0.0025, 0, 0.002);
  for (const x of [-0.05, 0.05]) box(group, 0.005, 0.022, 0.122, holder, x, 0.013, 0);
  for (const z of [-0.059, 0.059]) box(group, 0.104, 0.018, 0.004, holder, 0, 0.011, z);
  const label = canvasTexture(512, 256, (ctx) => {
    ctx.fillStyle = '#d99a1e';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#17191f';
    ctx.fillRect(0, 0, 512, 44);
    ctx.fillRect(0, 212, 512, 44);
    ctx.font = 'bold 40px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.translate(256, 128);
    ctx.rotate(-Math.PI / 2);
    for (const dx of [-192, -64, 64, 192]) {
      ctx.save();
      ctx.rotate(Math.PI / 2);
      ctx.translate(dx, 0);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText('AA 1.5V', 0, 14);
      ctx.restore();
    }
  });
  const wrap = new THREE.MeshStandardMaterial({ map: label, roughness: 0.32, metalness: 0.25 });
  for (let i = 0; i < 4; i++) {
    const z = -0.0405 + i * 0.027;
    const flip = i % 2 ? -1 : 1;
    cyl(group, 0.012, 0.078, [wrap, steel, steel], 0, 0.018, z, 'x').rotation.z = (-Math.PI / 2) * flip;
    cyl(group, 0.004, 0.004, steel, flip * 0.041, 0.018, z, 'x');
    for (let turn = 0; turn < 3; turn++) {
      const ring = add(group, new THREE.TorusGeometry(0.006 - turn * 0.0011, 0.0007, 8, 20), steel, -flip * (0.0405 + turn * 0.0022), 0.018, z);
      ring.rotation.y = Math.PI / 2;
    }
  }
  const pins: PartModel['pins'] = {};
  for (const [name, z, color] of [['plus', -0.022, 0xc62828], ['minus', 0.022, 0x1b1e24]] as const) {
    box(group, 0.012, 0.006, 0.012, mat(color, 0.5), 0.058, 0.019, z, 0.0012);
    box(group, 0.0016, 0.008, 0.0016, GOLD(), 0.058, 0.025, z, 0.0003);
    pins[name] = [0.058, 0.027, z];
  }
  return { group, pins, half: [0.058, 0.061] };
}

/** An ultrasonic distance sensor, 45 x 20 mm, with its header along the right edge. */
export function buildUltrasonicSensor(): PartModel {
  const group = new THREE.Group();
  const width = 0.118;
  const depth = 0.074;
  const pins = ['power', 'gnd', 'trigger', 'echo'].map((name, i) => ({
    name, x: 0.052, z: -0.0225 + i * 0.015,
    label: ['VCC', 'GND', 'TRIG', 'ECHO'][i], side: 'right' as const,
  }));
  const y = board(group, width, depth, '#1c4f9c', pins, 'HC-SR04', 0.031);
  const mesh = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#2a2e35';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#9aa3ae';
    for (let x = 6; x < 256; x += 13) for (let z = 6; z < 256; z += 13) {
      ctx.beginPath();
      ctx.arc(x, z, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const grille = new THREE.MeshStandardMaterial({ map: mesh, roughness: 0.45, metalness: 0.7 });
  const can = STEEL();
  for (const x of [-0.035, 0.012]) {
    add(group, new THREE.CylinderGeometry(0.0205, 0.0205, 0.026, 40, 1, true), can, x, y + 0.013, -0.002);
    cyl(group, 0.0192, 0.022, [BLACK(), grille, BLACK()], x, y + 0.011, -0.002);
    add(group, new THREE.TorusGeometry(0.0196, 0.0017, 12, 40), can, x, y + 0.026, -0.002).rotation.x = Math.PI / 2;
  }
  box(group, 0.012, 0.006, 0.006, STEEL(), -0.012, y + 0.003, -0.029, 0.0028);
  return { group, pins: pinMap(pins, y + 0.011), half: [width / 2, depth / 2] };
}

/** A yellow gear motor along x, with its solder tabs at the back and its shaft towards +z. */
export function buildGearMotor(bracket = true): PartModel {
  const group = new THREE.Group();
  const axle = 0.034;
  const yellow = mat(0xf0c019, 0.35);
  const steel = STEEL();
  const copper = mat(0xc9793e, 0.35, 0.9);
  if (bracket) box(group, 0.07, axle - 0.01, 0.018, mat(0x3a4049, 0.5, 0.2), 0, (axle - 0.01) / 2, 0, 0.002);
  box(group, 0.064, 0.022, 0.026, yellow, 0, axle, 0, 0.006);
  box(group, 0.026, 0.028, 0.027, yellow, 0.014, axle, 0, 0.007);
  box(group, 0.008, 0.01, 0.022, yellow, 0.036, axle, 0, 0.002);
  for (const x of [-0.02, 0.004, 0.024]) cyl(group, 0.0025, 0.001, steel, x, axle + (x === -0.02 ? 0.0112 : 0.0142), 0.006);
  cyl(group, 0.011, 0.03, steel, -0.047, axle, 0, 'x');
  cyl(group, 0.0112, 0.006, mat(0xe9e4d6, 0.55), -0.065, axle, 0, 'x');
  cyl(group, 0.004, 0.014, mat(0xf2f1ec, 0.4), 0.014, axle, 0.018, 'z');

  const pins: PartModel['pins'] = {};
  for (const [name, z] of [['a', -0.0075], ['b', 0.0075]] as const) {
    box(group, 0.006, 0.009, 0.0018, copper, -0.07, axle + 0.004, z, 0.0004);
    add(group, new THREE.SphereGeometry(0.0028, 12, 10), steel, -0.07, axle + 0.009, z);
    pins[name] = [-0.07, axle + 0.009, z];
  }
  return { group, pins, half: [0.072, 0.042] };
}

/** Outer radius of the wheel drawn by buildWheel. */
export const WHEEL_MODEL_RADIUS = 0.0337;

/** A spoked wheel with a treaded tyre, its middle at the origin and its axle along z. */
export function buildWheel(): THREE.Group {
  const steel = STEEL();
  const yellow = mat(0xf0c019, 0.35);
  const rubber = mat(0x1a1c20, 0.92);
  const wheel = new THREE.Group();
  add(wheel, new THREE.TorusGeometry(0.0265, 0.0072, 16, 48), rubber, 0, 0, 0).scale.z = 1.25;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    box(wheel, 0.0035, 0.002, 0.016, rubber, Math.cos(a) * 0.0332, Math.sin(a) * 0.0332, 0).rotation.z = a + Math.PI / 2;
  }
  add(wheel, new THREE.TorusGeometry(0.0205, 0.0022, 10, 40), yellow, 0, 0, 0.006);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    box(wheel, 0.021, 0.005, 0.005, yellow, Math.cos(a) * 0.0105, Math.sin(a) * 0.0105, 0.004, 0.002).rotation.z = a;
  }
  cyl(wheel, 0.007, 0.018, yellow, 0, 0, 0, 'z');
  cyl(wheel, 0.0025, 0.002, steel, 0, 0, 0.01, 'z');
  return wheel;
}

/** A yellow gear motor on a bracket, wheel towards the front, solder tabs at the back. */
export function buildMotorWithWheel(): PartModel {
  const motor = buildGearMotor();
  const wheel = buildWheel();
  wheel.position.set(0.014, 0.034, 0.031);
  motor.group.add(wheel);
  return motor;
}

/** A small "something is near" module: one lamp, one eye. */
export function buildIrSensor(): PartModel {
  const group = new THREE.Group();
  const width = 0.094;
  const depth = 0.062;
  const pins = ['power', 'gnd', 'echo'].map((name, i) => ({
    name, x: 0.04, z: -0.015 + i * 0.015, label: ['VCC', 'GND', 'OUT'][i], side: 'right' as const,
  }));
  const y = board(group, width, depth, '#1f2937', pins, 'IR SENSOR', 0.025);
  for (const [x, color] of [[-0.028, 0xdbeafe], [-0.006, 0x111827]] as const) {
    cyl(group, 0.008, 0.016, mat(color, 0.2, 0.3), x, y + 0.008, -0.012);
    add(group, new THREE.SphereGeometry(0.008, 16, 12), mat(color, 0.15, 0.3), x, y + 0.016, -0.012);
  }
  return { group, pins: pinMap(pins, y + 0.011), half: [width / 2, depth / 2] };
}

/** A spinning laser scanner on a square board. */
export function buildLidarSensor(): PartModel {
  const group = new THREE.Group();
  const width = 0.104;
  const depth = 0.09;
  const pins = ['power', 'gnd', 'trigger', 'echo'].map((name, i) => ({
    name, x: 0.045, z: -0.0225 + i * 0.015, label: ['VCC', 'GND', 'RX', 'TX'][i], side: 'right' as const,
  }));
  const y = board(group, width, depth, '#334155', pins, 'LiDAR', 0.038);
  cyl(group, 0.03, 0.016, BLACK(), -0.012, y + 0.008, -0.004);
  cyl(group, 0.025, 0.018, mat(0x0f4c81, 0.18, 0.6), -0.012, y + 0.025, -0.004);
  cyl(group, 0.027, 0.005, BLACK(), -0.012, y + 0.0365, -0.004);
  return { group, pins: pinMap(pins, y + 0.011), half: [width / 2, depth / 2] };
}

/** A 9 g hobby servo with its three-way header. */
export function buildServo(): PartModel {
  const group = new THREE.Group();
  const blue = mat(0x2456c4, 0.4);
  box(group, 0.046, 0.04, 0.024, blue, 0, 0.02, 0, 0.003);
  box(group, 0.064, 0.005, 0.024, blue, 0, 0.033, 0, 0.001);
  cyl(group, 0.008, 0.01, mat(0xf2f1ec, 0.4), 0.011, 0.045, 0);
  box(group, 0.042, 0.003, 0.007, mat(0xf2f1ec, 0.4), 0.011, 0.051, 0);
  const pins: PartModel['pins'] = {};
  for (const [name, z, color] of [['power', -0.011, 0xc62828], ['gnd', 0, 0x5b3a1e], ['signal', 0.011, 0xf59e0b]] as const) {
    box(group, 0.007, 0.006, 0.007, mat(color, 0.5), -0.032, 0.008, z, 0.001);
    box(group, 0.0016, 0.008, 0.0016, GOLD(), -0.032, 0.014, z, 0.0003);
    pins[name] = [-0.032, 0.016, z];
  }
  return { group, pins, half: [0.036, 0.016] };
}

/** Two downward eyes on a narrow board. */
export function buildLineSensor(): PartModel {
  const group = new THREE.Group();
  const width = 0.07;
  const depth = 0.1;
  const pins = ['power', 'gnd', 'left', 'right'].map((name, i) => ({
    name, x: 0.028, z: -0.027 + i * 0.018, label: ['VCC', 'GND', 'L', 'R'][i], side: 'right' as const,
  }));
  const y = board(group, width, depth, '#111827', pins, 'LINE', 0.043);
  for (const z of [-0.022, 0.022]) {
    box(group, 0.014, 0.008, 0.02, mat(0x0b0d12, 0.3), -0.02, y + 0.004, z, 0.001);
    for (const dz of [-0.005, 0.005]) {
      add(group, new THREE.SphereGeometry(0.0035, 12, 10), mat(dz < 0 ? 0xdbeafe : 0x1e293b, 0.15, 0.3), -0.02, y + 0.008, z + dz);
    }
  }
  return { group, pins: pinMap(pins, y + 0.011), half: [width / 2, depth / 2] };
}
