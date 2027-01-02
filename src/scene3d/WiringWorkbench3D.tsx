import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Fault, Wire, WiredRobot } from '../engine/types';
import { TEXT } from '../i18n/en';
import type { ColorMode, Tool } from '../ui/wiring/constants';
import { linkedTo, wireColor, wireKey } from '../ui/wiring/helpers';
import {
  buildBatteryPack,
  buildMotorDriverBoard,
  buildMotorWithWheel,
  buildPicoBoard,
  buildUltrasonicSensor,
  buildIrSensor,
  buildLidarSensor,
  buildServo,
  buildLineSensor,
  makeCuttingMatTexture,
  makeWoodTexture,
} from './workbench-models';
import type { PartModel } from './workbench-models';

export type WorkbenchCameraPreset = 'perspective' | 'top' | 'front' | 'side';
/** Which way to look. `nonce` changes on every press, so the same button works again after orbiting. */
export interface WorkbenchView { preset: WorkbenchCameraPreset; zoom: number; nonce: number }
export type WireBends = Record<string, [number, number]>;

interface WiringWorkbench3DProps {
  robot: WiredRobot;
  pinNames: string[];
  selectedPin: string | null;
  selectedPart: string;
  faults: Fault[];
  showFaults: boolean;
  view: WorkbenchView;
  tool: Tool;
  colorMode: ColorMode;
  showWires: boolean;
  spinning: boolean;
  panning: boolean;
  /** How far each wire was dragged sideways. */
  bends: WireBends;
  onBend: (key: string, by: [number, number]) => void;
  onPinClick: (pinName: string) => void;
  onPartClick: (partKey: string) => void;
  onWireClick: (index: number) => void;
}

/** A jumper wire leaves its two pins upwards and sags between them. */
function makeWireCurve(p1: THREE.Vector3, p2: THREE.Vector3, idx: number, bend: [number, number] = [0, 0]): THREE.CubicBezierCurve3 {
  const rise = 0.032 + p1.distanceTo(p2) * 0.14 + (idx % 4) * 0.008;
  const side = new THREE.Vector3(p2.z - p1.z, 0, p1.x - p2.x).normalize().multiplyScalar(((idx % 5) - 2) * 0.009).add(new THREE.Vector3(bend[0], 0, bend[1]));
  const control = (from: THREE.Vector3, to: THREE.Vector3) =>
    from.clone().lerp(to, 0.14).add(side).setY(Math.max(p1.y, p2.y) + rise);
  return new THREE.CubicBezierCurve3(p1, control(p1, p2), control(p2, p1), p2);
}

/** How far above a pin the wire leaves its plug. */
const PLUG = 0.014;

/** Removes the group's meshes and frees what they hold. Wires are rebuilt on every move of a drag. */
function emptyGroup(group: THREE.Group) {
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    (o.material as THREE.Material).dispose();
  });
  group.clear();
}

export function WiringWorkbench3D(props: WiringWorkbench3DProps) {
  const { robot, pinNames, selectedPin, selectedPart, faults, showFaults, view, colorMode, showWires, spinning, panning, bends } = props;
  const hostRef = useRef<HTMLDivElement>(null);
  const [webglError, setWebglError] = useState(false);
  const [hoveredPin, setHoveredPin] = useState<string | null>(null);

  const propsRef = useRef(props);
  propsRef.current = props;
  const tipRef = useRef<HTMLDivElement>(null);
  const tipPin = useRef<string | null>(null);

  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    pinMeshes: Map<string, THREE.Mesh>;
    pinWorldPos: Map<string, THREE.Vector3>;
    wiresGroup: THREE.Group;
    previewGroup: THREE.Group;
    highlightRings: Map<string, THREE.Object3D>;
  } | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      setWebglError(true);
      return;
    }

    const w = host.clientWidth || 640;
    const h = host.clientHeight || 440;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.domElement.style.display = 'block';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9c7249);

    // Reflections make the metal and plastic read as real materials.
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    scene.environment = environment;
    scene.environmentIntensity = 0.6;

    const camera = new THREE.PerspectiveCamera(32, w / h, 0.02, 20);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2 - 0.12;
    controls.minDistance = 0.2;
    controls.maxDistance = 1.6;

    scene.add(new THREE.HemisphereLight(0xffffff, 0x6b4a30, 0.35));
    const sun = new THREE.DirectionalLight(0xfff4e2, 2.1);
    sun.position.set(-0.35, 0.75, 0.3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -0.5, right: 0.5, top: 0.4, bottom: -0.4, near: 0.2, far: 1.6 });
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = 0.0012;
    sun.shadow.radius = 4;
    scene.add(sun);

    const table = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 2.4),
      new THREE.MeshStandardMaterial({ map: makeWoodTexture(), roughness: 0.6 }),
    );
    table.rotation.x = -Math.PI / 2;
    table.position.y = -0.006;
    table.receiveShadow = true;
    scene.add(table);

    const mat = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.42),
      new THREE.MeshStandardMaterial({ map: makeCuttingMatTexture(0.62, 0.42), roughness: 0.85 }),
    );
    mat.rotation.x = -Math.PI / 2;
    mat.receiveShadow = true;
    scene.add(mat);

    const pinMeshes = new Map<string, THREE.Mesh>();
    const pinWorldPos = new Map<string, THREE.Vector3>();
    const highlightRings = new Map<string, THREE.Object3D>();

    // A soft glow around the pin in use, and a thin frame around the selected part.
    const addPin = (fullName: string, at: THREE.Vector3) => {
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.0062, 0.0011, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.set(at.x, at.y - 0.004, at.z);
      halo.visible = false;
      scene.add(halo);

      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.0074, 10, 10),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hit.position.copy(at);
      hit.userData = { pinName: fullName };
      scene.add(hit);

      pinMeshes.set(fullName, halo);
      pinWorldPos.set(fullName, at);
    };

    const place = (key: string, model: PartModel, x: number, z: number) => {
      model.group.position.set(x, 0, z);
      model.group.traverse((o) => { o.userData.partKey = key; });
      scene.add(model.group);
      for (const [name, [px, py, pz]] of Object.entries(model.pins)) {
        addPin(`${key}.${name}`, new THREE.Vector3(x + px, py, z + pz));
      }
      const [hw, hd] = model.half;
      const frame = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(
          [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([fx, fz]) => new THREE.Vector3(fx * 1.08, 0.001, fz * 1.08)),
        ),
        new THREE.LineBasicMaterial({ color: 0x8ff7e4 }),
      );
      frame.position.set(x, 0, z);
      frame.visible = false;
      scene.add(frame);
      highlightRings.set(key, frame);
    };

    place('battery', buildBatteryPack(), -0.215, -0.085);
    const eyes = { ir: buildIrSensor, lidar: buildLidarSensor }[robot.sensors[0]] ?? buildUltrasonicSensor;
    place('sensor', eyes(), -0.21, 0.095);
    place('chip', buildPicoBoard(Boolean(robot.servo)), -0.04, 0.01);
    if (robot.servo) place('servo', buildServo(), -0.085, 0.14);
    if (robot.line) place('line', buildLineSensor(), 0.065, 0.12);
    place('driver', buildMotorDriverBoard(), 0.085, -0.02);
    place('motorLeft', buildMotorWithWheel(), 0.222, -0.095);
    place('motorRight', buildMotorWithWheel(), 0.222, 0.085);

    const wiresGroup = new THREE.Group();
    const previewGroup = new THREE.Group();
    scene.add(wiresGroup, previewGroup);

    const raycaster = new THREE.Raycaster();
    sceneRef.current = {
      renderer, scene, camera, controls,
      pinMeshes, pinWorldPos, wiresGroup, previewGroup, highlightRings,
    };

    const getHit = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);
      return raycaster.intersectObjects(scene.children, true);
    };

    // Dragging a wire with the route tool moves it on a level plane under the pointer.
    let bending: { key: string; from: THREE.Vector3; start: [number, number] } | null = null;
    const level = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.08);
    const onLevel = () => raycaster.ray.intersectPlane(level, new THREE.Vector3());

    const onPointerMove = (e: PointerEvent) => {
      if (bending) {
        getHit(e);
        const at = onLevel();
        if (at) {
          const { key, from, start } = bending;
          // The curve follows its control points only part of the way, so they move further than the pointer.
          propsRef.current.onBend(key, [start[0] + (at.x - from.x) * 1.4, start[1] + (at.z - from.z) * 1.4]);
        }
        return;
      }
      const hits = getHit(e);
      const pinHit = hits.find((hit) => hit.object.userData?.pinName);
      setHoveredPin(pinHit ? String(pinHit.object.userData.pinName) : null);
      renderer.domElement.style.cursor =
        pinHit || hits.some((hit) => hit.object.userData?.wireIndex !== undefined) ? 'pointer' : 'grab';
    };

    const onPointerLeave = () => setHoveredPin(null);

    let downPos = { x: 0, y: 0 };
    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
      if (propsRef.current.tool !== 'route') return;
      const index = getHit(e).find((hit) => hit.object.userData?.wireIndex !== undefined)?.object.userData.wireIndex as number | undefined;
      const from = index === undefined ? null : onLevel();
      if (index === undefined || !from) return;
      const key = wireKey(propsRef.current.robot.wires[index]);
      bending = { key, from, start: propsRef.current.bends[key] ?? [0, 0] };
      // The release must reach the bench even over a button or outside it.
      renderer.domElement.setPointerCapture(e.pointerId);
      controls.enabled = false;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (bending) { bending = null; controls.enabled = true; return; }
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
      const hits = getHit(e);
      const pinHit = hits.find((hit) => hit.object.userData?.pinName);
      if (pinHit) { propsRef.current.onPinClick(String(pinHit.object.userData.pinName)); return; }
      const wireHit = hits.find((hit) => hit.object.userData?.wireIndex !== undefined);
      if (wireHit) { propsRef.current.onWireClick(Number(wireHit.object.userData.wireIndex)); return; }
      const partHit = hits.find((hit) => hit.object.userData?.partKey);
      if (partHit) propsRef.current.onPartClick(String(partHit.object.userData.partKey));
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('pointerdown', onPointerDown, { capture: true });
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    const onPointerCancel = () => { bending = null; controls.enabled = true; };
    renderer.domElement.addEventListener('pointercancel', onPointerCancel);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
      // The pin label follows its pin while the view moves.
      const tip = tipRef.current;
      const at = tipPin.current ? pinWorldPos.get(tipPin.current) : undefined;
      if (tip && at) {
        const p = at.clone().project(camera);
        const x = ((p.x + 1) / 2) * host.clientWidth;
        const y = ((1 - p.y) / 2) * host.clientHeight;
        const left = Math.max(4, Math.min(x - tip.offsetWidth / 2, host.clientWidth - tip.offsetWidth - 4));
        tip.style.transform = `translate(${left}px, ${Math.max(4, y - tip.offsetHeight - 16)}px)`;
      }
    };
    animate();

    const onResize = () => {
      const nw = host.clientWidth || 640;
      const nh = host.clientHeight || 440;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onResize);
    observer?.observe(host);

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      environment.dispose();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown, { capture: true });
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === host) host.removeChild(renderer.domElement);
      sceneRef.current = null;
    };
  }, []);

  // Physical 3D insulated jumper wires with natural slack + DuPont connectors
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;
    emptyGroup(ctx.wiresGroup);
    if (!showWires) return;

    const plugMat = new THREE.MeshStandardMaterial({ color: 0x17191f, roughness: 0.45 });
    const plugGeo = new THREE.BoxGeometry(0.0058, PLUG, 0.0058);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    robot.wires.forEach(([a, b]: Wire, idx: number) => {
      const p1 = ctx.pinWorldPos.get(a);
      const p2 = ctx.pinWorldPos.get(b);
      if (!p1 || !p2) return;

      const lift = new THREE.Vector3(0, PLUG, 0);
      const curve = makeWireCurve(p1.clone().add(lift), p2.clone().add(lift), idx, bends[wireKey([a, b])]);
      const wire = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 64, 0.0018, 10, false),
        new THREE.MeshStandardMaterial({ color: wireColor([a, b], idx, colorMode), roughness: 0.34 }),
      );
      wire.castShadow = true;
      // The wire is thin, so a wider invisible tube takes the clicks.
      const hit = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.0042, 6, false), hitMat);
      wire.userData = hit.userData = { wireIndex: idx };
      ctx.wiresGroup.add(wire, hit);

      for (const pin of [p1, p2]) {
        const plug = new THREE.Mesh(plugGeo, plugMat);
        plug.position.set(pin.x, pin.y + PLUG / 2, pin.z);
        plug.castShadow = true;
        plug.userData = { wireIndex: idx };
        ctx.wiresGroup.add(plug);
      }
    });
  }, [robot.wires, showWires, colorMode, bends]);

  // Live 3D wire preview
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;
    emptyGroup(ctx.previewGroup);
    if (!selectedPin || !hoveredPin || selectedPin === hoveredPin) return;
    const p1 = ctx.pinWorldPos.get(selectedPin);
    const p2 = ctx.pinWorldPos.get(hoveredPin);
    if (!p1 || !p2) return;

    const curve = makeWireCurve(p1, p2, 2);
    const preview = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 24, 0.0022, 8, false),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.78 }),
    );
    ctx.previewGroup.add(preview);
  }, [selectedPin, hoveredPin]);

  // Highlight pins & selected part ring
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    const faultPins = new Set<string>();
    if (showFaults) {
      for (const f of faults) {
        if (typeof f.params.pin === 'string') faultPins.add(f.params.pin);
        if (Array.isArray(f.params.pins)) {
          for (const p of f.params.pins) if (typeof p === 'string') faultPins.add(p);
        }
      }
    }

    for (const [name, halo] of ctx.pinMeshes) {
      const active = selectedPin === name || hoveredPin === name;
      halo.visible = pinNames.includes(name) && (active || faultPins.has(name));
      (halo.material as THREE.MeshBasicMaterial).color.setHex(active ? 0xffc53d : 0xff4d4f);
    }

    for (const [key, ring] of ctx.highlightRings.entries()) {
      ring.visible = key === selectedPart;
    }
  }, [pinNames, selectedPin, hoveredPin, selectedPart, faults, showFaults]);

  // Camera presets & zoom (Perspective default at low 3/4 workbench angle)
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;
    const { camera, controls } = ctx;
    // Step back on narrow screens so the whole bench stays in view.
    const d = Math.max(0.64, 1.12 / camera.aspect) / view.zoom;
    // Drop what is left of the last drag, or the view would drift on after being set.
    controls.enableDamping = false;
    controls.update();
    controls.target.set(0, 0.01, 0.012);
    if (view.preset === 'top') {
      camera.position.set(0, d * 1.05, 0.03);
    } else if (view.preset === 'front') {
      camera.position.set(0, d * 0.42, d * 0.95);
    } else if (view.preset === 'side') {
      camera.position.set(d, d * 0.42, 0.012);
    } else {
      camera.position.set(-d * 0.12, d * 0.8, d * 0.62);
    }
    controls.update();
    controls.enableDamping = true;
  }, [view]);

  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;
    ctx.controls.autoRotate = spinning;
    ctx.controls.mouseButtons.LEFT = panning ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    ctx.controls.touches.ONE = panning ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
  }, [spinning, panning]);

  if (webglError) {
    return (
      <div className="viewport-fallback" role="img" aria-label="3D Wiring Workbench">
        3D Wiring Workbench WebGL preview unavailable in this environment.
      </div>
    );
  }

  const shown = hoveredPin ?? selectedPin;
  tipPin.current = shown;
  const linked = shown ? linkedTo(robot.wires, shown) : [];

  return (
    <>
      <div ref={hostRef} />
      {shown && (
        <div ref={tipRef} className="wiring-tip">
          <strong>{shown}</strong>
          <span>{TEXT.wiring.pinJobs[shown] ?? ''}</span>
          <span>{linked.length > 0 ? TEXT.wiring.connectedTo(linked.join(', ')) : TEXT.wiring.free}</span>
        </div>
      )}
    </>
  );
}
