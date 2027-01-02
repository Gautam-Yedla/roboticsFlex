// Models for the Place editor. Y is up: engine (x, y) is drawn at (x, 0, -y).

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { heightAt } from '../engine/terrain';
import type { Place, Terrain } from '../engine/types';
import type { Selection } from '../ui/place/edit';

export interface RobotShape { length: number; width: number; sensor: boolean }

const mat = (color: number, roughness = 0.6, metalness = 0.05) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

function add(g: THREE.Object3D, geo: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

const box = (g: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0.012) =>
  add(g, new RoundedBoxGeometry(w, h, d, 2, Math.max(0.001, Math.min(r, w / 2.1, h / 2.1, d / 2.1))), m, x, y, z);

/** An obstacle of footprint w × d, centred on the origin. It fills the footprint, because the robot collides with all of it. */
export function makeObstacle(kind: string, w: number, d: number): THREE.Group {
  const g = new THREE.Group();
  const wood = mat(0xc98f4e, 0.75);
  const darkWood = mat(0x8a5a2b, 0.75);
  const steel = mat(0x4b5563, 0.45, 0.6);
  const legs = (height: number, size: number, m: THREE.Material) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, size, height, size, m, sx * (w / 2 - size / 2), height / 2, sz * (d / 2 - size / 2));
  };
  if (kind === 'table') {
    box(g, w, 0.06, d, wood, 0, 0.62, 0);
    legs(0.6, 0.06, darkWood);
  } else if (kind === 'chair') {
    box(g, w, 0.05, d, wood, 0, 0.34, 0);
    legs(0.32, 0.045, darkWood);
    box(g, 0.05, 0.38, d, darkWood, -w / 2 + 0.025, 0.55, 0);
  } else if (kind === 'shelf') {
    legs(1, 0.05, steel);
    for (const y of [0.14, 0.52, 0.94]) box(g, w, 0.04, d, steel, 0, y, 0);
    const along = w >= d;
    for (let i = 0; i < 6; i++) {
      const t = -0.32 + (i % 3) * 0.32;
      const size = Math.min(w, d) * 0.7;
      box(g, size, 0.2, size, wood, along ? t * w : 0, i < 3 ? 0.27 : 0.65, along ? 0 : t * d);
    }
  } else if (kind === 'cone') {
    const orange = mat(0xf97316, 0.5);
    const r = Math.min(w, d) / 2;
    box(g, w, 0.035, d, orange, 0, 0.018, 0);
    add(g, new THREE.CylinderGeometry(r * 0.16, r * 0.72, 0.42, 28), orange, 0, 0.24, 0);
    add(g, new THREE.CylinderGeometry(r * 0.38, r * 0.5, 0.08, 28), mat(0xffffff, 0.4), 0, 0.25, 0);
  } else if (kind === 'gate') {
    const along = w >= d;
    const long = along ? w : d;
    const yellow = mat(0xfacc15, 0.5);
    const put = (len: number, height: number, thick: number, m: THREE.Material, t: number, y: number) =>
      box(g, along ? len : thick, height, along ? thick : len, m, along ? t : 0, y, along ? 0 : t);
    for (const t of [-long / 2 + 0.05, long / 2 - 0.05]) put(0.1, 0.5, Math.min(w, d), steel, t, 0.25);
    for (const y of [0.14, 0.28, 0.42]) put(long - 0.1, 0.07, Math.min(w, d) * 0.4, yellow, 0, y);
  } else if (kind === 'wall') {
    box(g, w, 0.45, d, mat(0x6b7280, 0.85), 0, 0.225, 0);
  } else if (kind === 'door') {
    box(g, w, 1.1, d, mat(0x64748b, 0.6), 0, 0.55, 0);
  } else {
    const side = Math.min(0.5, Math.max(0.2, Math.min(w, d)));
    box(g, w, side, d, wood, 0, side / 2, 0);
    for (const y of [0.025, side - 0.025]) {
      for (const s of [-1, 1]) {
        box(g, w + 0.006, 0.05, 0.05, darkWood, 0, y, s * (d / 2 - 0.022));
        box(g, 0.05, 0.05, d + 0.006, darkWood, s * (w / 2 - 0.022), y, 0);
      }
    }
  }
  return g;
}

export function makeRobot({ length, width, sensor }: RobotShape): THREE.Group {
  const g = new THREE.Group();
  const r = Math.max(0.035, width * 0.16);
  box(g, length, 0.09, width * 0.8, mat(0x1f2a3d, 0.35, 0.3), 0, r + 0.035, 0, 0.03);
  box(g, length * 0.5, 0.025, width * 0.5, mat(0x15803d, 0.5), -length * 0.08, r + 0.093, 0);
  for (const s of [-1, 1]) {
    const wheel = add(g, new THREE.CylinderGeometry(r * 1.25, r * 1.25, width * 0.14, 28), mat(0x111318, 0.9), 0, r * 1.25, s * width * 0.45);
    wheel.rotation.x = Math.PI / 2;
    const hub = add(g, new THREE.CylinderGeometry(r * 0.6, r * 0.6, width * 0.15, 20), mat(0xcbd5e1, 0.35, 0.8), 0, r * 1.25, s * width * 0.45);
    hub.rotation.x = Math.PI / 2;
  }
  if (sensor) {
    box(g, 0.02, 0.07, width * 0.55, mat(0x1d4ed8, 0.4), length / 2, r + 0.08, 0);
    for (const s of [-1, 1]) {
      const eye = add(g, new THREE.CylinderGeometry(width * 0.08, width * 0.08, 0.03, 24), mat(0xd7dde5, 0.25, 0.85), length / 2 + 0.02, r + 0.08, s * width * 0.14);
      eye.rotation.z = Math.PI / 2;
    }
  }
  // The arrow on top shows which way the robot faces.
  const arrow = add(g, new THREE.ConeGeometry(width * 0.14, length * 0.3, 3), mat(0x2dd4bf, 0.4), length * 0.18, r + 0.112, 0);
  arrow.rotation.z = -Math.PI / 2;
  arrow.scale.x = 0.2;
  return g;
}

export function makeGoal(radius: number): THREE.Group {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(radius, radius, 0.008, 48), new THREE.MeshStandardMaterial({ color: 0x22c55e, transparent: true, opacity: 0.45 }), 0, 0.006, 0).castShadow = false;
  add(g, new THREE.TorusGeometry(radius, 0.012, 8, 56), mat(0x16a34a), 0, 0.012, 0).rotation.x = Math.PI / 2;
  add(g, new THREE.CylinderGeometry(0.01, 0.01, 0.46, 12), mat(0x334155, 0.4, 0.6), 0, 0.23, 0);
  box(g, 0.17, 0.11, 0.008, mat(0x0d9488), 0.09, 0.4, 0);
  return g;
}

/** A ramp (a wedge) or platform centred on the origin, Y up. A ramp climbs towards `dir`. */
export function makeTerrain(piece: Terrain): THREE.Group {
  const g = new THREE.Group();
  const deck = mat(0x8794a8, 0.75);
  const stripe = mat(0xfacc15, 0.5);
  if (piece.kind === 'platform') {
    box(g, piece.w, piece.rise, piece.h, deck, 0, piece.rise / 2, 0, 0.004);
    for (const z of [-1, 1]) box(g, piece.w, 0.006, 0.04, stripe, 0, piece.rise + 0.003, z * (piece.h / 2 - 0.02));
    for (const x of [-1, 1]) box(g, 0.04, 0.006, piece.h, stripe, x * (piece.w / 2 - 0.02), piece.rise + 0.003, 0);
    return g;
  }
  const sideways = Math.abs(Math.cos(piece.dir ?? 0)) < 0.5;
  const long = sideways ? piece.h : piece.w;
  const wide = sideways ? piece.w : piece.h;
  const side = new THREE.Shape();
  side.moveTo(-long / 2, 0);
  side.lineTo(long / 2, 0);
  side.lineTo(long / 2, piece.rise);
  side.closePath();
  const wedge = new THREE.Group();
  add(wedge, new THREE.ExtrudeGeometry(side, { depth: wide, bevelEnabled: false }), deck, 0, 0, -wide / 2);
  const angle = Math.atan(piece.rise / long);
  for (const z of [-1, 1]) {
    const edge = box(wedge, Math.hypot(long, piece.rise), 0.006, 0.04, stripe, 0, piece.rise / 2 + 0.003, z * (wide / 2 - 0.02));
    edge.rotation.z = angle;
  }
  wedge.rotation.y = piece.dir ?? 0;
  g.add(wedge);
  return g;
}

function makePatch(kind: string, w: number, d: number): THREE.Group {
  const g = new THREE.Group();
  const color = kind === 'soapy' ? 0x7dd3fc : kind === 'wet' ? 0x60a5fa : kind === 'ice' ? 0xcffafe : 0xfcd34d;
  const sheet = add(g, new THREE.BoxGeometry(w, 0.006, d), new THREE.MeshStandardMaterial({ color, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.65 }), 0, 0.003, 0);
  sheet.castShadow = false;
  if (kind === 'soapy') {
    const bubble = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.8 });
    for (let i = 0; i < 16; i++) {
      add(g, new THREE.SphereGeometry(0.014 + ((i * 7) % 5) * 0.005, 12, 10), bubble,
        (((i * 37) % 100) / 100 - 0.5) * w * 0.85, 0.012, (((i * 53) % 100) / 100 - 0.5) * d * 0.85);
    }
  }
  return g;
}

/**
 * Leans an object about the middle of the room, downhill side down.
 * `zUp` is for views whose floor is x, y; otherwise the floor is x, -z.
 */
export function tilt(target: THREE.Object3D, place: Place, zUp: boolean) {
  const { slope, w, h } = place;
  target.position.set(0, 0, 0);
  target.quaternion.identity();
  if (!slope) return;
  const across = [-Math.sin(slope.dir), Math.cos(slope.dir)];
  const axis = zUp ? new THREE.Vector3(across[0], across[1], 0) : new THREE.Vector3(across[0], 0, -across[1]);
  const centre = zUp ? new THREE.Vector3(w / 2, h / 2, 0) : new THREE.Vector3(w / 2, 0, -h / 2);
  target.quaternion.setFromAxisAngle(axis, (slope.deg * Math.PI) / 180);
  target.position.copy(centre).sub(centre.clone().applyQuaternion(target.quaternion));
}

/**
 * How a robot sits on ramps and platforms, for a Z-up view: its height, and the lean to add to its pose.
 */
export function standOn(place: Place, x: number, y: number, heading: number, long: number, wide: number) {
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  const at = (f: number, l: number) => heightAt(place, x + f * c - l * s, y + f * s + l * c);
  const pitch = Math.atan2(at(long / 2, 0) - at(-long / 2, 0), long);
  const roll = Math.atan2(at(0, wide / 2) - at(0, -wide / 2), wide);
  // Nose up is a turn about the robot's right-hand side; left up is a turn about its front.
  const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(s, -c, 0), pitch)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(c, s, 0), roll));
  return { height: heightAt(place, x, y), lean };
}

/** A level grid under a sloped floor, so the lean can be seen. Null for a level floor. */
export function levelGround(place: Place, zUp: boolean): THREE.GridHelper | null {
  if (!place.slope) return null;
  const size = Math.max(place.w, place.h) * 1.4;
  const drop = (size / 2) * Math.sin((place.slope.deg * Math.PI) / 180) + 0.1;
  const grid = new THREE.GridHelper(size, Math.round(size * 2), 0x64748b, 0x94a3b8);
  if (zUp) {
    grid.rotation.x = Math.PI / 2;
    grid.position.set(place.w / 2, place.h / 2, -drop);
  } else grid.position.set(place.w / 2, -drop, -place.h / 2);
  return grid;
}

/** An arrow painted on the floor, pointing downhill. */
export function downhillArrow(place: Place, zUp: boolean): THREE.ArrowHelper | null {
  if (!place.slope) return null;
  const x = Math.cos(place.slope.dir);
  const y = Math.sin(place.slope.dir);
  const long = Math.min(place.w, place.h) * 0.3;
  const from = [place.w / 2 - (x * long) / 2, place.h * 0.12 - (y * long) / 2];
  const dir = zUp ? new THREE.Vector3(x, y, 0) : new THREE.Vector3(x, 0, -y);
  const at = zUp ? new THREE.Vector3(from[0], from[1], 0.03) : new THREE.Vector3(from[0], 0.03, -from[1]);
  return new THREE.ArrowHelper(dir, at, long, 0xdc2626, long * 0.28, long * 0.16);
}

function tag(g: THREE.Object3D, sel: Selection) {
  g.traverse((o) => { o.userData.sel = sel; });
}

/** Floor, walls and everything in the room. Things that can be picked carry `userData.sel`. */
/** A strip of dark floor tape. */
export function makeTape(w: number, h: number): THREE.Group {
  const group = new THREE.Group();
  const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.006, h), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 }));
  strip.receiveShadow = true;
  group.add(strip);
  return group;
}

export function buildRoom(place: Place, robot: RobotShape, showGrid: boolean, step: number): THREE.Group {
  const root = new THREE.Group();
  const { w, h } = place;
  const floor = add(root, new THREE.BoxGeometry(w, 0.04, h), mat(0xc3cbd6, 0.8), w / 2, -0.02, -h / 2);
  floor.castShadow = false;
  if (showGrid) {
    const points: number[] = [];
    const gap = step >= 0.25 ? step : 0.5;
    for (let x = gap; x < w - 0.001; x += gap) points.push(x, 0.002, 0, x, 0.002, -h);
    for (let y = gap; y < h - 0.001; y += gap) points.push(0, 0.002, -y, w, 0.002, -y);
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    root.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x97a3b4 })));
  }
  const wall = mat(0x556173, 0.7);
  const stripe = mat(0xfacc15, 0.5);
  const T = 0.12;
  box(root, w + 2 * T, 0.26, T, wall, w / 2, 0.13, -h - T / 2);
  box(root, w + 2 * T, 0.12, T, wall, w / 2, 0.06, T / 2);
  for (const x of [-T / 2, w + T / 2]) {
    box(root, T, 0.26, h, wall, x, 0.13, -h / 2);
    for (const y of [0.2, 0.8]) box(root, T + 0.004, 0.06, 0.3, stripe, x, 0.22, -h * y);
  }

  place.tape?.forEach((t, index) => {
    const strip = makeTape(t.w, t.h);
    const [cx, cy] = [t.x + t.w / 2, t.y + t.h / 2];
    strip.position.set(cx, heightAt(place, cx, cy) + 0.004, -cy);
    strip.rotation.y = t.angle ?? 0;
    strip.traverse((o) => { o.userData.sel = { type: 'tape', index }; });
    root.add(strip);
  });

  place.surfaces.forEach((s, index) => {
    const patch = makePatch(s.kind, s.w, s.h);
    patch.position.set(s.x + s.w / 2, heightAt(place, s.x + s.w / 2, s.y + s.h / 2) + index * 0.0004, -(s.y + s.h / 2));
    tag(patch, { type: 'patch', index });
    root.add(patch);
  });
  place.terrain?.forEach((piece, index) => {
    const model = makeTerrain(piece);
    model.position.set(piece.x + piece.w / 2, 0, -(piece.y + piece.h / 2));
    tag(model, { type: 'terrain', index });
    root.add(model);
  });
  place.boxes.forEach((b, index) => {
    const item = makeObstacle(b.kind, b.w, b.h);
    item.position.set(b.x + b.w / 2, heightAt(place, b.x + b.w / 2, b.y + b.h / 2), -(b.y + b.h / 2));
    item.rotation.y = b.angle ?? 0;
    tag(item, { type: 'box', index });
    root.add(item);
  });
  const goal = makeGoal(place.goal.r);
  goal.position.set(place.goal.x, heightAt(place, place.goal.x, place.goal.y), -place.goal.y);
  tag(goal, { type: 'goal' });
  root.add(goal);
  const car = makeRobot(robot);
  car.position.set(place.start.x, heightAt(place, place.start.x, place.start.y), -place.start.y);
  car.rotation.y = place.start.dir;
  tag(car, { type: 'start' });
  root.add(car);
  const arrow = downhillArrow(place, false);
  if (arrow) root.add(arrow);
  tilt(root, place, false);
  return root;
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    for (const m of [mesh.material].flat()) {
      (m as THREE.MeshStandardMaterial | undefined)?.map?.dispose();
      m?.dispose();
    }
  });
}

/** Small pictures of models for the cards. Returns an empty list where WebGL is missing. */
export function renderThumbnails(makers: (() => THREE.Object3D)[], width: number, height: number): string[] {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return [];
  }
  renderer.setSize(width, height);
  const camera = new THREE.PerspectiveCamera(30, width / height, 0.01, 100);
  const pictures = makers.map((make) => {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x64748b, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(-2, 4, 3);
    scene.add(sun);
    const model = make();
    scene.add(model);
    const bounds = new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere());
    camera.position.copy(bounds.center).add(new THREE.Vector3(0.5, 0.75, 1).normalize().multiplyScalar(bounds.radius * 3.4));
    camera.lookAt(bounds.center);
    renderer.render(scene, camera);
    const url = renderer.domElement.toDataURL();
    disposeTree(model);
    return url;
  });
  renderer.dispose();
  renderer.forceContextLoss();
  return pictures;
}
