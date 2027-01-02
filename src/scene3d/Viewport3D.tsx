import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { heightAt } from '../engine/terrain';
import { downhillArrow, levelGround, makeObstacle, makeTape, makeTerrain, standOn, tilt } from './place-models';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Frame, RobotInfo, Scene } from '../engine/types';
import type { CameraMode, GroupGuess } from '../ui/types';
import { assemblyOf } from '../engine/assemble';
import { isWired } from '../engine/types';
import type { WiredRobot } from '../engine/types';
import { shapeOf } from '../ui/build/helpers';
import { buildRobot } from './build-models';

const PLAYER_COLORS = [0x2563eb, 0xdc2626, 0x16a34a, 0x9333ea];

function makeTileTexture(bg: string, line: string, size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = line;
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeSurfaceMaterial(kind: string, w: number, h: number): THREE.MeshStandardMaterial {
  if (kind === 'soapy' || kind === 'wet') {
    const tex = makeTileTexture(kind === 'soapy' ? '#bae6fd' : '#dbeafe', '#7dd3fc', 96);
    tex.repeat.set(Math.max(1, w * 2), Math.max(1, h * 2));
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.08, metalness: 0.12 });
  }
  if (kind === 'ice') {
    return new THREE.MeshStandardMaterial({ color: 0xa5f3fc, roughness: 0.05, metalness: 0.15 });
  }
  if (kind === 'measured') {
    const tex = makeTileTexture('#fef3c7', '#f59e0b', 64);
    tex.repeat.set(Math.max(1, w * 2), Math.max(1, h * 2));
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 });
  }
  const tex = makeTileTexture('#f8fafc', '#cbd5e1', 128);
  tex.repeat.set(Math.max(1, w * 2), Math.max(1, h * 2));
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
}

function buildBoxMesh(b: { x: number; y: number; w: number; h: number; kind: string; angle?: number }): THREE.Group {
  const g = new THREE.Group();
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;

  // The same models as the Place editor. They are made with Y up, so stand them up for this Z-up view.
  if (!['table', 'shelf', 'door'].includes(b.kind)) {
    const model = makeObstacle(b.kind, b.w, b.h);
    model.rotation.x = Math.PI / 2;
    g.add(model);
    g.position.set(cx, cy, 0);
    return g;
  }

  if (b.kind === 'table') {
    const topH = 0.06;
    const legH = 0.68;
    const wood = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.65 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.5 });

    const top = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, topH), wood);
    top.position.set(cx, cy, legH + topH / 2);
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);

    const legGeo = new THREE.CylinderGeometry(0.03, 0.03, legH, 10);
    legGeo.rotateX(Math.PI / 2);
    for (const dx of [-b.w / 2 + 0.06, b.w / 2 - 0.06]) {
      for (const dy of [-b.h / 2 + 0.06, b.h / 2 - 0.06]) {
        const leg = new THREE.Mesh(legGeo, metal);
        leg.position.set(cx + dx, cy + dy, legH / 2);
        leg.castShadow = true;
        g.add(leg);
      }
    }
    return g;
  }

  if (b.kind === 'shelf') {
    const height = 1.45;
    const wood = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, height), wood);
    frame.position.set(cx, cy, height / 2);
    frame.castShadow = true;
    frame.receiveShadow = true;
    g.add(frame);
    return g;
  }

  const height = b.kind === 'door' ? 1.9 : 0.75;
  const mat = new THREE.MeshStandardMaterial({
    color: b.kind === 'door' ? 0x64748b : 0x94a3b8,
    roughness: 0.6,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, height), mat);
  mesh.position.set(cx, cy, height / 2);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return g;
}

function buildRobotGroup(scene: Scene, info: RobotInfo, isGhost: boolean): {
  group: THREE.Group;
  rayLine: THREE.Line | null;
  slideRing: THREE.Mesh | null;
} {
  const group = new THREE.Group();
  // A workshop robot is drawn as it was built, so parts show where they were mounted.
  const built = isWired(scene.robot);
  const cBlock = built ? undefined : info.blocks.find((b) => b.part === 'chassis');
  const lBlock = info.blocks.find((b) => b.part === 'load');
  const wr = info.wheelRadius;

  const chassisMat = new THREE.MeshStandardMaterial({
    color: isGhost ? 0x8b5cf6 : 0x1e293b,
    transparent: isGhost,
    opacity: isGhost ? 0.38 : 1,
    roughness: 0.45,
    metalness: 0.25,
    wireframe: false,
  });

  if (cBlock) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(cBlock.length, cBlock.width, cBlock.height), chassisMat);
    deck.position.set(cBlock.forward, 0, cBlock.z);
    deck.castShadow = !isGhost;
    group.add(deck);

    // Front bumper
    const bumper = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, cBlock.width * 0.94, 0.03),
      new THREE.MeshStandardMaterial({
        color: isGhost ? 0xa78bfa : 0x0f172a,
        transparent: isGhost,
        opacity: isGhost ? 0.4 : 1,
      }),
    );
    bumper.position.set(cBlock.length / 2 + 0.012, 0, wr + 0.01);
    group.add(bumper);

    // Side LED accent strips
    if (!isGhost) {
      const ledMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
      for (const ySign of [-1, 1]) {
        const led = new THREE.Mesh(new THREE.BoxGeometry(cBlock.length * 0.65, 0.008, 0.012), ledMat);
        led.position.set(0, ySign * (cBlock.width / 2 + 0.003), cBlock.z);
        group.add(led);
      }
    }

    // Twin-eye ultrasonic sensor bracket (HC-SR04 style)
    if (scene.robot.sensors.length > 0) {
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(0.018, 0.09, 0.04),
        new THREE.MeshStandardMaterial({
          color: isGhost ? 0xc4b5fd : 0x1d4ed8,
          transparent: isGhost,
          opacity: isGhost ? 0.45 : 1,
        }),
      );
      const mount = info.sensorMount;
      const shiftX = mount ? mount.forward - cBlock.length / 2 : 0;
      const shiftY = mount?.left ?? 0;
      pcb.position.set(cBlock.length / 2 - 0.02 + shiftX, shiftY, cBlock.z + cBlock.height / 2 + 0.022);
      group.add(pcb);

      const eyeGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.022, 16);
      eyeGeo.rotateZ(Math.PI / 2);
      const eyeMat = new THREE.MeshStandardMaterial({
        color: isGhost ? 0xddd6fe : 0xe2e8f0,
        metalness: 0.6,
        roughness: 0.25,
        transparent: isGhost,
        opacity: isGhost ? 0.5 : 1,
      });
      for (const yOff of [-0.024, 0.024]) {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(cBlock.length / 2 - 0.005 + shiftX, shiftY + yOff, cBlock.z + cBlock.height / 2 + 0.024);
        group.add(eye);
      }
    }

    // Top controller housing
    const ctrlBox = new THREE.Mesh(
      new THREE.BoxGeometry(cBlock.length * 0.42, cBlock.width * 0.48, 0.024),
      new THREE.MeshStandardMaterial({
        color: isGhost ? 0x8b5cf6 : 0x065f46,
        transparent: isGhost,
        opacity: isGhost ? 0.4 : 1,
      }),
    );
    ctrlBox.position.set(-0.02, 0, cBlock.z + cBlock.height / 2 + 0.012);
    group.add(ctrlBox);
  }

  // Wheels (Z-up: cylinder axis along Y) + metallic hubs
  const wheelGeo = new THREE.CylinderGeometry(wr, wr, 0.036, 24);
  const hubGeo = new THREE.CylinderGeometry(wr * 0.52, wr * 0.52, 0.04, 16);
  const wheelMat = new THREE.MeshStandardMaterial({
    color: isGhost ? 0x6d28d9 : 0x0f172a,
    transparent: isGhost,
    opacity: isGhost ? 0.4 : 1,
    roughness: 0.9,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: isGhost ? 0xc4b5fd : 0x94a3b8,
    metalness: 0.55,
    roughness: 0.35,
    transparent: isGhost,
    opacity: isGhost ? 0.45 : 1,
  });
  for (const ySign of built ? [] : [-1, 1]) {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.position.set(0, ySign * (info.trackWidth / 2), wr);
    wheel.castShadow = !isGhost;
    group.add(wheel);

    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.position.set(0, ySign * (info.trackWidth / 2), wr);
    group.add(hub);
  }

  if (built) {
    const model = buildRobot(shapeOf(scene, assemblyOf(scene.robot as WiredRobot)));
    model.rotation.x = Math.PI / 2;
    if (isGhost) {
      const ghostly = new THREE.MeshStandardMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.38 });
      model.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = ghostly; });
    }
    group.add(model);
  }

  if (!built && lBlock && scene.robot.load) {
    const deckTop = cBlock ? cBlock.z + cBlock.height / 2 : wr * 2;
    const loadBottom = lBlock.z - lBlock.height / 2;
    if (loadBottom > deckTop + 0.01) {
      const strutH = loadBottom - deckTop;
      const strutGeo = new THREE.CylinderGeometry(0.014, 0.014, strutH, 8);
      strutGeo.rotateX(Math.PI / 2);
      const strutMat = new THREE.MeshStandardMaterial({
        color: isGhost ? 0x8b5cf6 : 0x64748b,
        transparent: isGhost,
        opacity: isGhost ? 0.38 : 1,
        metalness: 0.5,
      });
      for (const dx of [-0.08, 0.08]) {
        const strut = new THREE.Mesh(strutGeo, strutMat);
        strut.position.set(lBlock.forward + dx, 0, deckTop + strutH / 2);
        group.add(strut);
      }
    }

    const loadMesh = new THREE.Mesh(
      new THREE.BoxGeometry(lBlock.length, lBlock.width, lBlock.height),
      new THREE.MeshStandardMaterial({
        color: isGhost ? 0xa78bfa : 0xf59e0b,
        transparent: isGhost,
        opacity: isGhost ? 0.42 : 1,
        roughness: 0.45,
      }),
    );
    loadMesh.position.set(lBlock.forward, 0, lBlock.z);
    loadMesh.castShadow = !isGhost;
    group.add(loadMesh);
  }

  let rayLine: THREE.Line | null = null;
  let slideRing: THREE.Mesh | null = null;
  if (!isGhost) {
    const rayGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(info.front, 0, wr + 0.06),
      new THREE.Vector3(info.front + 1, 0, wr + 0.06),
    ]);
    rayLine = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: 0x10b981 }));
    rayLine.visible = false;
    group.add(rayLine);

    slideRing = new THREE.Mesh(
      new THREE.RingGeometry(info.width * 0.58, info.width * 0.68, 28),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide }),
    );
    slideRing.position.set(0, 0, 0.012);
    slideRing.visible = false;
    group.add(slideRing);
  }

  return { group, rayLine, slideRing };
}

interface Viewport3DProps {
  scene: Scene;
  robotInfo: RobotInfo | null;
  frame: Frame | null;
  ghostFrame: Frame | null;
  guesses: GroupGuess[];
  cameraMode: CameraMode;
  zoom: number;
  interactivePredict: boolean;
  onFloorTap?: (x: number, y: number) => void;
}

export function Viewport3D({
  scene,
  robotInfo,
  frame,
  ghostFrame,
  guesses,
  cameraMode,
  zoom,
  interactivePredict,
  onFloorTap,
}: Viewport3DProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [webglError, setWebglError] = useState(false);
  const [aspect, setAspect] = useState(1);

  const threeRef = useRef<{
    renderer: THREE.WebGLRenderer;
    threeScene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    worldRoot: THREE.Group;
    staticGroup: THREE.Group;
    pinsGroup: THREE.Group;
    robotGroup: THREE.Group;
    ghostGroup: THREE.Group;
    rayLine: THREE.Line | null;
    slideRing: THREE.Mesh | null;
  } | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const initW = host.clientWidth || 360;
    const initH = host.clientHeight || 360;
    setAspect(initW / initH);
    renderer.setSize(initW, initH);
    host.appendChild(renderer.domElement);

    const threeScene = new THREE.Scene();
    threeScene.background = new THREE.Color(0xdbeafe);

    const camera = new THREE.PerspectiveCamera(45, initW / initH, 0.1, 100);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;

    threeScene.add(new THREE.HemisphereLight(0xffffff, 0x94a3b8, 0.75));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.0);
    keyLight.position.set(5, 8, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    threeScene.add(keyLight);

    // Z-up worldRoot so engine (x, y, z) & (qx, qy, qz, qw) map 1:1
    const worldRoot = new THREE.Group();
    worldRoot.rotation.x = -Math.PI / 2;
    threeScene.add(worldRoot);

    const staticGroup = new THREE.Group();
    const pinsGroup = new THREE.Group();
    const ghostGroup = new THREE.Group();
    const robotGroup = new THREE.Group();
    // Everything that stands on the floor leans together when the floor slopes.
    const floorGroup = new THREE.Group();
    floorGroup.add(staticGroup, pinsGroup, ghostGroup, robotGroup);
    worldRoot.add(floorGroup);

    threeRef.current = {
      renderer, threeScene, camera, controls, worldRoot,
      staticGroup, pinsGroup, robotGroup, ghostGroup,
      rayLine: null, slideRing: null,
    };

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(threeScene, camera);
    };
    animate();

    const onResize = () => {
      if (!host) return;
      const w = host.clientWidth || 360;
      const h = host.clientHeight || 360;
      const nextAspect = w / h;
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      setAspect(nextAspect);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === host) host.removeChild(renderer.domElement);
      threeRef.current = null;
    };
  }, []);

  // Rebuild room, patches, furniture, and robot meshes when scene/robotInfo changes
  useEffect(() => {
    const ctx = threeRef.current;
    if (!ctx) return;
    ctx.staticGroup.clear();
    const floorGroup = ctx.staticGroup.parent!;
    tilt(floorGroup, scene.place, true);
    const level = floorGroup.parent!;
    level.children.filter((c) => c.userData.levelGround).forEach((c) => level.remove(c));
    const ground = levelGround(scene.place, true);
    if (ground) {
      ground.userData.levelGround = true;
      level.add(ground);
    }
    const arrow = downhillArrow(scene.place, true);
    if (arrow) ctx.staticGroup.add(arrow);
    ctx.robotGroup.clear();
    ctx.ghostGroup.clear();
    ctx.rayLine = null;
    ctx.slideRing = null;

    const { place } = scene;
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(place.w, place.h, 0.04),
      makeSurfaceMaterial(place.surface, place.w, place.h),
    );
    floor.position.set(place.w / 2, place.h / 2, -0.02);
    floor.receiveShadow = true;
    ctx.staticGroup.add(floor);

    // Low room perimeter walls
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });
    const wallH = 0.22;
    const wallT = 0.06;
    const walls = [
      { x: place.w / 2, y: -wallT / 2, w: place.w + wallT * 2, h: wallT },
      { x: place.w / 2, y: place.h + wallT / 2, w: place.w + wallT * 2, h: wallT },
      { x: -wallT / 2, y: place.h / 2, w: wallT, h: place.h },
      { x: place.w + wallT / 2, y: place.h / 2, w: wallT, h: place.h },
    ];
    for (const wl of walls) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(wl.w, wl.h, wallH), wallMat);
      m.position.set(wl.x, wl.y, wallH / 2);
      m.castShadow = true;
      m.receiveShadow = true;
      ctx.staticGroup.add(m);
    }

    for (const s of place.surfaces) {
      const patch = new THREE.Mesh(
        new THREE.BoxGeometry(s.w, s.h, 0.008),
        makeSurfaceMaterial(s.kind, s.w, s.h),
      );
      patch.position.set(s.x + s.w / 2, s.y + s.h / 2, 0.004);
      patch.receiveShadow = true;
      ctx.staticGroup.add(patch);
    }

    for (const piece of place.terrain ?? []) {
      const model = makeTerrain(piece);
      model.rotation.x = Math.PI / 2;
      model.position.set(piece.x + piece.w / 2, piece.y + piece.h / 2, 0);
      ctx.staticGroup.add(model);
    }

    for (const b of place.boxes) {
      const mesh = buildBoxMesh(b);
      mesh.position.z += heightAt(place, b.x + b.w / 2, b.y + b.h / 2);
      if (b.angle) {
        // Turn about the middle of the box, whichever way the mesh was laid out.
        const pivot = new THREE.Group();
        const middle = new THREE.Vector3(b.x + b.w / 2, b.y + b.h / 2, 0);
        pivot.position.copy(middle);
        pivot.rotation.z = b.angle;
        mesh.position.x -= middle.x;
        mesh.position.y -= middle.y;
        pivot.add(mesh);
        ctx.staticGroup.add(pivot);
      } else {
        ctx.staticGroup.add(mesh);
      }
    }

    for (const t of place.tape ?? []) {
      const strip = makeTape(t.w, t.h);
      strip.rotation.order = 'ZXY';
      strip.rotation.set(Math.PI / 2, 0, t.angle ?? 0);
      strip.position.set(t.x + t.w / 2, t.y + t.h / 2, heightAt(place, t.x + t.w / 2, t.y + t.h / 2) + 0.006);
      ctx.staticGroup.add(strip);
    }

    // Glowing goal pad
    const goalPad = new THREE.Mesh(
      new THREE.CylinderGeometry(place.goal.r, place.goal.r, 0.012, 32),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, transparent: true, opacity: 0.45, roughness: 0.3 }),
    );
    goalPad.rotation.x = Math.PI / 2;
    goalPad.position.set(place.goal.x, place.goal.y, heightAt(place, place.goal.x, place.goal.y) + 0.007);
    ctx.staticGroup.add(goalPad);

    if (robotInfo) {
      const built = buildRobotGroup(scene, robotInfo, false);
      ctx.robotGroup.add(built.group);
      ctx.rayLine = built.rayLine;
      ctx.slideRing = built.slideRing;

      const ghost = buildRobotGroup(scene, robotInfo, true);
      ctx.ghostGroup.add(ghost.group);
    }
  }, [scene, robotInfo]);

  // Update robot + ghost poses
  useEffect(() => {
    const ctx = threeRef.current;
    if (!ctx) return;

    // Frames are on the floor plan; ramps and platforms lift and lean the robot here.
    const place3d = (group: THREE.Group, f: { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number }) => {
      group.position.set(f.x, f.y, f.z);
      group.quaternion.set(f.qx, f.qy, f.qz, f.qw);
      if (!scene.place.terrain) return;
      const heading = Math.atan2(2 * (f.qw * f.qz + f.qx * f.qy), 1 - 2 * (f.qy * f.qy + f.qz * f.qz));
      const { height, lean } = standOn(scene.place, f.x, f.y, heading, robotInfo?.wheelBase ?? 0.3, robotInfo?.trackWidth ?? 0.3);
      group.position.z += height;
      group.quaternion.premultiply(lean);
    };

    if (frame) {
      place3d(ctx.robotGroup, frame);
      if (ctx.slideRing) ctx.slideRing.visible = frame.sliding;
      if (ctx.rayLine && frame.sensors && robotInfo) {
        const facing = robotInfo.sensorDirections.includes('front') ? 'front' : robotInfo.sensorDirections[0];
        const dist = frame.sensors[facing];
        const [dx, dy] = facing === 'left' ? [0, 1] : facing === 'right' ? [0, -1] : [1, 0];
        const mount = robotInfo.sensorMount;
        const fromX = mount ? mount.forward : robotInfo.front;
        const fromY = mount?.left ?? 0;
        ctx.rayLine.visible = true;
        const pos = ctx.rayLine.geometry.getAttribute('position') as THREE.BufferAttribute;
        pos.setXYZ(0, fromX, fromY, robotInfo.wheelRadius + 0.06);
        pos.setXYZ(1, fromX + dx * dist, fromY + dy * dist, robotInfo.wheelRadius + 0.06);
        pos.needsUpdate = true;
        (ctx.rayLine.material as THREE.LineBasicMaterial).color.setHex(dist < 0.4 ? 0xef4444 : 0x10b981);
      } else if (ctx.rayLine) {
        ctx.rayLine.visible = false;
      }
    } else {
      const { start } = scene.place;
      place3d(ctx.robotGroup, { x: start.x, y: start.y, z: 0, qx: 0, qy: 0, qz: Math.sin(start.dir / 2), qw: Math.cos(start.dir / 2) });
      if (ctx.slideRing) ctx.slideRing.visible = false;
      if (ctx.rayLine) ctx.rayLine.visible = false;
    }

    ctx.ghostGroup.visible = Boolean(ghostFrame);
    if (ghostFrame) {
      place3d(ctx.ghostGroup, ghostFrame);
    }
  }, [frame, ghostFrame, scene, robotInfo]);

  // Update prediction pins
  useEffect(() => {
    const ctx = threeRef.current;
    if (!ctx) return;
    ctx.pinsGroup.clear();
    for (const g of guesses) {
      const pin = new THREE.Mesh(
        new THREE.ConeGeometry(0.06, 0.28, 12),
        new THREE.MeshStandardMaterial({ color: PLAYER_COLORS[g.playerIndex % PLAYER_COLORS.length] }),
      );
      pin.rotation.x = -Math.PI / 2;
      pin.position.set(g.x, g.y, 0.14);
      ctx.pinsGroup.add(pin);
    }
  }, [guesses]);

  // Update camera for Top / Orbit (does NOT depend on `frame` so Orbit never jumps during playback)
  useEffect(() => {
    const ctx = threeRef.current;
    if (!ctx || cameraMode === 'side') return;
    const { camera, controls } = ctx;
    const { place } = scene;
    const cx = place.w / 2;
    const cz = -place.h / 2;
    const tanHalfV = Math.tan((45 * Math.PI) / 360);
    const tanHalfH = tanHalfV * Math.max(0.5, aspect);
    const fitDist = Math.max((place.w / 2) / tanHalfH, (place.h / 2) / tanHalfV) * 1.25;
    const span = fitDist / zoom;

    controls.enabled = cameraMode === 'orbit';
    if (cameraMode === 'top') {
      camera.position.set(cx, span * 0.92, cz + span * 0.42);
      controls.target.set(cx, 0, cz);
    } else {
      camera.position.set(cx - span * 0.45, span * 0.65, cz + span * 0.78);
      controls.target.set(cx, 0, cz);
    }
    controls.update();
  }, [cameraMode, zoom, scene, aspect]);

  // Side camera follows robot `frame`
  useEffect(() => {
    const ctx = threeRef.current;
    if (!ctx || cameraMode !== 'side') return;
    const { camera, controls } = ctx;
    const { place } = scene;
    controls.enabled = false;
    const rx = frame ? frame.x : place.start.x;
    const rz = frame ? -frame.y : -place.start.y;
    camera.position.set(rx, 0.65, rz + 1.7 / zoom);
    controls.target.set(rx, 0.28, rz);
    controls.update();
  }, [cameraMode, zoom, scene, frame]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactivePredict || !onFloorTap || !threeRef.current) return;
    const { renderer, camera } = threeRef.current;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, camera);
    // Worked out on the floor itself, which may be leaning. In its own space x, y are the room's.
    const floorGroup = threeRef.current.staticGroup.parent!;
    floorGroup.updateWorldMatrix(true, false);
    const ray = raycaster.ray.clone().applyMatrix4(floorGroup.matrixWorld.clone().invert());
    const hit = new THREE.Vector3();
    if (ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit)) {
      const engX = Math.max(0, Math.min(scene.place.w, Math.round(hit.x * 10) / 10));
      const engY = Math.max(0, Math.min(scene.place.h, Math.round(hit.y * 10) / 10));
      onFloorTap(engX, engY);
    }
  };

  if (webglError) {
    return (
      <div className="viewport-fallback" role="img" aria-label="3D Viewport">
        3D WebGL preview unavailable in this environment.
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      className={`viewport-3d ${interactivePredict || cameraMode === 'orbit' ? 'interactive' : ''}`}
      onPointerDown={handlePointerDown}
    />
  );
}
