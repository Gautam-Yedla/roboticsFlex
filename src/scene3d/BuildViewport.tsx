import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Slot } from '../engine/assemble';
import type { Mount, MountedPart } from '../engine/types';
import { TEXT } from '../i18n/en';
import type { ViewSettings } from '../ui/storage';
import { buildRobot } from './build-models';
import type { BuildShape } from './build-models';
import { disposeTree } from './place-models';
import { canvasTexture } from './workbench-models';

export type BuildView = 'persp' | 'top' | 'front' | 'side';
export interface BuildRequest { view: BuildView; zoom: number; nonce: number }

interface Props {
  shape: BuildShape;
  selection: Slot | null;
  showGrid: boolean;
  exploded: boolean;
  deckOff: boolean;
  settings: ViewSettings;
  request: BuildRequest;
  onSelect: (slot: Slot) => void;
  /** Parts that can be dragged now, with where they are. Empty unless the Move tool is on. */
  movable: Partial<Record<MountedPart, Mount>>;
  onMove: (part: MountedPart, mount: Mount) => void;
}

const DIRECTIONS: Record<BuildView, [number, number, number]> = {
  persp: [0.7, 0.6, 0.72], top: [0, 1, 0.001], front: [1, 0.22, 0], side: [0, 0.22, 1],
};

const BACKGROUNDS: Record<ViewSettings['background'], number> = { sky: 0xc9d6ea, white: 0xf8fafc, dark: 0x1d2939 };

/** A part's name, floating above it. */
function makeLabel(text: string): THREE.Sprite {
  const map = canvasTexture(512, 96, (ctx) => {
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 50);
  });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false }));
  sprite.scale.set(0.064, 0.012, 1);
  sprite.renderOrder = 10;
  return sprite;
}

/** Three arrows that turn with the view. */
function makeAxes(): THREE.Scene {
  const scene = new THREE.Scene();
  for (const [name, color, dir] of [['X', 0xe5484d, [1, 0, 0]], ['Y', 0x30a46c, [0, 1, 0]], ['Z', 0x3b82f6, [0, 0, 1]]] as const) {
    const to = new THREE.Vector3(...dir);
    scene.add(new THREE.ArrowHelper(to, new THREE.Vector3(), 1, color, 0.3, 0.18));
    const map = canvasTexture(64, 64, (ctx) => {
      ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
      ctx.font = 'bold 46px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, 32, 32);
    });
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map }));
    label.position.copy(to).multiplyScalar(1.3);
    label.scale.setScalar(0.45);
    scene.add(label);
  }
  return scene;
}

export function BuildViewport(props: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [webglError, setWebglError] = useState(false);
  const latest = useRef(props);
  latest.current = props;
  const three = useRef<{ draw: () => void; frame: () => void } | null>(null);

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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xc9d6ea);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = environment;
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(0.3, 0.9, 0.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = 0.004;
    Object.assign(sun.shadow.camera, { left: -0.6, right: 0.6, top: 0.6, bottom: -0.6, near: 0.1, far: 3 });
    scene.add(sun);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: 0.22 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    const grid = new THREE.GridHelper(2, 40, 0x8da2c0, 0xaebdd6);
    scene.add(floor, grid);
    const outline = new THREE.Box3Helper(new THREE.Box3(), 0x0fb5a0);
    scene.add(outline);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 40);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    const axes = makeAxes();
    const axesCamera = new THREE.OrthographicCamera(-1.7, 1.7, 1.7, -1.7, 0.1, 10);

    let robot: THREE.Group | null = null;
    const labels = new THREE.Group();
    scene.add(labels);

    const render = () => {
      const width = host.clientWidth || 640;
      const height = host.clientHeight || 420;
      renderer.setViewport(0, 0, width, height);
      renderer.render(scene, camera);
      axesCamera.position.copy(camera.position).sub(controls.target).setLength(4);
      axesCamera.quaternion.copy(camera.quaternion);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.setViewport(6, 56, 82, 82);
      renderer.render(axes, axesCamera);
      renderer.autoClear = true;
    };

    const draw = (preview?: BuildShape) => {
      const { selection, showGrid, exploded, deckOff, settings } = latest.current;
      const shape = preview ?? latest.current.shape;
      if (robot) {
        scene.remove(robot);
        disposeTree(robot);
      }
      robot = buildRobot(shape);
      const picked = new THREE.Box3();
      for (const part of robot.children) {
        const [x, y, z] = part.userData.apart as [number, number, number];
        if (exploded) part.position.set(x, y, z);
        if (deckOff && part.userData.deck) part.visible = false;
      }
      scene.add(robot);
      robot.updateMatrixWorld(true);
      for (const part of robot.children) if (part.visible && part.userData.slot === selection) picked.expandByObject(part);
      outline.visible = !picked.isEmpty();
      if (outline.visible) outline.box.copy(picked);
      grid.visible = showGrid;
      floor.visible = settings.shadows;
      (scene.background as THREE.Color).setHex(BACKGROUNDS[settings.background]);
      for (const old of [...labels.children]) {
        labels.remove(old);
        disposeTree(old);
      }
      if (settings.labels) {
        const named = new Map<Slot, THREE.Box3>();
        for (const part of robot.children) {
          const slot = part.userData.slot as Slot | 'load';
          if (!part.visible || slot === 'load' || slot === 'chassis') continue;
          // Wheels and motors come in pairs: name one of each, on opposite sides, so the names do not pile up.
          if (slot === 'motor' && named.has(slot)) continue;
          named.set(slot, new THREE.Box3().setFromObject(part));
        }
        for (const [slot, bounds] of named) {
          const label = makeLabel(TEXT.parts.slots[slot]);
          bounds.getCenter(label.position).y = bounds.max.y + 0.014;
          labels.add(label);
        }
      }
      render();
    };

    /** Points the camera at the robot, far enough back for all of it to fit. */
    const frame = () => {
      if (!robot) return;
      const { request } = latest.current;
      const bounds = new THREE.Box3().setFromObject(robot);
      const sphere = bounds.isEmpty() ? new THREE.Sphere(new THREE.Vector3(0, 0.05, 0), 0.15) : bounds.getBoundingSphere(new THREE.Sphere());
      const half = Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, camera.aspect);
      const distance = (Math.max(sphere.radius, 0.1) / half) * (camera.aspect < 1.2 ? 1.08 : 0.98);
      camera.position.copy(sphere.center).addScaledVector(new THREE.Vector3(...DIRECTIONS[request.view]).normalize(), distance / request.zoom);
      controls.target.copy(sphere.center);
      controls.update();
      render();
    };

    const resizeView = () => {
      const width = host.clientWidth || 640;
      const height = host.clientHeight || 420;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      frame();
    };

    const ray = new THREE.Raycaster();
    const aim = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2), camera);
    };
    const pick = (): { slot: Slot; point: THREE.Vector3 } | null => {
      if (!robot) return null;
      for (const hit of ray.intersectObjects(robot.children, true)) {
        let node: THREE.Object3D | null = hit.object;
        while (node && !node.userData.slot) node = node.parent;
        // The clear deck is looked through, so what stands under or on it can be picked.
        if (!node || !node.visible || node.userData.deck || node.userData.slot === 'load') continue;
        return { slot: node.userData.slot, point: hit.point };
      }
      return null;
    };

    let from: [number, number] = [0, 0];
    let drag: { part: MountedPart; plane: THREE.Plane; start: THREE.Vector3; mount: Mount; draft: Mount | null } | null = null;
    // Listening on the host, before OrbitControls sees the event, so dragging a part does not also turn the view.
    const down = (e: PointerEvent) => {
      from = [e.clientX, e.clientY];
      if (e.button !== 0) return;
      aim(e);
      const picked = pick();
      const mount = picked && latest.current.movable[picked.slot as MountedPart];
      if (!picked || !mount) return;
      controls.enabled = false;
      host.setPointerCapture?.(e.pointerId);
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -picked.point.y);
      drag = { part: picked.slot as MountedPart, plane, start: picked.point.clone(), mount, draft: null };
    };
    const moving = (e: PointerEvent) => {
      if (!drag || Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 4) return;
      aim(e);
      const at = ray.ray.intersectPlane(drag.plane, new THREE.Vector3());
      if (!at) return;
      drag.draft = { ...drag.mount, forward: drag.mount.forward + at.x - drag.start.x, left: drag.mount.left - (at.z - drag.start.z) };
      const { shape } = latest.current;
      draw({ ...shape, mounts: { ...shape.mounts, [drag.part]: drag.draft } });
    };
    // A press that does not move picks a part. A finished drag is saved once, so one Undo takes it back.
    const up = (e: PointerEvent) => {
      const dragged = drag;
      drag = null;
      controls.enabled = true;
      if (dragged?.draft) {
        latest.current.onSelect(dragged.part);
        latest.current.onMove(dragged.part, dragged.draft);
        draw();
        return;
      }
      if (e.button !== 0 || Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 5) return;
      aim(e);
      const picked = pick();
      if (picked) latest.current.onSelect(picked.slot);
    };
    const cancel = () => {
      drag = null;
      controls.enabled = true;
      draw();
    };

    host.addEventListener('pointerdown', down, true);
    host.addEventListener('pointermove', moving);
    host.addEventListener('pointerup', up);
    host.addEventListener('pointercancel', cancel);
    controls.addEventListener('change', render);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resizeView);
    observer?.observe(host);
    three.current = { draw, frame };
    draw();
    resizeView();

    return () => {
      observer?.disconnect();
      host.removeEventListener('pointerdown', down, true);
      host.removeEventListener('pointermove', moving);
      host.removeEventListener('pointerup', up);
      host.removeEventListener('pointercancel', cancel);
      controls.dispose();
      if (robot) disposeTree(robot);
      disposeTree(floor);
      disposeTree(grid);
      disposeTree(axes);
      disposeTree(labels);
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === host) host.removeChild(renderer.domElement);
      three.current = null;
    };
  }, []);

  const { shape, selection, showGrid, exploded, deckOff, request, settings } = props;
  const shapeKey = JSON.stringify(shape);
  useEffect(() => { three.current?.draw(); }, [shapeKey, selection, showGrid, exploded, deckOff, settings.background, settings.shadows, settings.labels]);
  useEffect(() => { three.current?.frame(); }, [request, exploded, shape.chassis?.length]);

  if (webglError) return <div className="viewport-fallback" role="img" aria-label={TEXT.build.stageLabel}>{TEXT.build.noWebgl}</div>;
  return <div ref={hostRef} className="build-canvas" />;
}
